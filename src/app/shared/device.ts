import { DestroyRef } from '@angular/core';

/** Vibrate (Android). iPhone browsers have no vibration, so this does nothing there. */
export function buzz(pattern: number[]): void {
  navigator.vibrate?.(pattern);
}

type WakeLock = { release(): Promise<void> };
type WakeNavigator = Navigator & { wakeLock?: { request(type: 'screen'): Promise<WakeLock> } };

/**
 * Keeps the screen on while `wanted()` is true and the component lives (officials can't keep
 * tapping a phone to stop it sleeping). Asks again when the page comes back into view; ignored
 * where the browser can't (older iPhones, battery saver).
 */
export function keepScreenAwake(destroyRef: DestroyRef, wanted: () => boolean): () => void {
  let lock: WakeLock | null = null;
  const request = async () => {
    const wl = (navigator as WakeNavigator).wakeLock;
    if (!wl || !wanted() || lock || document.visibilityState !== 'visible') return;
    try {
      lock = await wl.request('screen');
      // The browser drops the lock when the page is hidden.
      (lock as unknown as EventTarget).addEventListener?.('release', () => (lock = null));
    } catch {
      // Not allowed right now; everything still works.
    }
  };
  const onVisible = () => void request();
  document.addEventListener('visibilitychange', onVisible);
  destroyRef.onDestroy(() => {
    document.removeEventListener('visibilitychange', onVisible);
    void lock?.release().catch(() => undefined);
  });
  return () => void request();
}
