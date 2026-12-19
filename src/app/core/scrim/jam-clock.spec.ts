import { describe, expect, it } from 'vitest';
import {
  applyAction,
  carryPenalties,
  clockView,
  newClock,
  pausePenalties,
  penaltyKey,
  penaltyLeft,
  settle,
} from './jam-clock';
import { JamClock, Penalty } from '../models/session.model';

function run(c: JamClock, ...steps: [number, Parameters<typeof applyAction>[1]][]) {
  let advance = 0;
  for (const [at, action] of steps) {
    const s = settle(c, at);
    advance += s.advance;
    const r = applyAction(s.clock, action, at);
    if (r) {
      c = r.clock;
      advance += r.advance;
    } else c = s.clock;
  }
  return { c, advance };
}

describe('jam clock', () => {
  it('first start keeps jam 1; the jam runs 2:00 then 30s lineup starts the next jam', () => {
    const { c, advance } = run(newClock(), [0, { type: 'start' }]);
    expect(advance).toBe(0);
    expect(clockView(c, 60_000)).toMatchObject({ phase: 'jam', leftMs: 60_000 });
    // Time up: lineup, jam number unchanged.
    expect(clockView(c, 125_000)).toMatchObject({ phase: 'lineup', leftMs: 25_000, pending: 0 });
    expect(clockView(c, 146_000)).toMatchObject({ phase: 'lineup', warning: true });
    // Lineup over: the next jam starts and only now does the jam number move.
    const later = settle(c, 151_000);
    expect(later.advance).toBe(1);
    expect(later.clock).toMatchObject({ phase: 'jam', jamStart: 150_000, seq: 2 });
  });

  it('ending early, then going back, shows the jam time as if it never stopped', () => {
    const { c } = run(newClock(), [0, { type: 'start' }], [40_000, { type: 'end' }]);
    expect(clockView(c, 45_000)).toMatchObject({ phase: 'lineup', canResume: true });
    const back = applyAction(settle(c, 50_000).clock, { type: 'resume' }, 50_000)!;
    expect(back.advance).toBe(0);
    expect(clockView(back.clock, 50_000)).toMatchObject({ phase: 'jam', leftMs: 70_000 });
  });

  it('pauses the lineup and restarts it from 10s', () => {
    const { c } = run(
      newClock(),
      [0, { type: 'start' }],
      [10_000, { type: 'end' }],
      [20_000, { type: 'pause' }],
    );
    expect(clockView(c, 99_000)).toMatchObject({ phase: 'paused', leftMs: 20_000 });
    const r = run(c, [100_000, { type: 'restart', fromMs: 10_000 }]);
    expect(clockView(r.c, 104_000)).toMatchObject({ phase: 'lineup', leftMs: 6_000 });
    expect(settle(r.c, 110_000).advance).toBe(1);
  });

  it('a penalty only counts down while a jam runs, and catches up when the jam is resumed', () => {
    const { c } = run(newClock(), [0, { type: 'start' }]);
    const p: Penalty = {
      team: 'team1',
      player: '12',
      servedMs: 0,
      since: 20_000,
      seq: c.seq,
      startedBy: 'u',
    };
    expect(penaltyLeft(p, c, 30_000)).toBe(20_000);
    const ended = run(c, [30_000, { type: 'end' }]).c;
    expect(penaltyLeft(p, ended, 40_000)).toBe(20_000); // paused
    const back = run(ended, [40_000, { type: 'resume' }]).c;
    expect(penaltyLeft(p, back, 40_000)).toBe(10_000); // the gap counted
  });

  it('carries a penalty over into the next jam', () => {
    const { c } = run(newClock(), [0, { type: 'start' }]);
    const p: Penalty = {
      team: 'team1',
      player: '7',
      servedMs: 0,
      since: 110_000,
      seq: c.seq,
      startedBy: 'u',
    };
    const next = settle(c, 150_000).clock;
    const carried = carryPenalties({ a: p }, c, next, 150_000)['a'];
    expect(carried.servedMs).toBe(10_000);
    expect(penaltyLeft(carried, next, 160_000)).toBe(10_000);
  });

  it('without a jam clock a penalty runs on wall time', () => {
    const p: Penalty = {
      team: 'team2',
      player: '3',
      servedMs: 0,
      since: 0,
      seq: 0,
      startedBy: 'u',
    };
    expect(penaltyLeft(p, undefined, 25_000)).toBe(5_000);
  });
});

describe('starting a period with its lineup', () => {
  it('counts the 30s lineup down, then the first jam starts itself as jam 1', () => {
    const { c, advance } = run(newClock(), [0, { type: 'lineup' }]);
    expect(advance).toBe(0);
    expect(clockView(c, 10_000)).toMatchObject({ phase: 'lineup', leftMs: 20_000 });
    expect(clockView(c, 26_000).warning).toBe(true);
    const s = settle(c, 31_000);
    expect(s.clock.phase).toBe('jam');
    expect(s.clock.jamStart).toBe(30_000);
    // The jam number has not been used yet in this period, so it stays put
    expect(s.advance).toBe(0);
  });

  it('after a reset that keeps the jam used, the lineup leads into the next jam number', () => {
    const played = run(
      newClock(),
      [0, { type: 'start' }],
      [1000, { type: 'reset', keepUsed: true }],
    );
    const { c } = run(played.c, [2000, { type: 'lineup' }]);
    expect(settle(c, 32_000).advance).toBe(1);
  });

  it('only starts from idle, and can be paused or started now like any lineup', () => {
    const { c } = run(newClock(), [0, { type: 'lineup' }]);
    expect(applyAction(c, { type: 'lineup' }, 1000)).toBeNull();
    expect(applyAction(c, { type: 'pause' }, 1000)?.clock.phase).toBe('paused');
    expect(applyAction(c, { type: 'start' }, 1000)?.clock.phase).toBe('jam');
    expect(clockView(c, 1000).canResume).toBe(false);
  });
});

describe('stacked penalties', () => {
  it('two penalties are served back to back', () => {
    const p: Penalty = {
      team: 'team1',
      player: 'J',
      servedMs: 0,
      since: 0,
      seq: 0,
      startedBy: 'u',
    };
    expect(penaltyLeft(p, undefined, 10_000)).toBe(20_000);
    expect(penaltyLeft({ ...p, count: 2 }, undefined, 10_000)).toBe(50_000);
    expect(penaltyLeft({ ...p, count: 2 }, undefined, 70_000)).toBe(0);
  });

  it('keys each skater safely for the penalty tally', () => {
    expect(penaltyKey('#12 Jane Smith')).toBe('_12_Jane_Smith');
    expect(penaltyKey('a.b/c')).toBe('a_b_c');
  });
});

describe('penalty pause without a jam timer', () => {
  it('stops the clock while paused and carries on from the same time', () => {
    const p: Penalty = {
      team: 'team1',
      player: '3',
      servedMs: 0,
      since: 0,
      seq: 0,
      startedBy: 'u',
    };
    const paused = pausePenalties({ a: p }, true, 10_000)['a'];
    expect(penaltyLeft(paused, undefined, 50_000)).toBe(20_000);
    const going = pausePenalties({ a: paused }, false, 60_000)['a'];
    expect(penaltyLeft(going, undefined, 65_000)).toBe(15_000);
  });
});

describe('penalty pause only touches what needs it', () => {
  it('resuming leaves a running penalty with its time', () => {
    const running: Penalty = {
      team: 'team1',
      player: '1',
      servedMs: 0,
      since: 0,
      seq: 0,
      startedBy: 'u',
    };
    const held: Penalty = { ...running, player: '2', servedMs: 5_000, since: 0, paused: true };
    const out = pausePenalties({ running, held }, false, 10_000);
    expect(out['running']).toBe(running);
    expect(penaltyLeft(out['running'], undefined, 10_000)).toBe(20_000);
    expect(out['held'].paused).toBe(false);
  });
});
