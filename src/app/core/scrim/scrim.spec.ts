import {
  SCRIM_SCHEDULE,
  addMinutes,
  parsePlayers,
  periodTimeLabel,
  teamRunningOrder,
  SCRIM_TEAMS,
  computeScrimResults,
  createScrim,
  offTeam,
  periodKey,
  scoringPeriodsFor,
} from './scrim';
import { Scrim, TeamKey } from '../models/session.model';

function withScores(rows: [Partial<Record<TeamKey, number>>][]): Scrim {
  const scrim = createScrim();
  rows.forEach(([s], i) => (scrim.scores[periodKey(i + 1)] = s));
  return scrim;
}

describe('scrim schedule', () => {
  it('has every team play 4 periods, meet each opponent twice, and score 2', () => {
    for (const team of SCRIM_TEAMS) {
      const playing = SCRIM_SCHEDULE.filter((p) => p.teams.includes(team));
      expect(playing.length).toBe(4);
      expect(SCRIM_SCHEDULE.filter((p) => offTeam(p) === team).length).toBe(2);
      for (const other of SCRIM_TEAMS.filter((t) => t !== team)) {
        const meetings = playing.filter((p) => p.teams.includes(other));
        expect(meetings.length).toBe(2);
        // One meeting in white, one in black
        expect(meetings.filter((p) => p.white === team).length).toBe(1);
      }
    }
  });

  it('matches the agreed running order and jerseys', () => {
    const letter = { team1: 'A', team2: 'B', team3: 'C' } as const;
    const described = SCRIM_SCHEDULE.map((p) =>
      p.teams.map((t) => `${letter[t]}(${p.white === t ? 'W' : 'B'})`).join(' v '),
    );
    expect(described).toEqual([
      'A(W) v B(B)',
      'B(B) v C(W)',
      'C(W) v A(B)',
      'A(B) v B(W)',
      'B(W) v C(B)',
      'C(B) v A(W)',
    ]);
  });

  it('seeds isolated zero scores for only the two playing teams each period', () => {
    const scrim = createScrim();
    expect(scrim.scores['p1']).toEqual({ team1: 0, team2: 0 });
    expect(scrim.scores['p2']).toEqual({ team2: 0, team3: 0 });
    expect(Object.keys(scrim.scores)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
  });

  it('gives every period the default first-whistle time and length', () => {
    const scrim = createScrim();
    expect(scrim.periods.map(periodTimeLabel)).toEqual([
      '11:35–11:55',
      '12:00–12:20',
      '12:25–12:45',
      '12:50–13:05',
      '13:10–13:25',
      '13:30–13:45',
    ]);
  });

  it('formats times safely', () => {
    expect(addMinutes('23:50', 15)).toBe('00:05');
    expect(addMinutes('bad', 5)).toBe('');
    expect(periodTimeLabel({ teams: ['team1', 'team2'], white: 'team1' })).toBe('');
    expect(periodTimeLabel({ teams: ['team1', 'team2'], white: 'team1', start: '09:00' })).toBe(
      '09:00',
    );
  });

  it('parses pasted roster lines with optional skater numbers', () => {
    expect(
      parsePlayers('12 Jane Smith\n#007  Roller Ruth\n\n  Sam Jones \nR2D2 Droid Dee'),
    ).toEqual([
      { number: '12', name: 'Jane Smith' },
      { number: '007', name: 'Roller Ruth' },
      { number: '', name: 'Sam Jones' },
      { number: 'R2D2', name: 'Droid Dee' },
    ]);
  });

  it("lays out a team's day in order", () => {
    const order = teamRunningOrder(createScrim(), 'team1');
    expect(
      order.map((o) => (o.playing ? `${o.n}:${o.opponent}:${o.jersey}` : `${o.n}:off`)),
    ).toEqual([
      '1:team2:white',
      '2:off',
      '3:team3:black',
      '4:team2:black',
      '5:off',
      '6:team3:white',
    ]);
  });

  it('knows when each team keeps score', () => {
    const scrim = createScrim();
    expect(scoringPeriodsFor(scrim, 'team3')).toEqual([1, 4]);
    expect(scoringPeriodsFor(scrim, 'team1')).toEqual([2, 5]);
    expect(scoringPeriodsFor(scrim, 'team2')).toEqual([3, 6]);
  });
});

describe('computeScrimResults', () => {
  it('totals points, head-to-head and podium', () => {
    const scrim = withScores([
      [{ team1: 10, team2: 5 }], // A v B
      [{ team2: 8, team3: 12 }], // B v C
      [{ team3: 4, team1: 6 }], // C v A
      [{ team1: 3, team2: 9 }], // A v B
      [{ team2: 7, team3: 7 }], // B v C
      [{ team3: 20, team1: 2 }], // C v A
    ]);
    const r = computeScrimResults(scrim);

    const byTeam = Object.fromEntries(r.standings.map((s) => [s.team, s]));
    expect(byTeam['team1']).toMatchObject({ pointsFor: 21, pointsAgainst: 38, won: 2, lost: 2 });
    expect(byTeam['team2']).toMatchObject({
      pointsFor: 29,
      pointsAgainst: 32,
      won: 1,
      lost: 2,
      tied: 1,
    });
    expect(byTeam['team3']).toMatchObject({
      pointsFor: 43,
      pointsAgainst: 23,
      won: 2,
      lost: 1,
      tied: 1,
    });

    expect(r.standings.map((s) => [s.team, s.rank])).toEqual([
      ['team3', 1],
      ['team2', 2],
      ['team1', 3],
    ]);

    const ab = r.headToHead.find((h) => h.teams[0] === 'team1' && h.teams[1] === 'team2')!;
    expect(ab).toMatchObject({ points: [13, 14], periods: [1, 4], leader: 'team2' });
    const ac = r.headToHead.find((h) => h.teams[0] === 'team1' && h.teams[1] === 'team3')!;
    expect(ac).toMatchObject({ points: [8, 24], periods: [3, 6], leader: 'team3' });
  });

  it('breaks a two-way tie on points difference, then head-to-head', () => {
    // A and B both score 20 at +1; A wins their meetings 11-9.
    const scrim = withScores([
      [{ team1: 6, team2: 5 }],
      [{ team2: 6, team3: 4 }],
      [{ team3: 5, team1: 5 }],
      [{ team1: 5, team2: 4 }],
      [{ team2: 5, team3: 4 }],
      [{ team3: 5, team1: 4 }],
    ]);
    const r = computeScrimResults(scrim);
    expect(r.standings.map((s) => [s.team, s.rank])).toEqual([
      ['team1', 1],
      ['team2', 2],
      ['team3', 3],
    ]);
  });

  it('shares a rank when teams cannot be separated', () => {
    const r = computeScrimResults(createScrim());
    expect(r.standings.map((s) => s.rank)).toEqual([1, 1, 1]);
  });
});
