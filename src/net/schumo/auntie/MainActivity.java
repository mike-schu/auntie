package net.schumo.auntie;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Full-screen web view for the real BBC iPlayer website, with a personal stylesheet
 * and remote-control navigation injected into each page.
 */
public class MainActivity extends Activity {

    private FrameLayout root;
    private WebView webView;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;

    private String drmShim;
    private String styleSheet;
    private String remoteNav;
    private String header;
    private String playNext;

    /** Auntie always opens iPlayer; the BBC profile chosen decides what it shows. */
    private static final String START_URL = "https://www.bbc.co.uk/iplayer";
    /** Opening the start page with this asks "Who's watching?" (handled by header.js). */
    private static final String SEARCH_URL = START_URL + "/search";
    private static final String WHO_IS_WATCHING = START_URL + "#auntie-who";
    /** Coming back after this long away asks "Who's watching?" again. */
    private static final long ASK_AGAIN_AFTER_MS = 30 * 60 * 1000;
    private long stoppedAt;
    /** Set when coming back after a long time away; acted on in onResume. */
    private boolean askWhoIsWatching;
    /** An episode chosen from the TV home screen's Play Next row, waiting to be opened in onResume. */
    private String pendingEpisodeUrl;
    /** Play Next updates touch the TV's database, so they run off the main thread, one at a time. */
    private final ExecutorService background = Executors.newSingleThreadExecutor();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        drmShim = readAsset("drm.js");
        styleSheet = readAsset("auntie.css");
        remoteNav = readAsset("remote.js");
        header = readAsset("header.js");
        playNext = readAsset("playnext.js");

        WebView.setWebContentsDebuggingEnabled(true);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return false;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                view.evaluateJavascript(drmShim, null);
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                injectPageAdditions(view);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                injectPageAdditions(view);
                CookieManager.getInstance().flush();
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                String host = request.getOrigin() != null ? request.getOrigin().getHost() : "";
                boolean bbc = host != null && (host.equals("bbc.co.uk") || host.endsWith(".bbc.co.uk")
                        || host.equals("bbc.com") || host.endsWith(".bbc.com"));
                for (String resource : request.getResources()) {
                    if (bbc && PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID.equals(resource)) {
                        request.grant(new String[]{PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID});
                        return;
                    }
                }
                request.deny();
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreenView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                fullscreenView = view;
                fullscreenCallback = callback;
                root.addView(view, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                webView.setVisibility(View.GONE);
            }

            @Override
            public void onHideCustomView() {
                leaveFullscreen();
            }
        });

        webView.addJavascriptInterface(new PlayNextBridge(), "AuntiePlayNext");
        String episode = iplayerUrlFrom(getIntent());
        if (episode != null) {
            webView.loadUrl(episode);
        } else if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(WHO_IS_WATCHING);
        }
        webView.requestFocus();
        hideSystemBars();
    }

    /** Remote control everywhere; Auntie's look and header only on iPlayer itself (www.bbc.co.uk). BBC account
        pages such as the profile picker keep their own styling. */
    private void injectPageAdditions(WebView view) {
        view.evaluateJavascript(remoteNav, null);
        String host = view.getUrl() == null ? null : Uri.parse(view.getUrl()).getHost();
        if (!"www.bbc.co.uk".equals(host)) { return; }
        String css = jsString(styleSheet);
        view.evaluateJavascript(
                "(function(){var s=document.getElementById('auntie-style');"
                        + "if(!s){s=document.createElement('style');s.id='auntie-style';"
                        + "(document.head||document.documentElement).appendChild(s);}"
                        + "s.textContent=" + css + ";})();", null);
        view.evaluateJavascript(header, null);
        view.evaluateJavascript(playNext, null);
    }


    private void leaveFullscreen() {
        if (fullscreenView == null) {
            return;
        }
        root.removeView(fullscreenView);
        fullscreenView = null;
        if (fullscreenCallback != null) {
            fullscreenCallback.onCustomViewHidden();
            fullscreenCallback = null;
        }
        webView.setVisibility(View.VISIBLE);
        webView.requestFocus();
        hideSystemBars();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int code = event.getKeyCode();
        if (event.getAction() == KeyEvent.ACTION_DOWN) {
            android.util.Log.i("Auntie", "key " + code + " " + KeyEvent.keyCodeToString(code)
                    + " scan=" + event.getScanCode());
        }
        if (code == KeyEvent.KEYCODE_SEARCH || code == KeyEvent.KEYCODE_VOICE_ASSIST) {
            if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
                openSearch();
            }
            return true;
        }
        String mediaAction = mediaActionFor(code);
        if (mediaAction != null) {
            if (event.getAction() == KeyEvent.ACTION_DOWN) {
                media(mediaAction);
            }
            return true;
        }
        if (fullscreenView != null) {
            String fullscreenAction = fullscreenActionFor(code);
            if (fullscreenAction != null) {
                if (event.getAction() == KeyEvent.ACTION_DOWN) {
                    media(fullscreenAction);
                }
                return true;
            }
        }
        if (event.getAction() == KeyEvent.ACTION_DOWN) {
            switch (code) {
                case KeyEvent.KEYCODE_BACK:
                    if (event.getRepeatCount() > 0) {
                        return true;
                    }
                    if (fullscreenView != null) {
                        leaveFullscreen();
                        return true;
                    }
                    // Let the page leave watch mode first; otherwise go back a page.
                    webView.evaluateJavascript("window.auntieBack?auntieBack():false", result -> {
                        if ("true".equals(result)) {
                            return;
                        }
                        if (webView.canGoBack()) {
                            webView.goBack();
                        } else {
                            finish();
                        }
                    });
                    return true;
                default:
                    break;
            }
        } else if (code == KeyEvent.KEYCODE_BACK) {
            return true;
        }
        return super.dispatchKeyEvent(event);
    }

    /** The remote's search (or mic) button opens iPlayer's search page. */
    @Override
    public boolean onSearchRequested() {
        openSearch();
        return true;
    }

    private void openSearch() {
        leaveFullscreen();
        webView.loadUrl(SEARCH_URL);
    }

    // ---- The TV home screen's Play Next row (see PlayNext.java and assets/playnext.js) ----

    /** Lets the iPlayer home page hand over its Continue Watching list. Only www.bbc.co.uk/iplayer pages may. */
    private final class PlayNextBridge {
        @JavascriptInterface
        public void update(String json) {
            runOnUiThread(() -> {
                Uri page = webView.getUrl() == null ? null : Uri.parse(webView.getUrl());
                if (page == null || !"https".equals(page.getScheme()) || !"www.bbc.co.uk".equals(page.getHost())
                        || page.getPath() == null || !page.getPath().startsWith("/iplayer")) {
                    return;
                }
                background.execute(() -> {
                    try {
                        PlayNext.replace(getApplicationContext(), PlayNext.parse(json));
                    } catch (Exception e) {
                        android.util.Log.w("Auntie", "Play Next update failed", e);
                    }
                });
            });
        }
    }

    /** The iPlayer page a Play Next card (or any other app) asked Auntie to open, if it is one. */
    private static String iplayerUrlFrom(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data == null || !"https".equals(data.getScheme()) || !"www.bbc.co.uk".equals(data.getHost())
                || data.getPath() == null || !data.getPath().startsWith("/iplayer/")) {
            return null;
        }
        return data.toString();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        pendingEpisodeUrl = iplayerUrlFrom(intent);
    }

    /** Remote media buttons, which work on any page. */
    private static String mediaActionFor(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_HEADSETHOOK:
                return "toggle";
            case KeyEvent.KEYCODE_MEDIA_PLAY:
                return "play";
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
            case KeyEvent.KEYCODE_MEDIA_STOP:
                return "pause";
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
            case KeyEvent.KEYCODE_MEDIA_SKIP_FORWARD:
            case KeyEvent.KEYCODE_MEDIA_STEP_FORWARD:
                return "forward";
            case KeyEvent.KEYCODE_MEDIA_REWIND:
            case KeyEvent.KEYCODE_MEDIA_SKIP_BACKWARD:
            case KeyEvent.KEYCODE_MEDIA_STEP_BACKWARD:
                return "back";
            case KeyEvent.KEYCODE_CAPTIONS:
                return "subtitles";
            case KeyEvent.KEYCODE_MEDIA_NEXT:
            case KeyEvent.KEYCODE_CHANNEL_UP:
                return "next";
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
            case KeyEvent.KEYCODE_CHANNEL_DOWN:
                return "previous";
            default:
                return null;
        }
    }

    /** While a video is full screen, the D-pad and OK control playback. */
    private static String fullscreenActionFor(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
                return "toggle";
            case KeyEvent.KEYCODE_DPAD_RIGHT:
                return "forward";
            case KeyEvent.KEYCODE_DPAD_LEFT:
                return "back";
            case KeyEvent.KEYCODE_DPAD_UP:
            case KeyEvent.KEYCODE_DPAD_DOWN:
                return "show";
            default:
                return null;
        }
    }

    private void media(String action) {
        webView.evaluateJavascript("window.auntieMedia&&auntieMedia('" + action + "')", null);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onStop() {
        super.onStop();
        stoppedAt = SystemClock.elapsedRealtime();
    }

    @Override
    protected void onRestart() {
        super.onRestart();
        askWhoIsWatching = stoppedAt > 0 && SystemClock.elapsedRealtime() - stoppedAt > ASK_AGAIN_AFTER_MS;
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
        if (pendingEpisodeUrl != null) {
            leaveFullscreen();
            webView.loadUrl(pendingEpisodeUrl);
        } else if (askWhoIsWatching) {
            leaveFullscreen();
            webView.loadUrl(WHO_IS_WATCHING);
        }
        pendingEpisodeUrl = null;
        askWhoIsWatching = false;
        hideSystemBars();
    }

    @Override
    protected void onPause() {
        webView.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        background.shutdown();
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
            }
            return out.toString(StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            return "";
        }
    }

    private static String jsString(String value) {
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '\\': sb.append("\\\\"); break;
                case '"': sb.append("\\\""); break;
                case '\n': sb.append("\\n"); break;
                case '\r': break;
                case ' ': sb.append("\\u2028"); break;
                case ' ': sb.append("\\u2029"); break;
                default: sb.append(c);
            }
        }
        return sb.append('"').toString();
    }
}
