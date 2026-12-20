import {
  Matchup,
  Player,
  Scrim,
  ScrimFormat,
  ScrimPeriod,
  ScrimTops,
  Session,
  TeamKey,
  GameClock,
  GamePeriod,
} from '../models/session.model';

export const SCRIM_TEAMS: TeamKey[] = ['team1', 'team2', 'team3'];

export const SCRIM_LETTERS: Record<TeamKey, string> = {
  team1: 'A',
  team2: 'B',
  team3: 'C',
};

/**
 * The three-team rotation. Over six periods (or jams) every team plays four, meets each
 * other team twice (once in white, once in black) and sits out two, keeping score.
 * Longer scrims repeat it; the jams format walks through it one jam at a time.
 */
export const SCRIM_SCHEDULE: Matchup[] = [
  { teams: ['team1', 'team2'], white: 'team1' }, // A (White) vs B (Black)
  { teams: ['team2', 'team3'], white: 'team3' }, // B (Black) vs C (White)
  { teams: ['team3', 'team1'], white: 'team3' }, // C (White) vs A (Black)
  { teams: ['team1', 'team2'], white: 'team2' }, // A (Black) vs B (White)
  { teams: ['team2', 'team3'], white: 'team2' }, // B (White) vs C (Black)
  { teams: ['team3', 'team1'], white: 'team1' }, // C (Black) vs A (White)
];

/**
 * Default timings, by position in the running order: first whistle 11:40, three
 * 20-minute periods then three 15-minute periods, each followed by a 5-minute
 * break for prep and warm-ups. The host can change them per scrim in the lobby.
 */
export const SCRIM_TIMINGS: { start: string; minutes: number }[] = [
  { start: '11:40', minutes: 20 },
  { start: '12:05', minutes: 20 },
  { start: '12:30', minutes: 20 },
  { start: '12:55', minutes: 15 },
  { start: '13:15', minutes: 15 },
  { start: '13:35', minutes: 15 },
];

export interface TopColour {
  key: string;
  name: string;
  /** Fill colour of the top. */
  hex: string;
  /** Text colour that reads on it. */
  ink: string;
}

/** Top colours the host can pick from. */
export const TOP_COLOURS: TopColour[] = [
  { key: 'white', name: 'White', hex: '#fafafa', ink: '#212121' },
  { key: 'black', name: 'Black', hex: '#212121', ink: '#ffffff' },
  { key: 'red', name: 'Red', hex: '#d32f2f', ink: '#ffffff' },
  { key: 'blue', name: 'Blue', hex: '#1e63c8', ink: '#ffffff' },
  { key: 'navy', name: 'Navy', hex: '#1a237e', ink: '#ffffff' },
  { key: 'green', name: 'Green', hex: '#2e7d32', ink: '#ffffff' },
  { key: 'teal', name: 'Teal', hex: '#00897b', ink: '#ffffff' },
  { key: 'yellow', name: 'Yellow', hex: '#fdd835', ink: '#212121' },
  { key: 'orange', name: 'Orange', hex: '#ef6c00', ink: '#ffffff' },
  { key: 'pink', name: 'Pink', hex: '#ec407a', ink: '#ffffff' },
  { key: 'purple', name: 'Purple', hex: '#6a1b9a', ink: '#ffffff' },
  { key: 'grey', name: 'Grey', hex: '#9e9e9e', ink: '#212121' },
];

export const DEFAULT_TOPS: ScrimTops = { count: 2, colours: ['white', 'black'] };

export function topColour(key: string): TopColour {
  return TOP_COLOURS.find((c) => c.key === key) ?? TOP_COLOURS[0];
}

/** The scrim's tops, made safe: 2 or 3 distinct known colours (white and black if unset). */
export function scrimTops(scrim: Scrim | null | undefined): ScrimTops {
  const t = scrim?.tops;
  if (!t || (t.count !== 2 && t.count !== 3)) return DEFAULT_TOPS;
  const known = (t.colours ?? []).filter(
    (k, i, all) => TOP_COLOURS.some((c) => c.key === k) && all.indexOf(k) === i,
  );
  return known.length >= t.count
    ? { count: t.count, colours: known.slice(0, t.count) }
    : withCount(DEFAULT_TOPS, t.count);
}

/** Changes the number of top colours, keeping the ones already picked. */
export function withCount(tops: ScrimTops, count: 2 | 3): ScrimTops {
  const colours = tops.colours.slice(0, count);
  for (const pref of ['white', 'black', 'red', ...TOP_COLOURS.map((c) => c.key)]) {
    if (colours.length >= count) break;
    if (!colours.includes(pref)) colours.push(pref);
  }
  return { count, colours };
}

/** Picks a colour for one slot; if another slot already has it, the two swap. */
export function withColour(tops: ScrimTops, slot: number, key: string): ScrimTops {
  const colours = [...tops.colours];
  const other = colours.indexOf(key);
  if (other !== -1 && other !== slot) colours[other] = colours[slot];
  colours[slot] = key;
  return { count: tops.count, colours };
}

/** The top a team wears in a matchup. */
export function topFor(tops: ScrimTops, m: Matchup, team: TeamKey): TopColour {
  if (tops.count === 3) return topColour(tops.colours[SCRIM_TEAMS.indexOf(team)]);
  return topColour(tops.colours[m.white === team ? 0 : 1]);
}

/** Display name for a scrim team: its given name, else "Team A/B/C". */
export function scrimTeamName(session: Session, team: TeamKey): string {
  return session.teams[team]?.name || `Team ${SCRIM_LETTERS[team]}`;
}

export function periodKey(n: number): string {
  return `p${n}`;
}

/**
 * Moving from period `from` (on jam `jam`) to period `to`: remembers the jam `from` was left on
 * and returns to the jam `to` was left on, or jam 1 if it hasn't been played. Pass
 * `record: false` when `from` never got a jam under way, so coming back starts it fresh.
 */
export function periodJamMove(
  from: number,
  jam: number,
  to: number,
  ends: Record<string, number> | undefined,
  record = true,
): { jam: number; resumed: boolean; ends: Record<string, number> } {
  const next = { ...(ends ?? {}) };
  if (record) next[periodKey(from)] = jam;
  else delete next[periodKey(from)];
  const back = next[periodKey(to)];
  return { jam: back ?? 1, resumed: back != null, ends: next };
}

export const MIN_SCRIM_PERIODS = 1;
export const MAX_SCRIM_PERIODS = 12;
export const DEFAULT_SCRIM_PERIODS: Record<ScrimFormat, number> = { periods: 6, jams: 2 };

export function scrimFormat(scrim: Scrim): ScrimFormat {
  return scrim.format ?? 'periods';
}

export function jamKey(n: number): string {
  return `j${n}`;
}

export const MAX_JAMS_PER_TURN = 10;

/** Jams format: how many jams in a row each pair plays (1 if unset). */
export function jamsPerTurn(scrim: Scrim | null | undefined): number {
  const k = Math.round(scrim?.jamsPerTurn ?? 1);
  return k >= 1 && k <= MAX_JAMS_PER_TURN ? k : 1;
}

/**
 * Jams format: who plays jam n (1-based) when each pair plays `perTurn` jams in a row.
 * The rotation runs on across periods.
 */
export function jamMatchup(n: number, perTurn = 1): Matchup {
  const turn = Math.floor((n - 1) / perTurn);
  return SCRIM_SCHEDULE[((turn % 6) + 6) % 6];
}

/** Zero scores for the two teams playing in jam n. */
export function jamSeed(n: number, perTurn = 1): Partial<Record<TeamKey, number>> {
  const m = jamMatchup(n, perTurn);
  return { [m.teams[0]]: 0, [m.teams[1]]: 0 };
}

/**
 * Jams format: turns before the rotation repeats. Six while teams swap between two tops (each
 * pair meets once in each), three when every team keeps its own top.
 */
export function jamCycleTurns(scrim: Scrim | null | undefined): number {
  return scrimTops(scrim).count === 3 ? 3 : 6;
}

/** "J3" for one jam a turn, or the turn's jams, e.g. "J3–4". */
export function turnLabel(turn: number, perTurn: number): string {
  const first = (turn - 1) * perTurn + 1;
  return perTurn === 1 ? `J${first}` : `J${first}–${first + perTurn - 1}`;
}

/** The matchup of a period in the periods format. */
export function periodMatchup(period: ScrimPeriod): Matchup {
  return { teams: period.teams ?? ['team1', 'team2'], white: period.white ?? 'team1' };
}

/** Who is playing right now: the current period's matchup, or the current jam's. */
export function currentMatchup(scrim: Scrim): Matchup | null {
  if (scrimFormat(scrim) === 'jams') return jamMatchup(scrim.currentJam ?? 1, jamsPerTurn(scrim));
  const period = scrim.periods[scrim.currentPeriod - 1];
  return period ? periodMatchup(period) : null;
}

/** The scores entry being played right now: `pN` for a period, `jN` for a jam. */
export function currentScoreKey(scrim: Scrim): string {
  return scrimFormat(scrim) === 'jams'
    ? jamKey(scrim.currentJam ?? 1)
    : periodKey(scrim.currentPeriod);
}

export function scoreAt(scrim: Scrim, key: string, team: TeamKey): number {
  return scrim.scores[key]?.[team] ?? 0;
}

/** Jams format: the first jam after `jam` in which `team` sits out and keeps score. */
export function nextOffJam(jam: number, team: TeamKey, perTurn = 1): number {
  for (let n = jam + 1; n <= jam + 3 * perTurn; n++) {
    if (offTeam(jamMatchup(n, perTurn)) === team) return n;
  }
  return jam + 3 * perTurn;
}

/**
 * Default timings for a running order of `count` periods. The periods format starts from the
 * agreed day (three 20-minute then three 15-minute periods from 11:40, 5-minute breaks) and
 * carries on with 15-minute periods; the jams format uses 30-minute periods with 10-minute breaks.
 */
export function defaultTimings(
  format: ScrimFormat,
  count: number,
): { start: string; minutes: number }[] {
  const out: { start: string; minutes: number }[] = [];
  for (let i = 0; i < count; i++) {
    if (format === 'periods' && i < SCRIM_TIMINGS.length) {
      out.push({ ...SCRIM_TIMINGS[i] });
      continue;
    }
    const prev = out[i - 1];
    const minutes = format === 'jams' ? 30 : 15;
    const gap = format === 'jams' ? 10 : 5;
    out.push({ start: prev ? addMinutes(prev.start, prev.minutes + gap) : '11:40', minutes });
  }
  return out;
}

/** Scrim (two teams): 2 periods by default, 30 minutes each with a 10-minute break, from 11:40. */
export const DEFAULT_GAME_PERIODS = 2;

/** A scrim clock with `count` periods. Times already set for periods that remain are kept. */
export function gameClock(count: number = DEFAULT_GAME_PERIODS, previous?: GameClock): GameClock {
  const n = Math.max(MIN_SCRIM_PERIODS, Math.min(MAX_SCRIM_PERIODS, Math.round(count)));
  const defaults = defaultTimings('jams', n);
  const periods: GamePeriod[] = defaults.map((d, i) => {
    const kept = previous?.periods[i];
    return kept?.start ? { start: kept.start, minutes: kept.minutes ?? d.minutes } : d;
  });
  // New periods follow on from the last kept one.
  for (let i = 1; i < n; i++) {
    if (previous?.periods[i]?.start) continue;
    const prev = periods[i - 1];
    if (prev.start && prev.minutes)
      periods[i] = { start: addMinutes(prev.start, prev.minutes + 10), minutes: 30 };
  }
  const currentPeriod = Math.min(previous?.currentPeriod ?? 1, n);
  return {
    periods,
    currentPeriod,
    currentJam: currentPeriod === previous?.currentPeriod ? (previous?.currentJam ?? 1) : 1,
    ...(previous?.periodEndJams ? { periodEndJams: previous.periodEndJams } : {}),
  };
}

/**
 * A fresh scrim. Passing the current scrim keeps its keepers and, when the format is
 * unchanged, the times the host already set for periods that still exist.
 */
export function createScrim(
  format: ScrimFormat = 'periods',
  count: number = DEFAULT_SCRIM_PERIODS[format],
  previous?: Scrim,
): Scrim {
  const n = Math.min(MAX_SCRIM_PERIODS, Math.max(MIN_SCRIM_PERIODS, Math.round(count)));
  const keep = previous && scrimFormat(previous) === format ? previous.periods : [];
  const timings = defaultTimings(format, n).map((t, i) =>
    keep[i]?.start ? { start: keep[i].start!, minutes: keep[i].minutes ?? t.minutes } : t,
  );
  const scores: Scrim['scores'] = {};
  let periods: ScrimPeriod[];
  if (format === 'jams') {
    periods = timings.map((t) => ({ ...t }));
    scores[jamKey(1)] = jamSeed(1);
  } else {
    periods = timings.map((t, i) => {
      const m = SCRIM_SCHEDULE[i % SCRIM_SCHEDULE.length];
      scores[periodKey(i + 1)] = { [m.teams[0]]: 0, [m.teams[1]]: 0 };
      return { teams: [...m.teams], white: m.white, ...t };
    });
  }
  return {
    format,
    currentPeriod: 1,
    ...(format === 'jams' ? { currentJam: 1 } : {}),
    phase: 'live',
    periods,
    scores,
    keepers: previous?.keepers ?? { team1: [], team2: [], team3: [] },
    ...(previous?.jamsPerTurn ? { jamsPerTurn: previous.jamsPerTurn } : {}),
    ...(previous?.tops ? { tops: previous.tops } : {}),
  };
}

/** True once any point has been scored: the format and length are then locked. */
export function scrimHasScores(scrim: Scrim): boolean {
  return Object.values(scrim.scores).some((s) => Object.values(s).some((v) => (v ?? 0) > 0));
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTime(value: string): boolean {
  return TIME_RE.test(value);
}

/**
 * A period's scheduled first whistle and end as epoch ms, on the day `now` falls in (local
 * time), or null without a start time and length. A start more than 12 hours ahead is taken as
 * yesterday's, so a period that runs past midnight still ends on time.
 */
export function periodWindow(
  period: { start?: string; minutes?: number } | null | undefined,
  now: number,
): { start: number; end: number } | null {
  const m = period?.start ? TIME_RE.exec(period.start) : null;
  if (!m || !period?.minutes) return null;
  const d = new Date(now);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  let start = d.getTime();
  if (start - now > 12 * 3_600_000) start -= 24 * 3_600_000;
  return { start, end: start + period.minutes * 60_000 };
}

/** Adds minutes to a "HH:MM" time, wrapping past midnight. */
export function addMinutes(time: string, minutes: number): string {
  const m = TIME_RE.exec(time);
  if (!m) return '';
  const total = (((Number(m[1]) * 60 + Number(m[2]) + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** "11:40–12:00", or just the start if there is no length, or '' if the period has no time. */
export function periodTimeLabel(period: ScrimPeriod): string {
  if (!period.start || !isValidTime(period.start)) return '';
  if (!period.minutes) return period.start;
  return `${period.start}–${addMinutes(period.start, period.minutes)}`;
}

/**
 * Parses pasted roster lines into players. Each non-empty line is one player;
 * a leading token containing a digit is taken as the skater number:
 * "12 Jane Smith", "#007 Roller Ruth", "Sam Jones" (no number).
 */
export function parsePlayers(text: string): Player[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\s+/g, ' '))
    .filter((line) => line.length > 0)
    .map((line) => {
      const m = /^#?(\S*\d\S*)\s+(.+)$/.exec(line);
      const player = m ? { number: m[1], name: m[2] } : { number: '', name: line };
      return { number: player.number.slice(0, 6), name: player.name.slice(0, 60) };
    });
}

export interface TeamPeriodView {
  n: number;
  period: ScrimPeriod;
  playing: boolean;
  opponent: TeamKey | null;
  top: TopColour | null;
}

/** A team's view of the running order (periods format): every period, playing or scoring. */
export function teamRunningOrder(scrim: Scrim, team: TeamKey): TeamPeriodView[] {
  return scrim.periods.map((period, i) => {
    const m = periodMatchup(period);
    const playing = m.teams.includes(team);
    return {
      n: i + 1,
      period,
      playing,
      opponent: playing ? m.teams.find((t) => t !== team)! : null,
      top: playing ? topFor(scrimTops(scrim), m, team) : null,
    };
  });
}

/** Jams format: a team's part in one turn of the six-jam rotation (jams 1–6). */
export function teamJamCycle(
  scrim: Scrim,
  team: TeamKey,
): (Omit<TeamPeriodView, 'period'> & { label: string })[] {
  const tops = scrimTops(scrim);
  const k = jamsPerTurn(scrim);
  return SCRIM_SCHEDULE.slice(0, jamCycleTurns(scrim)).map((m, i) => {
    const playing = m.teams.includes(team);
    return {
      n: i + 1,
      label: turnLabel(i + 1, k),
      playing,
      opponent: playing ? m.teams.find((t) => t !== team)! : null,
      top: playing ? topFor(tops, m, team) : null,
    };
  });
}

export function offTeam(m: Matchup): TeamKey {
  return SCRIM_TEAMS.find((t) => !m.teams.includes(t))!;
}

/** The team a participant keeps score for, or null if they are not a scrim keeper. */
export function keeperTeamOf(scrim: Scrim, uid: string): TeamKey | null {
  return SCRIM_TEAMS.find((t) => scrim.keepers[t]?.includes(uid)) ?? null;
}

/** Periods format: period numbers (1-based) in which the team is off and therefore scoring. */
export function scoringPeriodsFor(scrim: Scrim, team: TeamKey): number[] {
  if (scrimFormat(scrim) === 'jams') return [];
  return scrim.periods
    .map((p, i) => ({ off: offTeam(periodMatchup(p)), n: i + 1 }))
    .filter((x) => x.off === team)
    .map((x) => x.n);
}

export function periodScore(scrim: Scrim, n: number, team: TeamKey): number {
  return scrim.scores[periodKey(n)]?.[team] ?? 0;
}

/** One scored matchup: a period (periods format) or a jam (jams format). */
export interface BoutResult {
  n: number;
  teams: [TeamKey, TeamKey];
  white: TeamKey;
  off: TeamKey;
  scores: [number, number];
  winner: TeamKey | null;
}

export interface Standing {
  team: TeamKey;
  rank: number;
  pointsFor: number;
  pointsAgainst: number;
  diff: number;
  won: number;
  lost: number;
  tied: number;
}

export interface HeadToHead {
  teams: [TeamKey, TeamKey];
  points: [number, number];
  /** Period or jam numbers in which the two teams met. */
  bouts: number[];
  leader: TeamKey | null;
}

export interface ScrimResults {
  /** What each bout is: W-L-T and the per-bout list count periods or jams. */
  unit: 'period' | 'jam';
  bouts: BoutResult[];
  headToHead: HeadToHead[];
  /** Podium order: total points, then points difference, then head-to-head. */
  standings: Standing[];
}

/** Jams format: the jams that count, in order. Trailing 0–0 jams were never played. */
export function playedJams(scrim: Scrim): number[] {
  const last = scrim.currentJam ?? 1;
  const jams: number[] = [];
  for (let n = 1; n <= last; n++) if (scrim.scores[jamKey(n)]) jams.push(n);
  while (jams.length) {
    const s = scrim.scores[jamKey(jams[jams.length - 1])];
    if (Object.values(s).some((v) => (v ?? 0) > 0)) break;
    jams.pop();
  }
  return jams;
}

export function computeScrimResults(scrim: Scrim): ScrimResults {
  const jams = scrimFormat(scrim) === 'jams';
  const bout = (n: number, key: string, m: Matchup): BoutResult => {
    const scores: [number, number] = [
      scoreAt(scrim, key, m.teams[0]),
      scoreAt(scrim, key, m.teams[1]),
    ];
    const winner = scores[0] > scores[1] ? m.teams[0] : scores[1] > scores[0] ? m.teams[1] : null;
    return { n, teams: [m.teams[0], m.teams[1]], white: m.white, off: offTeam(m), scores, winner };
  };
  const periods: BoutResult[] = jams
    ? playedJams(scrim).map((n) => bout(n, jamKey(n), jamMatchup(n, jamsPerTurn(scrim))))
    : scrim.periods.map((p, i) => bout(i + 1, periodKey(i + 1), periodMatchup(p)));

  const pairs: [TeamKey, TeamKey][] = [
    ['team1', 'team2'],
    ['team2', 'team3'],
    ['team1', 'team3'],
  ];
  const headToHead: HeadToHead[] = pairs.map(([a, b]) => {
    const h: HeadToHead = { teams: [a, b], points: [0, 0], bouts: [], leader: null };
    for (const pr of periods) {
      if (pr.teams.includes(a) && pr.teams.includes(b)) {
        h.points[0] += pr.scores[pr.teams.indexOf(a)];
        h.points[1] += pr.scores[pr.teams.indexOf(b)];
        h.bouts.push(pr.n);
      }
    }
    h.leader = h.points[0] > h.points[1] ? a : h.points[1] > h.points[0] ? b : null;
    return h;
  });

  const totals = SCRIM_TEAMS.map((team) => {
    const s = { team, rank: 0, pointsFor: 0, pointsAgainst: 0, diff: 0, won: 0, lost: 0, tied: 0 };
    for (const pr of periods) {
      const idx = pr.teams.indexOf(team);
      if (idx === -1) continue;
      s.pointsFor += pr.scores[idx];
      s.pointsAgainst += pr.scores[1 - idx];
      if (pr.winner === team) s.won++;
      else if (pr.winner === null) s.tied++;
      else s.lost++;
    }
    s.diff = s.pointsFor - s.pointsAgainst;
    return s;
  });

  const h2hMargin = (a: TeamKey, b: TeamKey): number => {
    const h = headToHead.find((x) => x.teams.includes(a) && x.teams.includes(b))!;
    return h.points[h.teams.indexOf(a)] - h.points[h.teams.indexOf(b)];
  };
  const primary = (a: Standing, b: Standing) => b.pointsFor - a.pointsFor || b.diff - a.diff;

  const sorted = [...totals].sort(primary);
  // Head-to-head only separates a two-way tie; a three-way tie can be circular, so it stays shared.
  const groups: Standing[][] = [];
  for (const s of sorted) {
    const last = groups[groups.length - 1];
    if (last && primary(last[0], s) === 0) last.push(s);
    else groups.push([s]);
  }
  const standings: Standing[] = [];
  for (const g of groups) {
    if (g.length === 2) g.sort((a, b) => h2hMargin(b.team, a.team));
    g.forEach((s, i) => {
      const prev = g[i - 1];
      const sharesRank = prev && (g.length > 2 || h2hMargin(prev.team, s.team) === 0);
      s.rank = sharesRank ? prev.rank : standings.length + 1;
      standings.push(s);
    });
  }

  return { unit: jams ? 'jam' : 'period', bouts: periods, headToHead, standings };
}

export function ordinal(n: number): string {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}
