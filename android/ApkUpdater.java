package io.github.nikolai1005.sprunkiveritytd;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class ApkUpdater {
    private static final String DOWNLOAD_BASE = "https://raw.githubusercontent.com/"
            + "Nikolai1005/Sprunki-Verity-TD/android-downloads/";
    static final String APK_MIME = "application/vnd.android.package-archive";
    static final String DOWNLOAD_NAME = "Sprunki-Verity-TD.apk";
    private static final int TIMEOUT_MS = 7000;
    private static final int MAX_MANIFEST_BYTES = 4096;
    private static final int MAX_APK_BYTES = 32 * 1024 * 1024;
    private static final long MAX_VERSION_CODE = 2_100_000_000L;
    private static final Pattern NAME = Pattern.compile("([1-9][0-9]{0,3})\\.([0-9]{1,3})(?:\\.([0-9]{1,3}))?");
    private static final Pattern SHA = Pattern.compile("[0-9a-f]{64}");

    static final class Release {
        final long versionCode;
        final String versionName;
        final String apk;
        final String sha256;
        final long size;

        private Release(long versionCode, String versionName, String apk, String sha256, long size) {
            this.versionCode = versionCode;
            this.versionName = versionName;
            this.apk = apk;
            this.sha256 = sha256;
            this.size = size;
        }
    }

    static Path finishedFile(Context context) {
        return context.getCacheDir().toPath().resolve(DOWNLOAD_NAME);
    }

    static Release check(long currentVersion) throws IOException {
        HttpURLConnection connection = connect("update.json", "application/json");
        try (InputStream input = connection.getInputStream(); ByteArrayOutputStream result = new ByteArrayOutputStream()) {
            copy(input, result, MAX_MANIFEST_BYTES, 7);
            Release release = parseManifest(new String(result.toByteArray(), StandardCharsets.UTF_8));
            return release.versionCode > currentVersion ? release : null;
        } finally {
            connection.disconnect();
        }
    }

    static Release parseManifest(String json) throws IOException {
        try {
            JSONObject data = new JSONObject(json);
            Object nameField = data.get("versionName");
            Object apkField = data.get("apk");
            Object shaField = data.get("sha256");
            Object code = data.get("versionCode");
            Object size = data.get("size");
            if (!(nameField instanceof String) || !(apkField instanceof String) || !(shaField instanceof String)
                    || !(code instanceof Integer || code instanceof Long) || !(size instanceof Integer || size instanceof Long)) {
                throw new IOException("Invalid APK release metadata");
            }
            String name = (String) nameField;
            String apk = (String) apkField;
            String sha = (String) shaField;
            Matcher semanticVersion = NAME.matcher(name);
            if (!semanticVersion.matches() || !apk.equals("Sprunki-Verity-TD-v" + name + ".apk")
                    || !SHA.matcher(sha).matches()) {
                throw new IOException("Invalid APK release metadata");
            }
            long version = Integer.parseInt(semanticVersion.group(1)) * 1_000_000L
                    + Integer.parseInt(semanticVersion.group(2)) * 1000L
                    + (semanticVersion.group(3) == null ? 0 : Integer.parseInt(semanticVersion.group(3)));
            long bytes = ((Number) size).longValue();
            if (version > MAX_VERSION_CODE || version != ((Number) code).longValue() || bytes <= 0 || bytes > MAX_APK_BYTES) {
                throw new IOException("Invalid APK release version or length");
            }
            return new Release(version, name, apk, sha, bytes);
        } catch (JSONException invalid) {
            throw new IOException("Invalid APK release manifest", invalid);
        }
    }

    static void download(Context context, Release release) throws IOException {
        Path finished = finishedFile(context);
        if (Files.isRegularFile(finished) && Files.size(finished) == release.size) {
            try (InputStream input = Files.newInputStream(finished)) {
                MessageDigest hash = sha256();
                try (DigestInputStream digest = new DigestInputStream(input, hash)) {
                    copy(digest, null, release.size, 10);
                }
                if (matchesHash(hash, release)) {
                    verifyPackage(context, finished, release);
                    return;
                }
            }
        }
        Path incoming = Files.createTempFile(finished.getParent(), "verity-update-", ".apk");
        try {
            HttpURLConnection connection = connect(release.apk, APK_MIME);
            try {
                long contentLength = connection.getContentLengthLong();
                if (contentLength >= 0 && contentLength != release.size) {
                    throw new IOException("APK download has the wrong length");
                }
                MessageDigest hash = sha256();
                try (DigestInputStream input = new DigestInputStream(connection.getInputStream(), hash);
                     OutputStream output = Files.newOutputStream(incoming)) {
                    if (copy(input, output, release.size, 90) != release.size) {
                        throw new IOException("Incomplete APK download");
                    }
                }
                if (!matchesHash(hash, release)) throw new IOException("APK download has the wrong checksum");
            } finally {
                connection.disconnect();
            }
            verifyPackage(context, incoming, release);
            Files.move(incoming, finished, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(incoming);
        }
    }

    @SuppressWarnings("deprecation")
    private static void verifyPackage(Context context, Path file, Release release) throws IOException {
        PackageManager manager = context.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo downloaded = manager.getPackageArchiveInfo(file.toString(), flags);
        try {
            PackageInfo installed = manager.getPackageInfo(context.getPackageName(), flags);
            if (downloaded == null || !installed.packageName.equals(downloaded.packageName)
                    || version(downloaded) != release.versionCode || version(downloaded) <= version(installed)
                    || !release.versionName.equals(downloaded.versionName)) {
                throw new IOException("APK is not an update to this game");
            }
            Signature[] expected = signers(installed);
            Signature[] actual = signers(downloaded);
            if (expected == null || expected.length == 0 || actual == null
                    || !new HashSet<>(Arrays.asList(expected)).equals(new HashSet<>(Arrays.asList(actual)))) {
                throw new IOException("APK signing certificate does not match the installed game");
            }
        } catch (PackageManager.NameNotFoundException missingPackage) {
            throw new IOException("Installed game is unavailable", missingPackage);
        }
    }

    @SuppressWarnings("deprecation")
    private static long version(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    @SuppressWarnings("deprecation")
    private static Signature[] signers(PackageInfo info) {
        if (Build.VERSION.SDK_INT < 28) return info.signatures;
        return info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners();
    }

    private static HttpURLConnection connect(String file, String accept) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(DOWNLOAD_BASE + file).openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(TIMEOUT_MS);
        connection.setReadTimeout(TIMEOUT_MS);
        connection.setUseCaches(false);
        connection.setRequestProperty("Cache-Control", "no-cache");
        connection.setRequestProperty("Accept", accept);
        connection.setRequestProperty("Accept-Encoding", "identity");
        try {
            if (connection.getResponseCode() == HttpURLConnection.HTTP_OK) return connection;
            throw new IOException("APK update server returned HTTP " + connection.getResponseCode());
        } catch (IOException unavailable) {
            connection.disconnect();
            throw unavailable;
        }
    }

    private static long copy(InputStream input, OutputStream output, long limit, int seconds) throws IOException {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(seconds);
        long total = 0;
        byte[] buffer = new byte[16 * 1024];
        int count;
        while ((count = input.read(buffer)) != -1) {
            total += count;
            if (total > limit || System.nanoTime() > deadline) throw new IOException("APK update exceeded download limits");
            if (output != null) output.write(buffer, 0, count);
        }
        return total;
    }

    private static MessageDigest sha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException unavailable) {
            throw new IllegalStateException(unavailable);
        }
    }

    private static boolean matchesHash(MessageDigest digest, Release release) {
        byte[] expected = new byte[32];
        for (int i = 0; i < expected.length; i++) {
            expected[i] = (byte) Integer.parseInt(release.sha256.substring(i * 2, i * 2 + 2), 16);
        }
        return MessageDigest.isEqual(expected, digest.digest());
    }
}
