import { Session } from '../models/session.model';
import { createScrim, jamKey } from './scrim';
import { jamPoints, jamTally } from './jam-tally';

function scrimSession(format: 'periods' | 'jams'): Session {
  return { teams: {}, scrim: createScrim(format) } as unknown as Session;
}

describe('jam tally', () => {
  it('periods format: counts from where the jam started, and restarts on the next jam', () => {
    const s = scrimSession('periods');
    s.scrim!.scores['p1'] = { team1: 4, team2: 2 };
    s.scrim!.periodJam = 3;
    const start = jamTally(s)!;
    const base = { id: start.id, points: start.points };

    s.scrim!.scores['p1'] = { team1: 7, team2: 2 };
    const t = jamTally(s)!;
    expect(jamPoints(t, base, 'team1')).toBe(3);
    expect(jamPoints(t, base, 'team2')).toBe(0);

    s.scrim!.periodJam = 4;
    const next = jamTally(s)!;
    expect(next.id).not.toBe(start.id);
    // The old base no longer applies until a new one is taken
    expect(jamPoints(next, base, 'team1')).toBe(0);
  });

  it('jams format: each jam has its own score entry, no base needed', () => {
    const s = scrimSession('jams');
    s.scrim!.currentJam = 2;
    s.scrim!.scores[jamKey(2)] = { team1: 5, team3: 1 };
    const t = jamTally(s)!;
    expect(t.exact).toBe(true);
    expect(jamPoints(t, null, 'team1')).toBe(5);
    expect(jamPoints(t, null, 'team3')).toBe(1);
  });

  it('scrim (two teams): counts from the team totals at the jam start', () => {
    const s = {
      teams: { team1: { score: 10 }, team2: { score: 8 } },
      game: { currentPeriod: 1, currentJam: 5, periods: [] },
    } as unknown as Session;
    const start = jamTally(s)!;
    const base = { id: start.id, points: start.points };
    s.teams.team2.score = 12;
    expect(jamPoints(jamTally(s)!, base, 'team2')).toBe(4);
    expect(jamPoints(jamTally(s)!, base, 'team1')).toBe(0);
  });
});
