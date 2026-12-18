package io.github.dhruvrailearner.polaris;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final int OPEN = 1, SAVE = 2;
    private static final int BAR = Color.rgb(35, 75, 84);
    private WebView browser;
    private WebMessagePort exportPort;
    private ValueCallback<Uri[]> pendingFile;
    private String pendingBackup;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(BAR);
        getWindow().setStatusBarColor(BAR);
        getWindow().setNavigationBarColor(BAR);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        browser = new WebView(this);
        browser.setBackgroundColor(Color.rgb(243, 241, 233));
        root.addView(browser, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        WebSettings settings = browser.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        browser.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return localResponse(req);
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri url = req.getUrl();
                if (local(url)) return false;
                if (req.isForMainFrame() && "https".equals(url.getScheme()) && req.hasGesture()) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
                    } catch (ActivityNotFoundException e) {
                        toast("No browser could open that link.");
                    }
                }
                return true;
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (local(Uri.parse(url))) connectBackupPort(view);
            }
        });
        browser.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result,
                                                       FileChooserParams params) {
                if (pendingFile != null) pendingFile.onReceiveValue(null);
                pendingFile = result;
                Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                open.setType("*/*");
                open.putExtra(Intent.EXTRA_MIME_TYPES, new String[] {
                    "application/json", "text/*", "application/octet-stream"
                });
                try {
                    startActivityForResult(open, OPEN);
                } catch (ActivityNotFoundException e) {
                    pendingFile = null;
                    result.onReceiveValue(null);
                    toast("No file picker is available.");
                }
                return true;
            }
        });
        browser.loadUrl(ORIGIN + "/");
    }

    private static boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getAuthority());
    }

    private static String mime(String name) {
        if (name.endsWith(".html")) return "text/html";
        if (name.endsWith(".js") || name.endsWith(".mjs")) return "text/javascript";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".woff2")) return "font/woff2";
        if (name.endsWith(".woff")) return "font/woff";
        if (name.endsWith(".ttf")) return "font/ttf";
        if (name.endsWith(".webmanifest")) return "application/manifest+json";
        return "application/octet-stream";
    }

    private WebResourceResponse localResponse(WebResourceRequest req) {
        Uri uri = req.getUrl();
        String path = uri.getPath();
        if (local(uri) && "GET".equals(req.getMethod()) && path != null &&
                path.startsWith("/") && !path.contains("..") && !path.contains("\\") && path.indexOf(0) < 0) {
            // BrowserRouter routes load the same entry point on a reload or process restart.
            String file = req.isForMainFrame() ? "index.html" : path.substring(1);
            try {
                InputStream data = getAssets().open("web/" + file, AssetManager.ACCESS_STREAMING);
                String type = mime(file);
                return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, 200,
                        "OK", Collections.singletonMap("Cache-Control", "no-store"), data);
            } catch (IOException ignored) {
                // Never fall back to network for a missing asset.
            }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    // The site exports JSON via detached blob anchors, which WebView cannot download.
    // Send only those documents through an origin-scoped port to Android's Save dialog.
    private void connectBackupPort(WebView view) {
        if (exportPort != null) exportPort.close();
        WebMessagePort[] pair = view.createWebMessageChannel();
        exportPort = pair[0];
        exportPort.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort port, WebMessage message) {
                String data = message.getData();
                if (data == null || pendingBackup != null) return;
                int split = data.indexOf('\n');
                if (split < 1 || split > 80 || data.length() > 10 * 1024 * 1024) {
                    toast("Backup could not be exported.");
                    return;
                }
                String name = data.substring(0, split);
                if (!name.matches("polaris-(backup|events-v2)-[0-9-]+\\.json")) return;
                pendingBackup = data.substring(split + 1);
                Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                save.setType("application/json").putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(save, SAVE);
                } catch (ActivityNotFoundException e) {
                    pendingBackup = null;
                    toast("No file picker is available.");
                }
            }
        });
        view.evaluateJavascript(
            "(()=>{window.addEventListener('message',function onPort(e){"
            + "if(e.data!=='polaris-export'||!e.ports[0])return;"
            + "window.removeEventListener('message',onPort);window.polarisExport=e.ports[0];});"
            + "if(window.polarisExport)return;"
            + "const blobs=new Map(),create=URL.createObjectURL.bind(URL),drop=URL.revokeObjectURL.bind(URL);"
            + "URL.createObjectURL=b=>{const url=create(b);if(b.type==='application/json')blobs.set(url,b);return url;};"
            + "URL.revokeObjectURL=url=>{blobs.delete(url);drop(url);};"
            + "const click=HTMLAnchorElement.prototype.click;"
            + "HTMLAnchorElement.prototype.click=function(){const blob=blobs.get(this.href);"
            + "if(!blob||!this.download||!window.polarisExport)return click.call(this);"
            + "const name=this.download;blob.text().then(s=>window.polarisExport.postMessage(name+'\\n'+s));};"
            + "})()", ignored -> {
                if (browser == view && exportPort == pair[0]) {
                    view.postWebMessage(new WebMessage("polaris-export", new WebMessagePort[] {pair[1]}),
                            Uri.parse(ORIGIN));
                }
            });
    }

    @Override protected void onActivityResult(int request, int result, Intent intent) {
        super.onActivityResult(request, result, intent);
        Uri doc = result == RESULT_OK && intent != null ? intent.getData() : null;
        if (doc != null && !"content".equals(doc.getScheme())) doc = null;
        if (request == OPEN && pendingFile != null) {
            pendingFile.onReceiveValue(doc == null ? null : new Uri[] {doc});
            pendingFile = null;
        } else if (request == SAVE && pendingBackup != null) {
            final Uri destination = doc;
            final String body = pendingBackup;
            pendingBackup = null;
            if (destination == null) { toast("Backup cancelled."); return; }
            new Thread(() -> {
                try (OutputStream out = getContentResolver().openOutputStream(destination, "wt")) {
                    if (out == null) throw new IOException();
                    out.write(body.getBytes(StandardCharsets.UTF_8));
                } catch (IOException | SecurityException e) {
                    runOnUiThread(() -> toast("Could not save the backup."));
                    return;
                }
                runOnUiThread(() -> toast("Backup saved."));
            }).start();
        }
    }

    private void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_SHORT).show();
    }

    @Override public void onBackPressed() {
        if (browser.canGoBack()) browser.goBack();
        else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        if (pendingFile != null) pendingFile.onReceiveValue(null);
        if (exportPort != null) exportPort.close();
        if (browser != null) {
            ((FrameLayout) browser.getParent()).removeView(browser);
            browser.destroy();
            browser = null;
        }
        super.onDestroy();
    }
}
