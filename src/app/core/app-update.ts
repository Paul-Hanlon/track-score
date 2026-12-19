import { DestroyRef, inject, Injectable } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

/**
 * The installed app serves its saved copy first, so a new deploy arrives in the background.
 * Once it's downloaded, switch over the next time the app is out of sight (so nobody's screen
 * reloads mid-jam), and look for one whenever the app comes back into view.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdate {
  private sw = inject(SwUpdate);
  private ready = false;

  constructor() {
    if (!this.sw.isEnabled) return;
    const subs = [
      this.sw.versionUpdates.subscribe((e) => {
        if (e.type !== 'VERSION_READY') return;
        this.ready = true;
        if (document.hidden) location.reload();
      }),
      // A broken saved copy can't be fixed in place: start again from the network.
      this.sw.unrecoverable.subscribe(() => location.reload()),
    ];
    const onVisibility = () => {
      if (document.hidden && this.ready) location.reload();
      else if (!document.hidden) void this.sw.checkForUpdate().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() => {
      subs.forEach((s) => s.unsubscribe());
      document.removeEventListener('visibilitychange', onVisibility);
    });
  }
}
