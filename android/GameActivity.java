package io.github.nikolai1005.sprunkiveritytd;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Collections;

public final class GameActivity extends Activity {
    private static final String GAME_HOST = "nikolai1005.github.io";
    private static final String GAME_PATH = "/Sprunki-Verity-TD/";
    private static final String GAME_URL = "https://" + GAME_HOST + GAME_PATH;
    private static final int BACKGROUND = 0xFF170D22;
    private static final long STARTUP_UPDATE_DELAY_MS = 2000;
    private static final long UPDATE_INTERVAL_MS = 5 * 60_000;
    private static final long IDLE_RETRY_MS = 3500;
    private static final long PAUSE_SAVE_GRACE_MS = 200;
    private static final String APPLY_UPDATE_WHEN_IDLE =
            "(function(next){"
            + "if(typeof cur!=='string'||typeof VER!=='string')return false;"
            + "if((cur!=='menu'&&cur!=='lobby')||(cur==='lobby'&&typeof prev==='string'&&prev==='game'"
            + "&&typeof G!=='undefined'&&G&&!G.over)||document.querySelector('#modal:not(.hide),dialog[open]'))return false;"
            + "var p=VER.split('.');"
            + "var current=Number(p[0])*1000000+Number(p[1])*1000+Number(p[2]||0);"
            + "if(current>=next)return true;"
            + "if(typeof save!=='function'||save()!==true)return false;"
            + "location.reload();return true;"
            + "})(";
    private static final String SAVE_ON_PAUSE = "(function(){"
            + "if(typeof save==='function')save();"
            + "if(window.CloudProgress&&typeof window.CloudProgress.flush==='function')window.CloudProgress.flush();"
            + "})()";
    private static final String BACK_IN_GAME =
            "(function(){"
            + "var dialog=document.getElementById('th-welcome');"
            + "if(dialog&&dialog.open){document.getElementById('th-welcome-close').click();return true;}"
            + "var skip=document.querySelector('#ap-scene:not(.hide) #ap-scene-skip');"
            + "if(skip){skip.click();return true;}"
            + "if(document.querySelector('#modal:not(.hide)')&&typeof mClose==='function'){mClose();return true;}"
            + "if(typeof cur!=='string')return false;"
            + "if(cur==='arn'&&typeof arExit==='function'){arExit();return true;}"
            + "var screen=document.getElementById(cur);"
            + "var button=screen&&screen.querySelector('button.bk:not(.hide)');"
            + "if(button&&button.offsetParent){button.click();return true;}"
            + "return false;})()";

    private FrameLayout content;
    private WebView game;
    private TextView opening;
    private GameContent gameContent;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable checkContent = this::checkContentUpdate;
    private final Runnable applyContent = this::applyContentUpdate;
    private final Runnable pauseGame = this::pauseIfBackground;
    private boolean started;
    private boolean visiblePage;
    private boolean checking;
    private boolean resumed;
    private long lastCheck = -UPDATE_INTERVAL_MS;
    private long availableVersion;
    private volatile GameContent.Page activePage;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            gameContent = new GameContent(getFilesDir().toPath(), GAME_URL + "index.html", installedVersion(),
                    getAssets().open("web-assets.txt"));
        } catch (IOException packagingError) {
            throw new IllegalStateException("Bundled game assets are unavailable", packagingError);
        }
        content = new FrameLayout(this);
        content.setBackgroundColor(BACKGROUND);
        getWindow().setStatusBarColor(BACKGROUND);
        getWindow().setNavigationBarColor(BACKGROUND);
        if (Build.VERSION.SDK_INT >= 35) {
            getWindow().setDecorFitsSystemWindows(false);
            content.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        game = new WebView(this);
        game.setBackgroundColor(BACKGROUND);
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        game.setKeepScreenOn(true);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        game.setWebChromeClient(new WebChromeClient());
        game.setWebViewClient(new GameClient());

        content.addView(game, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        opening = new TextView(this);
        opening.setText("Открываю игру…");
        opening.setTextColor(0xFFFFEBCF);
        opening.setTextSize(16);
        opening.setGravity(Gravity.CENTER);
        content.addView(opening, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(content);
    }

    @Override
    protected void onStart() {
        super.onStart();
        showGame();
    }

    private void checkContentUpdate() {
        if (!resumed || !visiblePage || checking || !hasInternet()) return;
        long now = SystemClock.elapsedRealtime();
        if (now - lastCheck < UPDATE_INTERVAL_MS) return;
        lastCheck = now;
        checking = true;
        GameContent.Page active = activePage;
        new Thread(() -> {
            long newest = 0;
            try {
                newest = gameContent.refresh(active == null ? 0 : active.version);
            } catch (IOException unavailable) {
                Log.d("VerityGame", "Using the available game after the update check", unavailable);
            }
            long version = newest;
            main.post(() -> checkedVersion(version));
        }, "verity-game-update").start();
    }

    private void checkedVersion(long version) {
        checking = false;
        if (isDestroyed() || isFinishing()) return;
        availableVersion = Math.max(availableVersion, version);
        applyContentUpdate();
    }

    private void applyContentUpdate() {
        GameContent.Page active = activePage;
        if (!resumed || !visiblePage || active == null || availableVersion <= active.version) return;
        game.evaluateJavascript(APPLY_UPDATE_WHEN_IDLE + availableVersion + ")", applied -> {
            if (resumed && !isDestroyed() && !isFinishing() && !"true".equals(applied)) {
                main.removeCallbacks(applyContent);
                main.postDelayed(applyContent, IDLE_RETRY_MS);
            }
        });
    }

    private void showGame() {
        if (started || isDestroyed() || isFinishing()) return;
        started = true;
        game.loadUrl(GAME_URL);
    }

    private boolean hasInternet() {
        ConnectivityManager manager = getSystemService(ConnectivityManager.class);
        if (manager == null) return true;
        Network network = manager.getActiveNetwork();
        NetworkCapabilities capabilities = network == null ? null : manager.getNetworkCapabilities(network);
        return capabilities != null && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }

    @SuppressWarnings("deprecation")
    private long installedVersion() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
        } catch (PackageManager.NameNotFoundException missingPackage) {
            throw new IllegalStateException("Cannot read the installed game's version", missingPackage);
        }
    }

    private static boolean isGameOrigin(Uri uri) {
        return "https".equals(uri.getScheme()) && GAME_HOST.equals(uri.getHost())
                && uri.getUserInfo() == null && (uri.getPort() == -1 || uri.getPort() == 443);
    }

    private static boolean isGamePage(Uri uri) {
        return isGameOrigin(uri) && (GAME_PATH.equals(uri.getEncodedPath())
                || (GAME_PATH + "index.html").equals(uri.getEncodedPath()));
    }

    private static WebResourceResponse gameResponse(String mime, InputStream stream) {
        return new WebResourceResponse(mime, "UTF-8", 200, "OK",
                Collections.singletonMap("Cache-Control", "no-store"), stream);
    }

    private final class GameClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!"GET".equals(request.getMethod()) || !isGameOrigin(uri)) return null;
            if (!request.isForMainFrame()) {
                GameContent.Page page = activePage;
                String path = uri.getEncodedPath();
                if (page == null || path == null || !path.startsWith(GAME_PATH)) return null;
                String reference = path.substring(GAME_PATH.length());
                if (uri.getEncodedQuery() != null) reference += "?" + uri.getEncodedQuery();
                String filename = page.asset(reference);
                if (filename == null) return null;
                try {
                    InputStream stream = page.directory == null ? getAssets().open("web/" + filename)
                            : Files.newInputStream(page.directory.resolve("web").resolve(filename));
                    return gameResponse(filename.endsWith(".css") ? "text/css" : "text/javascript", stream);
                } catch (IOException unavailable) {
                    return null;
                }
            }
            if (!isGamePage(uri)) return null;
            // Both copies use one HTTPS origin, so updates keep the player's WebView storage.
            try {
                GameContent.Page page = gameContent.page();
                if (page.directory != null) {
                    try {
                        InputStream source = Files.newInputStream(page.directory.resolve("index.html"));
                        activePage = page;
                        return gameResponse("text/html", source);
                    } catch (IOException unavailable) {
                        // Open the bundled revision if its downloaded replacement cannot be read.
                    }
                }
                activePage = gameContent.bundled();
                return gameResponse("text/html", getAssets().open("index.html"));
            } catch (IOException missingAsset) {
                byte[] message = "Не удалось открыть файлы игры.".getBytes(StandardCharsets.UTF_8);
                return new WebResourceResponse("text/plain", "UTF-8", 500, "Game file unavailable",
                        Collections.emptyMap(), new ByteArrayInputStream(message));
            }
        }

        @Override
        public void onPageCommitVisible(WebView view, String url) {
            visiblePage = true;
            if (opening.getParent() != null) content.removeView(opening);
            main.removeCallbacks(checkContent);
            if (resumed) main.postDelayed(checkContent, STARTUP_UPDATE_DELAY_MS);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!request.isForMainFrame() || isGamePage(uri)) {
                return false;
            }
            if (request.hasGesture() && ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()))) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException noBrowser) {
                    // The device may not have a browser registered for this URL.
                }
            }
            return true;
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (!started) {
            moveTaskToBack(true);
            return;
        }
        game.evaluateJavascript(BACK_IN_GAME, result -> {
            if (!"true".equals(result) && !isFinishing()) {
                moveTaskToBack(true);
            }
        });
    }

    @Override
    protected void onPause() {
        resumed = false;
        main.removeCallbacks(checkContent);
        main.removeCallbacks(applyContent);
        if (visiblePage) {
            // Give the existing game save a bounded chance to run before WebView timers stop.
            main.postDelayed(pauseGame, PAUSE_SAVE_GRACE_MS);
            game.evaluateJavascript(SAVE_ON_PAUSE, result -> pauseIfBackground());
        } else pauseIfBackground();
        super.onPause();
    }

    private void pauseIfBackground() {
        main.removeCallbacks(pauseGame);
        if (resumed || isDestroyed() || isFinishing()) return;
        game.onPause();
        game.pauseTimers();
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        main.removeCallbacks(pauseGame);
        game.resumeTimers();
        game.onResume();
        if (visiblePage) {
            applyContentUpdate();
            main.postDelayed(checkContent, STARTUP_UPDATE_DELAY_MS);
        }
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacks(checkContent);
        main.removeCallbacks(applyContent);
        main.removeCallbacks(pauseGame);
        content.removeView(game);
        game.destroy();
        super.onDestroy();
    }
}
