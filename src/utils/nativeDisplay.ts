import { Capacitor, registerPlugin } from '@capacitor/core';

export interface DisplaySettings {
  fullscreen: boolean;
  swipeBackEnabled: boolean;
}

const DISPLAY_SETTINGS_KEY = 'fm27_display_settings_v1';

interface AppDisplayPlugin {
  setFullscreen(options: { fullscreen: boolean }): Promise<{
    fullscreen: boolean;
    safeTopPx: number;
    safeBottomPx: number;
  }>;
  getInsets(): Promise<{
    fullscreen: boolean;
    safeTopPx: number;
    safeBottomPx: number;
  }>;
}

const AppDisplay = registerPlugin<AppDisplayPlugin>('AppDisplay');

export function loadDisplaySettings(): DisplaySettings {
  try {
    const raw = localStorage.getItem(DISPLAY_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DisplaySettings>;
      return {
        fullscreen: Boolean(parsed.fullscreen),
        swipeBackEnabled: parsed.swipeBackEnabled !== false
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    fullscreen: false,
    swipeBackEnabled: true
  };
}

export function saveDisplaySettings(settings: DisplaySettings): void {
  try {
    localStorage.setItem(DISPLAY_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export async function applyDisplaySettings(settings: DisplaySettings): Promise<void> {
  const root = document.documentElement;
  root.classList.toggle('fm-fullscreen', settings.fullscreen);

  if (Capacitor.getPlatform() === 'android') {
    try {
      const res = await AppDisplay.setFullscreen({ fullscreen: settings.fullscreen });
      const top = typeof res?.safeTopPx === 'number' ? res.safeTopPx : settings.fullscreen ? 0 : 32;
      const bottom = typeof res?.safeBottomPx === 'number' ? res.safeBottomPx : 0;
      root.style.setProperty('--native-safe-top', `${top}px`);
      root.style.setProperty('--native-safe-bottom', `${bottom}px`);
    } catch {
      root.style.setProperty('--native-safe-top', settings.fullscreen ? '0px' : '32px');
    }
    return;
  }

  // iOS WKWebView & Web browsers supply exact env(safe-area-inset-*) natively
  root.style.setProperty('--native-safe-top', '0px');
  root.style.setProperty('--native-safe-bottom', '0px');
}

export async function syncNativeInsetsOnce(settings: DisplaySettings): Promise<void> {
  const root = document.documentElement;
  if (Capacitor.getPlatform() === 'android') {
    try {
      const res = await AppDisplay.setFullscreen({ fullscreen: settings.fullscreen });
      const top = typeof res?.safeTopPx === 'number' ? res.safeTopPx : settings.fullscreen ? 0 : 32;
      const bottom = typeof res?.safeBottomPx === 'number' ? res.safeBottomPx : 0;
      root.style.setProperty('--native-safe-top', `${top}px`);
      root.style.setProperty('--native-safe-bottom', `${bottom}px`);
    } catch {
      root.style.setProperty('--native-safe-top', settings.fullscreen ? '0px' : '32px');
    }
    return;
  }
  root.style.setProperty('--native-safe-top', '0px');
  root.style.setProperty('--native-safe-bottom', '0px');
}

declare global {
  interface Window {
    __fmHandleBack?: () => boolean;
  }
}

const backHandlerStack: Array<() => boolean> = [];

/**
 * Registers a LIFO back handler (for nested modals/overlays) so Android hardware back
 * and left/right edge swipe always close the top-most UI layer first.
 */
export function pushBackHandler(fn: () => boolean): () => void {
  backHandlerStack.push(fn);
  return () => {
    const idx = backHandlerStack.lastIndexOf(fn);
    if (idx >= 0) backHandlerStack.splice(idx, 1);
  };
}

/**
 * Installs both native Android OnBackPressed bridge (`window.__fmHandleBack`)
 * and left/right edge swipe-back touch recognition for mobile WebViews/tablets/browsers.
 */
export function registerBackNavigationHandler(
  fallbackHandler: () => boolean,
  swipeEnabled: boolean
): () => void {
  const dispatchTopFirst = (): boolean => {
    for (let i = backHandlerStack.length - 1; i >= 0; i--) {
      try {
        if (backHandlerStack[i]()) return true;
      } catch {
        // ignore handler error and continue stack
      }
    }
    return fallbackHandler();
  };

  window.__fmHandleBack = dispatchTopFirst;

  const onContextMenu = (e: MouseEvent) => {
    const t = e.target;
    if (
      t instanceof HTMLInputElement ||
      t instanceof HTMLTextAreaElement ||
      (t instanceof HTMLElement && t.isContentEditable)
    ) {
      return;
    }
    e.preventDefault();
  };
  window.addEventListener('contextmenu', onContextMenu);

  if (!swipeEnabled) {
    return () => {
      if (window.__fmHandleBack === dispatchTopFirst) {
        delete window.__fmHandleBack;
      }
      window.removeEventListener('contextmenu', onContextMenu);
    };
  }

  let startX = 0;
  let startY = 0;
  let trackingEdge: 'left' | 'right' | null = null;

  const isInteractiveInput = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select';
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1 || isInteractiveInput(e.target)) {
      trackingEdge = null;
      return;
    }
    const t = e.touches[0];
    startX = t.clientX;
    startY = t.clientY;
    const w = window.innerWidth || document.documentElement.clientWidth || 412;
    if (startX <= 56) {
      trackingEdge = 'left';
    } else if (startX >= w - 56) {
      trackingEdge = 'right';
    } else {
      trackingEdge = null;
    }
  };

  const onTouchEnd = (e: TouchEvent) => {
    if (!trackingEdge || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;
    const isHorizontalEnough = Math.abs(dy) < 60;
    const triggered =
      isHorizontalEnough &&
      ((trackingEdge === 'left' && dx >= 64) || (trackingEdge === 'right' && dx <= -64));
    trackingEdge = null;
    if (triggered) {
      dispatchTopFirst();
    }
  };

  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchend', onTouchEnd, { passive: true });

  return () => {
    if (window.__fmHandleBack === dispatchTopFirst) {
      delete window.__fmHandleBack;
    }
    window.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('touchend', onTouchEnd);
    window.removeEventListener('contextmenu', onContextMenu);
  };
}
