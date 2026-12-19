package com.fmmanager.mobile;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  private OnBackPressedCallback fmBackCallback;

  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(AppDisplayPlugin.class);
    super.onCreate(savedInstanceState);

    Window window = getWindow();
    if (window != null) {
      window.setStatusBarColor(Color.TRANSPARENT);
      window.setNavigationBarColor(Color.parseColor("#0b111e"));
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        WindowManager.LayoutParams lp = window.getAttributes();
        lp.layoutInDisplayCutoutMode =
          WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        window.setAttributes(lp);
      }
      WindowCompat.setDecorFitsSystemWindows(window, false);
      View decor = window.getDecorView();
      ViewCompat.setOnApplyWindowInsetsListener(decor, (v, insets) -> {
        syncSafeInsetsToWebView();
        return ViewCompat.onApplyWindowInsets(v, insets);
      });
    }

    fmBackCallback = new OnBackPressedCallback(true) {
      @Override
      public void handleOnBackPressed() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) {
          performSystemBack();
          return;
        }
        webView.evaluateJavascript(
          "(function(){try{return window.__fmHandleBack?String(Boolean(window.__fmHandleBack())):'false';}catch(e){return 'false';}})()",
          value -> {
            if ("\"true\"".equals(value) || "true".equals(value)) {
              return;
            }
            performSystemBack();
          }
        );
      }
    };
    getOnBackPressedDispatcher().addCallback(this, fmBackCallback);
  }

  @Override
  public void onWindowFocusChanged(boolean hasFocus) {
    super.onWindowFocusChanged(hasFocus);
    if (hasFocus) {
      AppDisplayPlugin.applySystemBarMode(this, AppDisplayPlugin.desiredFullscreen);
      syncSafeInsetsToWebView();
    }
  }

  private void performSystemBack() {
    if (fmBackCallback != null) {
      fmBackCallback.setEnabled(false);
    }
    getOnBackPressedDispatcher().onBackPressed();
    if (fmBackCallback != null) {
      fmBackCallback.setEnabled(true);
    }
  }

  private void syncSafeInsetsToWebView() {
    WebView webView = getBridge() != null ? getBridge().getWebView() : null;
    if (webView == null) return;
    int topDp = AppDisplayPlugin.computeSafeTopDp(this);
    int bottomDp = AppDisplayPlugin.computeSafeBottomDp(this);
    String js =
      "document.documentElement.style.setProperty('--native-safe-top','" + topDp + "px');" +
      "document.documentElement.style.setProperty('--native-safe-bottom','" + bottomDp + "px');";
    webView.post(() -> webView.evaluateJavascript(js, null));
  }
}
