package com.fmmanager.mobile;

import android.app.Activity;
import android.view.View;
import android.view.Window;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AppDisplay")
public class AppDisplayPlugin extends Plugin {
  static volatile boolean desiredFullscreen = false;

  @PluginMethod
  public void setFullscreen(PluginCall call) {
    final boolean fullscreen = Boolean.TRUE.equals(call.getBoolean("fullscreen", false));
    desiredFullscreen = fullscreen;
    final Activity activity = getActivity();
    if (activity == null) {
      call.resolve();
      return;
    }
    activity.runOnUiThread(() -> {
      applySystemBarMode(activity, fullscreen);
      JSObject res = new JSObject();
      res.put("fullscreen", fullscreen);
      res.put("safeTopPx", computeSafeTopDp(activity));
      res.put("safeBottomPx", computeSafeBottomDp(activity));
      call.resolve(res);
    });
  }

  @PluginMethod
  public void getInsets(PluginCall call) {
    final Activity activity = getActivity();
    if (activity == null) {
      JSObject empty = new JSObject();
      empty.put("safeTopPx", 0);
      empty.put("safeBottomPx", 0);
      empty.put("fullscreen", desiredFullscreen);
      call.resolve(empty);
      return;
    }
    activity.runOnUiThread(() -> {
      JSObject res = new JSObject();
      res.put("safeTopPx", computeSafeTopDp(activity));
      res.put("safeBottomPx", computeSafeBottomDp(activity));
      res.put("fullscreen", desiredFullscreen);
      call.resolve(res);
    });
  }

  static void applySystemBarMode(Activity activity, boolean fullscreen) {
    Window window = activity.getWindow();
    if (window == null) return;
    View decor = window.getDecorView();
    WindowCompat.setDecorFitsSystemWindows(window, false);
    WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decor);
    if (controller != null) {
      controller.setAppearanceLightStatusBars(false);
      controller.setAppearanceLightNavigationBars(false);
      controller.setSystemBarsBehavior(
        WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      );
      if (fullscreen) {
        controller.hide(WindowInsetsCompat.Type.statusBars());
      } else {
        controller.show(WindowInsetsCompat.Type.statusBars());
      }
    }
    ViewCompat.requestApplyInsets(decor);
  }

  static int computeSafeTopDp(Activity activity) {
    View decor = activity.getWindow() != null ? activity.getWindow().getDecorView() : null;
    if (decor == null) return 0;
    WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(decor);
    if (insets == null) return desiredFullscreen ? 0 : 28;
    Insets barAndCutout = insets.getInsets(
      desiredFullscreen
        ? WindowInsetsCompat.Type.displayCutout()
        : (WindowInsetsCompat.Type.statusBars() | WindowInsetsCompat.Type.displayCutout())
    );
    float density = activity.getResources().getDisplayMetrics().density;
    int dp = Math.round(barAndCutout.top / Math.max(1f, density));
    if (!desiredFullscreen && dp < 28) {
      dp = 28;
    }
    return dp;
  }

  static int computeSafeBottomDp(Activity activity) {
    View decor = activity.getWindow() != null ? activity.getWindow().getDecorView() : null;
    if (decor == null) return 0;
    WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(decor);
    if (insets == null) return 0;
    Insets nav = insets.getInsets(WindowInsetsCompat.Type.navigationBars());
    float density = activity.getResources().getDisplayMetrics().density;
    return Math.round(nav.bottom / Math.max(1f, density));
  }
}
