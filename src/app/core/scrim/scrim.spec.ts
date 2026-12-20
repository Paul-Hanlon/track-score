import {
  SCRIM_SCHEDULE,
  gameClock,
  addMinutes,
  parsePlayers,
  periodTimeLabel,
  teamRunningOrder,
  SCRIM_TEAMS,
  computeScrimResults,
  createScrim,
  offTeam,
  periodKey,
  periodJamMove,
  periodWindow,
  scoringPeriodsFor,
  currentMatchup,
  currentScoreKey,
  defaultTimings,
  jamKey,
  jamMatchup,
  jamSeed,
  nextOffJam,
  playedJams,
  scrimHasScores,
  teamJamCycle,
  turnLabel,
  jamsPerTurn,
  jamCycleTurns,
  scrimTops,
  topFor,
  withColour,
  withCount,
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
      '11:40–12:00',
      '12:05–12:25',
      '12:30–12:50',
      '12:55–13:10',
      '13:15–13:30',
      '13:35–13:50',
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
      order.map((o) => (o.playing ? `${o.n}:${o.opponent}:${o.top!.key}` : `${o.n}:off`)),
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
    expect(ab).toMatchObject({ points: [13, 14], bouts: [1, 4], leader: 'team2' });
    const ac = r.headToHead.find((h) => h.teams[0] === 'team1' && h.teams[1] === 'team3')!;
    expect(ac).toMatchObject({ points: [8, 24], bouts: [3, 6], leader: 'team3' });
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

describe('running order length', () => {
  it('repeats the six-period order for longer scrims and keeps each team on two colours', () => {
    const scrim = createScrim('periods', 9);
    expect(scrim.periods.length).toBe(9);
    expect(scrim.periods[6]).toMatchObject({ teams: ['team1', 'team2'], white: 'team1' });
    expect(Object.keys(scrim.scores)).toHaveLength(9);
    expect(scrim.scores['p9']).toEqual({ team3: 0, team1: 0 });
  });

  it('carries on the timings past the agreed six periods', () => {
    const t = defaultTimings('periods', 8);
    expect(t[5]).toEqual({ start: '13:35', minutes: 15 });
    expect(t[6]).toEqual({ start: '13:55', minutes: 15 });
    expect(t[7]).toEqual({ start: '14:15', minutes: 15 });
    expect(defaultTimings('jams', 3)).toEqual([
      { start: '11:40', minutes: 30 },
      { start: '12:20', minutes: 30 },
      { start: '13:00', minutes: 30 },
    ]);
  });

  it('keeps the times the host set when only the number of periods changes', () => {
    const before = createScrim('periods', 6);
    before.periods[1] = { ...before.periods[1], start: '12:10', minutes: 18 };
    before.keepers.team3 = ['uid-c'];
    const after = createScrim('periods', 4, before);
    expect(after.periods).toHaveLength(4);
    expect(after.periods[1]).toMatchObject({ start: '12:10', minutes: 18 });
    expect(after.keepers.team3).toEqual(['uid-c']);
    // Switching format starts the times afresh
    expect(createScrim('jams', 2, before).periods[1]).toEqual({ start: '12:20', minutes: 30 });
  });

  it('clamps the number of periods', () => {
    expect(createScrim('periods', 0).periods).toHaveLength(1);
    expect(createScrim('jams', 99).periods).toHaveLength(12);
  });
});

describe('jams format', () => {
  it('rotates the matchup every jam and carries the rotation on', () => {
    const letter = { team1: 'A', team2: 'B', team3: 'C' } as const;
    const pairs = [1, 2, 3, 4, 5, 6, 7].map((n) =>
      jamMatchup(n)
        .teams.map((t) => letter[t])
        .join(''),
    );
    expect(pairs).toEqual(['AB', 'BC', 'CA', 'AB', 'BC', 'CA', 'AB']);
    expect(offTeam(jamMatchup(1))).toBe('team3');
    expect(offTeam(jamMatchup(2))).toBe('team1');
    expect(offTeam(jamMatchup(3))).toBe('team2');
    expect(jamSeed(2)).toEqual({ team2: 0, team3: 0 });
  });

  it('starts at jam 1 with only its two teams on the scoresheet', () => {
    const scrim = createScrim('jams', 2);
    expect(scrim.format).toBe('jams');
    expect(scrim.currentJam).toBe(1);
    expect(scrim.periods).toEqual([
      { start: '11:40', minutes: 30 },
      { start: '12:20', minutes: 30 },
    ]);
    expect(scrim.scores).toEqual({ j1: { team1: 0, team2: 0 } });
    expect(currentScoreKey(scrim)).toBe('j1');
    expect(currentMatchup(scrim)?.teams).toEqual(['team1', 'team2']);
  });

  it("knows when a team's scorers are up next", () => {
    expect(nextOffJam(1, 'team1')).toBe(2);
    expect(nextOffJam(2, 'team1')).toBe(5);
    expect(nextOffJam(0, 'team3')).toBe(1);
    expect(
      teamJamCycle(createScrim('jams'), 'team1').map((g) => (g.playing ? g.top!.key : 'off')),
    ).toEqual(['white', 'off', 'black', 'black', 'off', 'white']);
  });

  it('totals jams by matchup and ignores an unplayed last jam', () => {
    const scrim = createScrim('jams', 2);
    const jams: [number, number][] = [
      [4, 0], // A v B
      [2, 3], // B v C
      [0, 5], // C v A
      [1, 1], // A v B
      [0, 0], // B v C (a real 0-0)
      [3, 0], // C v A
      [0, 0], // A v B: moved on to but never played
    ];
    jams.forEach(([a, b], i) => {
      const m = jamMatchup(i + 1);
      scrim.scores[jamKey(i + 1)] = { [m.teams[0]]: a, [m.teams[1]]: b };
    });
    scrim.currentJam = 7;
    expect(scrimHasScores(scrim)).toBe(true);
    expect(playedJams(scrim)).toEqual([1, 2, 3, 4, 5, 6]);

    const r = computeScrimResults(scrim);
    expect(r.unit).toBe('jam');
    expect(r.bouts).toHaveLength(6);
    const ab = r.headToHead.find((h) => h.teams[0] === 'team1' && h.teams[1] === 'team2')!;
    expect(ab).toMatchObject({ points: [5, 1], bouts: [1, 4], leader: 'team1' });
    const byTeam = Object.fromEntries(r.standings.map((s) => [s.team, s]));
    // A: 4+5+1 = 10 for; B: 0+2+1+0 = 3; C: 3+0+0+3 = 6
    expect(byTeam['team1']).toMatchObject({ pointsFor: 10, won: 2, lost: 1, tied: 1 });
    expect(byTeam['team2']).toMatchObject({ pointsFor: 3, won: 0, lost: 2, tied: 2 });
    expect(byTeam['team3']).toMatchObject({ pointsFor: 6, won: 2, lost: 1, tied: 1 });
    expect(r.standings[0].team).toBe('team1');
  });
});

describe('top colours', () => {
  it('defaults to white and black, swapping through the running order', () => {
    const scrim = createScrim();
    const tops = scrimTops(scrim);
    expect(tops).toEqual({ count: 2, colours: ['white', 'black'] });
    expect(topFor(tops, jamMatchup(1), 'team1').name).toBe('White');
    expect(topFor(tops, jamMatchup(4), 'team1').name).toBe('Black');
  });

  it('lets two chosen colours stand in for white and black', () => {
    const tops = withColour(withColour(scrimTops(null), 0, 'red'), 1, 'blue');
    expect(tops.colours).toEqual(['red', 'blue']);
    expect(topFor(tops, jamMatchup(1), 'team1').name).toBe('Red');
    expect(topFor(tops, jamMatchup(1), 'team2').name).toBe('Blue');
  });

  it('swaps when a colour already in use is picked for another slot', () => {
    const tops = withColour({ count: 3, colours: ['white', 'black', 'red'] }, 2, 'white');
    expect(tops.colours).toEqual(['red', 'black', 'white']);
  });

  it('gives each team its own fixed top with three colours', () => {
    const tops = withCount(scrimTops(null), 3);
    expect(tops).toEqual({ count: 3, colours: ['white', 'black', 'red'] });
    for (const n of [1, 3, 4, 6, 7]) expect(topFor(tops, jamMatchup(n), 'team1').key).toBe('white');
    expect(topFor(tops, jamMatchup(2), 'team3').key).toBe('red');
    expect(withCount(tops, 2).colours).toEqual(['white', 'black']);
    const scrim = createScrim('jams');
    scrim.tops = tops;
    // Nobody swaps, so the rotation repeats after three turns
    expect(jamCycleTurns(scrim)).toBe(3);
    expect(teamJamCycle(scrim, 'team3').map((g) => (g.playing ? g.top!.key : 'off'))).toEqual([
      'off',
      'red',
      'red',
    ]);
    expect(jamCycleTurns(createScrim('jams'))).toBe(6);
  });

  it('repairs bad or missing settings', () => {
    const scrim = createScrim();
    scrim.tops = { count: 3, colours: ['white', 'white', 'mauve'] };
    expect(scrimTops(scrim)).toEqual({ count: 3, colours: ['white', 'black', 'red'] });
    scrim.tops = { count: 7 as 3, colours: [] };
    expect(scrimTops(scrim)).toEqual({ count: 2, colours: ['white', 'black'] });
  });

  it('keeps the tops when the running order changes', () => {
    const before = createScrim();
    before.tops = { count: 3, colours: ['red', 'blue', 'green'] };
    expect(createScrim('jams', 3, before).tops).toEqual(before.tops);
  });
});

describe('jams in a row', () => {
  const letter = { team1: 'A', team2: 'B', team3: 'C' } as const;
  const pair = (n: number, k: number) =>
    jamMatchup(n, k)
      .teams.map((t) => letter[t])
      .join('');

  it('keeps each pair on for that many jams before the next pair is up', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((n) => pair(n, 2))).toEqual([
      'AB',
      'AB',
      'BC',
      'BC',
      'CA',
      'CA',
      'AB',
      'AB',
    ]);
    expect([1, 3, 4, 6, 7].map((n) => pair(n, 3))).toEqual(['AB', 'AB', 'BC', 'BC', 'CA']);
    expect(jamSeed(3, 2)).toEqual({ team2: 0, team3: 0 });
  });

  it('puts the same scorers on for the whole run', () => {
    expect(nextOffJam(0, 'team3', 2)).toBe(1);
    expect(nextOffJam(1, 'team3', 2)).toBe(2);
    expect(nextOffJam(2, 'team3', 2)).toBe(7);
    expect(nextOffJam(0, 'team1', 2)).toBe(3);
    expect(nextOffJam(0, 'team2', 3)).toBe(7);
  });

  it('labels each turn with its jams', () => {
    expect(turnLabel(1, 1)).toBe('J1');
    expect(turnLabel(2, 2)).toBe('J3–4');
    expect(turnLabel(6, 10)).toBe('J51–60');
    const scrim = createScrim('jams');
    scrim.jamsPerTurn = 2;
    expect(teamJamCycle(scrim, 'team1').map((g) => g.label)).toEqual([
      'J1–2',
      'J3–4',
      'J5–6',
      'J7–8',
      'J9–10',
      'J11–12',
    ]);
    expect(currentMatchup({ ...scrim, currentJam: 2 })?.teams).toEqual(['team1', 'team2']);
    expect(currentMatchup({ ...scrim, currentJam: 3 })?.teams).toEqual(['team2', 'team3']);
  });

  it('totals jams with the right teams', () => {
    const scrim = createScrim('jams');
    scrim.jamsPerTurn = 2;
    // jams 1-2 A v B, 3-4 B v C
    scrim.scores = {
      j1: { team1: 2, team2: 0 },
      j2: { team1: 1, team2: 3 },
      j3: { team2: 4, team3: 0 },
      j4: { team2: 0, team3: 1 },
    };
    scrim.currentJam = 4;
    const r = computeScrimResults(scrim);
    expect(r.bouts.map((b) => b.teams)).toEqual([
      ['team1', 'team2'],
      ['team1', 'team2'],
      ['team2', 'team3'],
      ['team2', 'team3'],
    ]);
    const byTeam = Object.fromEntries(r.standings.map((s) => [s.team, s]));
    expect(byTeam['team2']).toMatchObject({ pointsFor: 7, pointsAgainst: 4 });
  });

  it('ignores a missing or silly setting', () => {
    const scrim = createScrim('jams');
    expect(jamsPerTurn(scrim)).toBe(1);
    scrim.jamsPerTurn = 0;
    expect(jamsPerTurn(scrim)).toBe(1);
    scrim.jamsPerTurn = 4;
    expect(jamsPerTurn(scrim)).toBe(4);
    expect(createScrim('jams', 3, scrim).jamsPerTurn).toBe(4);
  });
});

describe('scrim (two teams) periods', () => {
  it('starts with 2 periods of 30 minutes from 11:40, on period 1 jam 1', () => {
    const g = gameClock();
    expect(g.periods).toEqual([
      { start: '11:40', minutes: 30 },
      { start: '12:20', minutes: 30 },
    ]);
    expect(g.currentPeriod).toBe(1);
    expect(g.currentJam).toBe(1);
  });

  it('keeps times the host set and follows on from them for new periods', () => {
    const g = gameClock(2);
    g.periods[1] = { start: '13:00', minutes: 20 };
    const more = gameClock(3, g);
    expect(more.periods[1]).toEqual({ start: '13:00', minutes: 20 });
    expect(more.periods[2]).toEqual({ start: '13:30', minutes: 30 });
  });

  it('stays within 1 to 12 periods and keeps the current period in range', () => {
    expect(gameClock(0).periods.length).toBe(1);
    expect(gameClock(40).periods.length).toBe(12);
    const g = { ...gameClock(3), currentPeriod: 3, currentJam: 5 };
    const fewer = gameClock(2, g);
    expect(fewer.currentPeriod).toBe(2);
    expect(fewer.currentJam).toBe(1);
    expect(gameClock(4, g).currentJam).toBe(5);
  });
});

describe('periodJamMove', () => {
  it('starts a new period on jam 1 and remembers where the last one was left', () => {
    const r = periodJamMove(1, 14, 2, undefined);
    expect(r).toEqual({ jam: 1, resumed: false, ends: { p1: 14 } });
  });

  it('going back returns to the jam the period ended on', () => {
    const fwd = periodJamMove(1, 14, 2, undefined);
    const back = periodJamMove(2, 3, 1, fwd.ends);
    expect(back).toEqual({ jam: 14, resumed: true, ends: { p1: 14, p2: 3 } });
    // ...and forward again picks period 2 back up too
    expect(periodJamMove(1, 15, 2, back.ends).jam).toBe(3);
  });

  it('forgets a period no jam was played in', () => {
    const r = periodJamMove(2, 1, 1, { p1: 9, p2: 4 }, false);
    expect(r.ends).toEqual({ p1: 9 });
    expect(periodJamMove(1, 9, 2, r.ends).jam).toBe(1);
  });
});

describe('periodWindow', () => {
  const at = (h: number, m: number) => new Date(2026, 11, 20, h, m).getTime();

  it('is the scheduled first whistle and end, today', () => {
    expect(periodWindow({ start: '11:40', minutes: 30 }, at(11, 50))).toEqual({
      start: at(11, 40),
      end: at(12, 10),
    });
  });

  it('takes a start late in the evening as yesterday after midnight', () => {
    const w = periodWindow({ start: '23:50', minutes: 30 }, at(0, 5))!;
    expect(w.end).toBe(at(0, 20));
  });

  it('is null without a time or length', () => {
    expect(periodWindow({ minutes: 30 }, at(12, 0))).toBeNull();
    expect(periodWindow({ start: '11:40' }, at(12, 0))).toBeNull();
    expect(periodWindow(undefined, at(12, 0))).toBeNull();
  });
});
