package kr.nogada.game;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/** 싸 둔 웹판(assets/www)을 여는 화면 하나. 인터넷은 쓰지 않는다. */
public final class GameActivity extends Activity {
  /** 바꾸면 하던 저장이 안 보인다. 안드로이드가 이런 앱을 위해 비워 둔 주소다. */
  private static final String HOST = "appassets.androidplatform.net";
  private static final int SAVE = 1;
  private static final int OPEN = 2;

  private static String typeOf(String path) {
    switch (path.substring(path.lastIndexOf('.') + 1)) {
      case "html":
        return "text/html";
      case "js":
        return "text/javascript";
      case "css":
        return "text/css";
      case "json":
        return "application/json";
      case "webmanifest":
        return "application/manifest+json";
      case "svg":
        return "image/svg+xml";
      case "png":
        return "image/png";
      default:
        return "application/octet-stream";
    }
  }

  private WebView web;
  private String saving;
  private ValueCallback<Uri[]> opening;

  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    web = new WebView(this);
    web.setBackgroundColor(getColor(R.color.grass));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setTextZoom(100);
    web.addJavascriptInterface(new Bridge(), "NogadaApp");
    web.setWebViewClient(new Pages());
    web.setWebChromeClient(new Chooser());
    setContentView(web);
    web.loadUrl("https://" + HOST + "/index.html");
  }

  @Override
  protected void onPause() {
    web.onPause();
    super.onPause();
  }

  @Override
  protected void onResume() {
    super.onResume();
    web.onResume();
  }

  @Override
  protected void onDestroy() {
    web.destroy();
    super.onDestroy();
  }

  /** 창이 열려 있으면 닫고, 마을이면 끄지 않고 뒤로 물린다. */
  @Override
  public void onBackPressed() {
    if (web.canGoBack()) web.goBack();
    else moveTaskToBack(true);
  }

  private void start(Intent intent, int code) {
    startActivityForResult(intent, code);
  }

  @Override
  protected void onActivityResult(int code, int result, Intent data) {
    Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
    if (code == OPEN && opening != null) {
      opening.onReceiveValue(uri == null ? null : new Uri[] {uri});
      opening = null;
    }
    if (code == SAVE && saving != null) {
      String how = uri == null ? "cancelled" : write(uri, saving) ? "saved" : "failed";
      saving = null;
      saved(how);
    }
  }

  private boolean write(Uri uri, String text) {
    try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
      out.write(text.getBytes(StandardCharsets.UTF_8));
      return true;
    } catch (IOException | RuntimeException e) {
      return false;
    }
  }

  private void saved(String how) {
    web.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('nogada-saved',{detail:'" + how + "'}))", null);
  }

  /** 웹판의 src/pwa/shell.ts가 부른다. */
  private final class Bridge {
    @JavascriptInterface
    public void saveFile(String name, String text) {
      runOnUiThread(
          () -> {
            saving = text;
            Intent intent =
                new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json")
                    .putExtra(Intent.EXTRA_TITLE, name);
            try {
              start(intent, SAVE);
            } catch (ActivityNotFoundException e) {
              saving = null;
              saved("failed");
            }
          });
    }
  }

  private final class Chooser extends WebChromeClient {
    @Override
    public boolean onShowFileChooser(
        WebView view, ValueCallback<Uri[]> done, FileChooserParams params) {
      if (opening != null) opening.onReceiveValue(null);
      opening = done;
      // 내보낸 파일이 .json으로 안 보이는 파일 앱이 있어 다 보여 준다
      Intent intent =
          new Intent(Intent.ACTION_OPEN_DOCUMENT)
              .addCategory(Intent.CATEGORY_OPENABLE)
              .setType("*/*");
      try {
        start(intent, OPEN);
      } catch (ActivityNotFoundException e) {
        opening = null;
        return false;
      }
      return true;
    }
  }

  private final class Pages extends WebViewClient {
    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
      Uri uri = request.getUrl();
      if (!HOST.equals(uri.getHost())) return null;
      String path = uri.getPath();
      if (path == null || path.equals("/")) path = "/index.html";
      try {
        return new WebResourceResponse(typeOf(path), "utf-8", getAssets().open("www" + path));
      } catch (IOException e) {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), null);
      }
    }

    /** 바깥 주소는 휴대폰의 브라우저로 연다. */
    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
      Uri uri = request.getUrl();
      if (HOST.equals(uri.getHost())) return false;
      try {
        startActivity(new Intent(Intent.ACTION_VIEW, uri));
      } catch (ActivityNotFoundException e) {
        // 열 앱이 없으면 그대로 둔다
      }
      return true;
    }
  }
}
