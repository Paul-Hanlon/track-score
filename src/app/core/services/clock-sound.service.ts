import { Injectable, signal } from '@angular/core';

export type ClockCue = 'warning' | 'timeout' | 'periodOver';

const STORAGE_KEY = 'trackscore.clockSound';

/** Each cue as beeps: [frequency Hz, length ms, gap after ms]. */
const CUES: Record<ClockCue, [number, number, number][]> = {
  // Two short high pips: five seconds to the whistle.
  warning: [
    [1320, 120, 90],
    [1320, 120, 0],
  ],
  // One long low tone: jam time ran out.
  timeout: [[660, 700, 0]],
  // Three falling tones: the period's time is up.
  periodOver: [
    [990, 220, 80],
    [784, 220, 80],
    [587, 500, 0],
  ],
};

/**
 * Beeps for the jam timer, for phones that can't vibrate (iPhones). The setting is kept on
 * this phone. Browsers only allow sound after a tap, so every jam timer tap calls unlock().
 */
@Injectable({ providedIn: 'root' })
export class ClockSoundService {
  readonly enabled = signal(this.load());
  private ctx: AudioContext | null = null;

  toggle(): void {
    const on = !this.enabled();
    this.enabled.set(on);
    try {
      localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
    } catch {
      // Private browsing: the setting lasts until the page closes.
    }
    if (on) {
      this.unlock();
      this.play('warning');
    }
  }

  /** Call from a tap: creates (or wakes) the audio so later cues can play on their own. */
  unlock(): void {
    if (!this.enabled()) return;
    try {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx ??= new Ctx();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  play(cue: ClockCue): void {
    const ctx = this.ctx;
    if (!this.enabled() || !ctx || ctx.state !== 'running') return;
    let t = ctx.currentTime + 0.02;
    for (const [freq, ms, gap] of CUES[cue]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      // Short ramps either side so the beep doesn't click.
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.25, t + 0.01);
      gain.gain.setValueAtTime(0.25, t + ms / 1000 - 0.02);
      gain.gain.linearRampToValueAtTime(0, t + ms / 1000);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + ms / 1000);
      t += (ms + gap) / 1000;
    }
  }

  private load(): boolean {
    try {
      return localStorage.getItem(STORAGE_KEY) !== 'off';
    } catch {
      return true;
    }
  }
}
