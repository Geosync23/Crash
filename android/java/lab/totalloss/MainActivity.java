package lab.totalloss;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/** Shows the game from files inside the app. Every request for HOST is answered from assets/www; nothing is downloaded. */
public class MainActivity extends Activity {
  static final String HOST = "appassets.androidplatform.net", START = "https://" + HOST + "/index.html";
  static final int SAVE = 71, OPEN = 72; static final long MOST = 200L << 20;
  WebView web; ValueCallback<Uri[]> waiting; // the page's file input, while the picker is open

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (Build.VERSION.SDK_INT >= 28) try { // draw beside the camera cutout
      WindowManager.LayoutParams p = getWindow().getAttributes(); p.getClass().getField("layoutInDisplayCutoutMode").setInt(p, 1); getWindow().setAttributes(p);
    } catch (Exception e) { }
    open();
  }

  void open() {
    web = new WebView(this); web.setBackgroundColor(Color.rgb(9, 7, 7)); web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100); s.setSupportZoom(false); s.setUseWideViewPort(true);
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { if (HOST.equals(r.getUrl().getHost())) return asset(r.getUrl().getPath()); String k = r.getUrl().getScheme(); /* the game is all aboard: nothing is ever fetched from outside */ return "http".equals(k) || "https".equals(k) ? new WebResourceResponse("text/plain", "utf-8", 403, "Offline", new java.util.HashMap<String, String>(), new java.io.ByteArrayInputStream(new byte[0])) : null; }
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
    });
    web.setWebChromeClient(new WebChromeClient() { // <input type=file> opens the system picker; the app itself never sees the storage
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (waiting != null) waiting.onReceiveValue(null); waiting = cb; Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("*/*");
        try { startActivityForResult(i, OPEN); } catch (ActivityNotFoundException e) { waiting = null; return false; } return true;
      }
    });
    web.addJavascriptInterface(new Files(), "TotalLossFiles");
    setContentView(web); web.loadUrl(START); hide();
  }

  /** Replay export, called by tape-file.js: the page hands over the bytes in pieces, then the system asks where to put them. */
  public class Files {
    File file; FileOutputStream out; String name = "replay.tlreplay"; long left;
    @JavascriptInterface public synchronized boolean begin(String n, double size) {
      try { shut(); if (!(size > 0 && size <= MOST)) return false; left = (long) size; String c = String.valueOf(n).replaceAll("[^\\p{L}\\p{N} ._-]", ""); name = c.length() > 80 ? c.substring(c.length() - 80) : c; file = new File(getCacheDir(), "export.tmp"); out = new FileOutputStream(file); return true; } catch (IOException e) { return false; }
    }
    @JavascriptInterface public synchronized boolean chunk(String b64) {
      try { byte[] b = Base64.decode(b64, Base64.DEFAULT); if (out == null || b.length > left) return false; out.write(b); left -= b.length; return true; } catch (Exception e) { return false; }
    }
    @JavascriptInterface public synchronized boolean save() {
      if (out == null || left != 0) return false; try { shut(); } catch (IOException e) { return false; }
      final Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("application/octet-stream"); i.putExtra(Intent.EXTRA_TITLE, name);
      runOnUiThread(new Runnable() { @Override public void run() { try { startActivityForResult(i, SAVE); } catch (ActivityNotFoundException e) { saved("error"); } } }); return true;
    }
    void shut() throws IOException { if (out != null) { FileOutputStream o = out; out = null; o.close(); } }
  }
  void saved(final String how) { runOnUiThread(new Runnable() { @Override public void run() { web.evaluateJavascript("window.__tlSaved&&window.__tlSaved('" + how + "')", null); } }); }

  @Override protected void onActivityResult(int request, int result, Intent data) {
    final Uri to = result == RESULT_OK && data != null ? data.getData() : null;
    if (request == OPEN) { if (waiting != null) waiting.onReceiveValue(to == null ? null : new Uri[] { to }); waiting = null; }
    else if (request == SAVE) {
      final File from = new File(getCacheDir(), "export.tmp"); if (to == null) { from.delete(); saved("cancel"); return; }
      new Thread() { @Override public void run() {
        String how = "error"; try (InputStream in = new FileInputStream(from); OutputStream o = getContentResolver().openOutputStream(to)) { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n); o.flush(); how = "ok"; } catch (Exception e) { }
        from.delete(); saved(how);
      } }.start();
    } else super.onActivityResult(request, result, data);
  }

  WebResourceResponse asset(String path) {
    Map<String, String> h = new HashMap<String, String>(); h.put("Cache-Control", "no-cache");
    try { InputStream in = getAssets().open("www" + (path.equals("/") ? "/index.html" : path)); return new WebResourceResponse(type(path), text(path) ? "utf-8" : null, 200, "OK", h, in); }
    catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new java.io.ByteArrayInputStream(new byte[0])); }
  }
  static boolean text(String p) { return p.endsWith(".js") || p.endsWith(".html") || p.endsWith(".css"); }
  static String type(String p) { return p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".woff2") ? "font/woff2" : p.endsWith(".png") ? "image/png" : p.endsWith(".webp") ? "image/webp" : p.endsWith(".html") || p.equals("/") ? "text/html" : "application/octet-stream"; }

  void hide() { getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION); }
  @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) hide(); }
  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); hide(); }
  @Override public void onBackPressed() { moveTaskToBack(true); }
}
