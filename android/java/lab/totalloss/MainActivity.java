package lab.totalloss;

import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** Shows the game from files inside the app. Every request for HOST is answered from assets/www; nothing is downloaded. */
public class MainActivity extends Activity {
  static final String HOST = "appassets.androidplatform.net", START = "https://" + HOST + "/index.html";
  WebView web;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (Build.VERSION.SDK_INT >= 28) try { // draw beside the camera cutout
      WindowManager.LayoutParams p = getWindow().getAttributes(); p.getClass().getField("layoutInDisplayCutoutMode").setInt(p, 1); getWindow().setAttributes(p);
    } catch (Exception e) { }
    open();
  }

  void open() {
    web = new WebView(this); web.setBackgroundColor(Color.rgb(11, 26, 29)); web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100); s.setSupportZoom(false); s.setUseWideViewPort(true);
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return HOST.equals(r.getUrl().getHost()) ? asset(r.getUrl().getPath()) : null; }
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
    });
    setContentView(web); web.loadUrl(START); hide();
  }

  WebResourceResponse asset(String path) {
    Map<String, String> h = new HashMap<String, String>(); h.put("Cache-Control", "no-cache");
    try { InputStream in = getAssets().open("www" + (path.equals("/") ? "/index.html" : path)); return new WebResourceResponse(type(path), text(path) ? "utf-8" : null, 200, "OK", h, in); }
    catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new java.io.ByteArrayInputStream(new byte[0])); }
  }
  static boolean text(String p) { return p.endsWith(".js") || p.endsWith(".html") || p.endsWith(".css"); }
  static String type(String p) { return p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".woff2") ? "font/woff2" : p.endsWith(".png") ? "image/png" : p.endsWith(".html") || p.equals("/") ? "text/html" : "application/octet-stream"; }

  void hide() { getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION); }
  @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) hide(); }
  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); hide(); }
  @Override public void onBackPressed() { moveTaskToBack(true); }
}
