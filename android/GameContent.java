package io.github.nikolai1005.sprunkiveritytd;

import java.io.BufferedReader;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import java.util.zip.GZIPInputStream;

final class GameContent {
    private static final int MAX_HTML_BYTES = 24 * 1024 * 1024;
    private static final int MAX_ASSET_BYTES = 4 * 1024 * 1024;
    private static final int MAX_TOTAL_ASSET_BYTES = 12 * 1024 * 1024;
    private static final int MAX_ASSETS = 100;
    private static final int NETWORK_TIMEOUT_MS = 4000;
    private static final Object DOWNLOAD_LOCK = new Object();
    private static final Pattern VERSION = Pattern.compile(
            "^\\s*var\\s+VER\\s*=\\s*'([0-9]{1,6})\\.([0-9]{1,3})(?:\\.([0-9]{1,3}))?'");
    private static final Pattern TAG = Pattern.compile("^\\s*<(script|link)\\b([^>]*)>", Pattern.CASE_INSENSITIVE);
    private static final Pattern ATTRIBUTE = Pattern.compile("\\s(src|href|rel)\\s*=\\s*(['\"])(.*?)\\2", Pattern.CASE_INSENSITIVE);
    private static final Pattern LOCAL_ASSET = Pattern.compile(
            "(?:[a-zA-Z0-9][a-zA-Z0-9._-]{0,90}/){0,3}[a-zA-Z0-9][a-zA-Z0-9._-]{0,90}\\.(?:js|css)"
                    + "(?:\\?[a-zA-Z0-9._=&-]{1,120})?");

    static final class Page {
        final long version;
        final Path directory;
        private final Map<String, String> assets;

        Page(long version, Path directory, Map<String, String> assets) {
            this.version = version;
            this.directory = directory;
            this.assets = assets;
        }

        String asset(String reference) {
            return assets.get(reference);
        }
    }

    private final Path directory;
    private final Path latestVersionFile;
    private final Path validator;
    private final URL source;
    private final Page bundled;
    private volatile Page latest;

    GameContent(Path appDirectory, String source, long bundledVersion, InputStream bundledAssets) throws IOException {
        directory = appDirectory.resolve("game-content");
        latestVersionFile = directory.resolve("current");
        validator = directory.resolve("index.etag");
        this.source = new URL(source);
        if (!"https".equals(this.source.getProtocol())) throw new IOException("Game update URL must use HTTPS");
        bundled = new Page(bundledVersion, null, readAssets(bundledAssets));
    }

    Page page() {
        Page result = latest;
        if (result != null) return result;
        // Cache validation runs on a WebView request or update thread, never the Android UI thread.
        synchronized (DOWNLOAD_LOCK) {
            if (latest != null) return latest;
            try {
                long version = readCachedVersion();
                if (version > bundled.version) {
                    Path cached = pageDirectory(version);
                    Page inspected = inspect(cached);
                    if (inspected.version != version) throw new IOException("Stored game version does not match");
                    for (String asset : inspected.assets.values()) {
                        long size = Files.size(cached.resolve("web").resolve(asset));
                        if (size == 0 || size > MAX_ASSET_BYTES) throw new IOException("Stored game asset is invalid");
                    }
                    latest = inspected;
                    return latest;
                }
            } catch (IOException | NumberFormatException unavailable) {
                // The bundled page and its assets remain usable when a downloaded copy is incomplete.
            }
            latest = bundled;
            return latest;
        }
    }

    Page bundled() {
        return bundled;
    }

    private long readCachedVersion() throws IOException {
        if (Files.size(latestVersionFile) > 24) throw new IOException("Invalid game cache marker");
        return Long.parseLong(new String(Files.readAllBytes(latestVersionFile), StandardCharsets.UTF_8).trim());
    }

    private Path pageDirectory(long version) {
        return directory.resolve("page-" + version);
    }

    long refresh(long inUseVersion) throws IOException {
        synchronized (DOWNLOAD_LOCK) {
            Page current = page();
            String etag = readEtag(current.version);
            HttpURLConnection connection = connect(source, "text/html");
            if (!etag.isEmpty()) connection.setRequestProperty("If-None-Match", etag);
            Path incoming = null;
            try {
                int status = connection.getResponseCode();
                if (status == HttpURLConnection.HTTP_NOT_MODIFIED) return current.version;
                if (status != HttpURLConnection.HTTP_OK) throw new IOException("Game update returned HTTP " + status);
                if (!hasType(connection, "text/html")) throw new IOException("Unexpected game update response");
                String responseEtag = connection.getHeaderField("ETag");
                Files.createDirectories(directory);
                incoming = Files.createTempDirectory(directory, "incoming-");
                download(connection, incoming.resolve("index.html"), MAX_HTML_BYTES);
                Page inspected = inspect(incoming);
                if (inspected.version < current.version) return current.version;
                if (inspected.version == current.version) {
                    rememberEtag(current.version, responseEtag);
                    return current.version;
                }
                connection.disconnect();
                cacheAssets(inspected);
                Path target = pageDirectory(inspected.version);
                removePage(target);
                Files.move(incoming, target, StandardCopyOption.ATOMIC_MOVE);
                try {
                    writeMarker(latestVersionFile, Long.toString(inspected.version));
                } catch (IOException failed) {
                    removePage(target);
                    throw failed;
                }
                latest = new Page(inspected.version, target, inspected.assets);
                rememberEtag(inspected.version, responseEtag);
                prune(inspected.version, current.version, inUseVersion);
                return inspected.version;
            } finally {
                connection.disconnect();
                if (incoming != null) removePage(incoming);
            }
        }
    }

    private void cacheAssets(Page page) throws IOException {
        long remaining = MAX_TOTAL_ASSET_BYTES;
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(45);
        for (Map.Entry<String, String> entry : page.assets.entrySet()) {
            if (remaining <= 0 || System.nanoTime() > deadline) throw new IOException("Game update exceeded its asset budget");
            String asset = entry.getValue();
            HttpURLConnection connection = connect(new URL(source, entry.getKey()), "*/*");
            try {
                int status = connection.getResponseCode();
                boolean validType = asset.endsWith(".css") ? hasType(connection, "text/css")
                        : hasType(connection, "application/javascript", "text/javascript", "application/x-javascript");
                if (status != HttpURLConnection.HTTP_OK || !validType) throw new IOException("Game asset unavailable: " + asset);
                Path output = page.directory.resolve("web").resolve(asset);
                Files.createDirectories(output.getParent());
                remaining -= download(connection, output, Math.min(remaining, MAX_ASSET_BYTES));
            } finally {
                connection.disconnect();
            }
        }
    }

    private static HttpURLConnection connect(URL url, String accept) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(NETWORK_TIMEOUT_MS);
        connection.setReadTimeout(NETWORK_TIMEOUT_MS);
        connection.setUseCaches(false);
        connection.setRequestProperty("Cache-Control", "no-cache");
        connection.setRequestProperty("Accept", accept);
        connection.setRequestProperty("Accept-Encoding", "gzip");
        return connection;
    }

    private static boolean hasType(HttpURLConnection connection, String... allowed) {
        String type = connection.getContentType();
        if (type == null) return false;
        String actual = type.split(";", 2)[0].trim();
        for (String option : allowed) if (option.equalsIgnoreCase(actual)) return true;
        return false;
    }

    private static long download(HttpURLConnection connection, Path incoming, long limit) throws IOException {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
        boolean gzip = "gzip".equalsIgnoreCase(connection.getContentEncoding());
        long expectedSize = gzip ? -1 : connection.getContentLengthLong();
        if (expectedSize > limit || expectedSize == 0) throw new IOException("Invalid game file size");
        long size = 0;
        try (InputStream stream = connection.getInputStream();
             InputStream input = gzip ? new GZIPInputStream(stream) : stream;
             FileOutputStream output = new FileOutputStream(incoming.toFile())) {
            byte[] buffer = new byte[16 * 1024];
            int count;
            while ((count = input.read(buffer)) != -1) {
                size += count;
                if (size > limit || System.nanoTime() > deadline) throw new IOException("Game update exceeded its download limit");
                output.write(buffer, 0, count);
            }
            if (size == 0 || (expectedSize >= 0 && size != expectedSize)) throw new IOException("Incomplete game update");
            output.getFD().sync();
        }
        return size;
    }

    private static Page inspect(Path path) throws IOException {
        Path html = path.resolve("index.html");
        long size = Files.size(html);
        if (size == 0 || size > MAX_HTML_BYTES) throw new IOException("Invalid game file size");
        Map<String, String> assets = new LinkedHashMap<>();
        try (BufferedReader input = Files.newBufferedReader(html, StandardCharsets.UTF_8)) {
            String line = input.readLine();
            if (line == null || !line.startsWith("<!DOCTYPE html")) throw new IOException("Missing game document header");
            boolean gameTitle = false;
            boolean complete = false;
            long version = 0;
            do {
                gameTitle |= line.contains("<title>Sprunki Verity TD</title>");
                String trimmed = line.trim();
                if (!trimmed.isEmpty()) complete = trimmed.endsWith("</html>");
                if (version == 0) {
                    Matcher marker = VERSION.matcher(line);
                    if (marker.find()) {
                        long major = Long.parseLong(marker.group(1));
                        long minor = Long.parseLong(marker.group(2));
                        long patch = marker.group(3) == null ? 0 : Long.parseLong(marker.group(3));
                        version = major * 1_000_000 + minor * 1_000 + patch;
                    }
                }
                if (trimmed.startsWith("<")) readTag(trimmed, assets);
            } while ((line = input.readLine()) != null);
            if (!gameTitle || !complete || version == 0 || assets.isEmpty()) throw new IOException("Invalid game document");
            return new Page(version, path, assets);
        }
    }

    private static void readTag(String line, Map<String, String> assets) throws IOException {
        Matcher tag = TAG.matcher(line);
        if (!tag.find()) return;
        boolean script = "script".equalsIgnoreCase(tag.group(1));
        String reference = null;
        boolean stylesheet = false;
        Matcher attributes = ATTRIBUTE.matcher(tag.group(2));
        while (attributes.find()) {
            String key = attributes.group(1);
            String value = attributes.group(3);
            if (script ? "src".equalsIgnoreCase(key) : "href".equalsIgnoreCase(key)) reference = value;
            if ("rel".equalsIgnoreCase(key) && "stylesheet".equalsIgnoreCase(value)) stylesheet = true;
        }
        if (reference == null || (!script && !stylesheet) || reference.startsWith("https://")
                || reference.startsWith("http://") || reference.startsWith("//")) return;
        addAsset(assets, reference);
    }

    private static Map<String, String> readAssets(InputStream source) throws IOException {
        Map<String, String> assets = new LinkedHashMap<>();
        try (BufferedReader input = new BufferedReader(new InputStreamReader(source, StandardCharsets.UTF_8))) {
            String reference;
            while ((reference = input.readLine()) != null) if (!reference.isEmpty()) addAsset(assets, reference);
        }
        return assets;
    }

    private static void addAsset(Map<String, String> assets, String reference) throws IOException {
        if (!LOCAL_ASSET.matcher(reference).matches()) throw new IOException("Unsupported game asset");
        String file = reference.split("\\?", 2)[0];
        if (assets.containsKey(reference)) return;
        if (assets.size() >= MAX_ASSETS || assets.containsValue(file)) throw new IOException("Ambiguous game asset list");
        assets.put(reference, file);
    }

    private String readEtag(long version) {
        try {
            if (Files.size(validator) > 1024) return "";
            List<String> lines = Files.readAllLines(validator, StandardCharsets.UTF_8);
            if (lines.size() == 2 && lines.get(0).equals(Long.toString(version))) return lines.get(1);
        } catch (IOException unavailable) {
            // HTTP validators are optional.
        }
        return "";
    }

    private void rememberEtag(long version, String etag) {
        try {
            if (etag == null || etag.length() > 512 || etag.contains("\n") || etag.contains("\r")) {
                Files.deleteIfExists(validator);
            } else {
                writeMarker(validator, version + "\n" + etag);
            }
        } catch (IOException unavailable) {
            // The game remains available without the optional validator.
        }
    }

    private static void writeMarker(Path target, String value) throws IOException {
        Path temp = Files.createTempFile(target.getParent(), "game-marker-", ".tmp");
        try {
            Files.write(temp, value.getBytes(StandardCharsets.UTF_8));
            Files.move(temp, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temp);
        }
    }

    private void prune(long newest, long previous, long inUse) {
        try (Stream<Path> paths = Files.list(directory)) {
            for (Path path : (Iterable<Path>) paths::iterator) {
                String name = path.getFileName().toString();
                if (name.startsWith("incoming-") || (name.startsWith("page-") && !path.equals(pageDirectory(newest))
                        && !path.equals(pageDirectory(previous)) && !path.equals(pageDirectory(inUse)))) removePage(path);
            }
        } catch (IOException unavailable) {
            // Old assets can be removed after the next update.
        }
    }

    private static void removePage(Path page) {
        if (!Files.exists(page)) return;
        try (Stream<Path> contents = Files.walk(page)) {
            List<Path> paths = new ArrayList<>();
            contents.forEach(paths::add);
            for (int i = paths.size() - 1; i >= 0; i--) Files.deleteIfExists(paths.get(i));
        } catch (IOException unavailable) {
            // The currently loaded page remains valid even when cleanup fails.
        }
    }
}
