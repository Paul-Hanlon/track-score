import { Player, Scrim, ScrimPeriod, Session, TeamKey } from '../models/session.model';

export const SCRIM_TEAMS: TeamKey[] = ['team1', 'team2', 'team3'];

export const SCRIM_LETTERS: Record<TeamKey, string> = {
  team1: 'A',
  team2: 'B',
  team3: 'C',
};

/**
 * Three-team scrim, six periods. Every team plays four periods, meets each
 * other team twice (once in white, once in black) and sits out two periods,
 * during which it keeps score.
 */
export const SCRIM_SCHEDULE: ScrimPeriod[] = [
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

/** Display name for a scrim team: its given name, else "Team A/B/C". */
export function scrimTeamName(session: Session, team: TeamKey): string {
  return session.teams[team]?.name || `Team ${SCRIM_LETTERS[team]}`;
}

export function periodKey(n: number): string {
  return `p${n}`;
}

export function createScrim(): Scrim {
  const scores: Scrim['scores'] = {};
  SCRIM_SCHEDULE.forEach((p, i) => {
    scores[periodKey(i + 1)] = { [p.teams[0]]: 0, [p.teams[1]]: 0 };
  });
  return {
    currentPeriod: 1,
    phase: 'live',
    periods: SCRIM_SCHEDULE.map((p, i) => ({
      teams: [...p.teams],
      white: p.white,
      ...SCRIM_TIMINGS[i],
    })),
    scores,
    keepers: { team1: [], team2: [], team3: [] },
  };
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTime(value: string): boolean {
  return TIME_RE.test(value);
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
  jersey: 'white' | 'black' | null;
}

/** A team's view of the running order: every period, in order, playing or scoring. */
export function teamRunningOrder(scrim: Scrim, team: TeamKey): TeamPeriodView[] {
  return scrim.periods.map((period, i) => {
    const playing = period.teams.includes(team);
    return {
      n: i + 1,
      period,
      playing,
      opponent: playing ? period.teams.find((t) => t !== team)! : null,
      jersey: playing ? jerseyOf(period, team) : null,
    };
  });
}

export function offTeam(period: ScrimPeriod): TeamKey {
  return SCRIM_TEAMS.find((t) => !period.teams.includes(t))!;
}

export function jerseyOf(period: ScrimPeriod, team: TeamKey): 'white' | 'black' {
  return period.white === team ? 'white' : 'black';
}

/** The team a participant keeps score for, or null if they are not a scrim keeper. */
export function keeperTeamOf(scrim: Scrim, uid: string): TeamKey | null {
  return SCRIM_TEAMS.find((t) => scrim.keepers[t]?.includes(uid)) ?? null;
}

/** Period numbers (1-based) in which the given team is off and therefore scoring. */
export function scoringPeriodsFor(scrim: Scrim, team: TeamKey): number[] {
  return scrim.periods
    .map((p, i) => ({ off: offTeam(p), n: i + 1 }))
    .filter((x) => x.off === team)
    .map((x) => x.n);
}

export function periodScore(scrim: Scrim, n: number, team: TeamKey): number {
  return scrim.scores[periodKey(n)]?.[team] ?? 0;
}

export interface PeriodResult {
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
  periods: number[];
  leader: TeamKey | null;
}

export interface ScrimResults {
  periods: PeriodResult[];
  headToHead: HeadToHead[];
  /** Podium order: total points, then points difference, then head-to-head. */
  standings: Standing[];
}

export function computeScrimResults(scrim: Scrim): ScrimResults {
  const periods: PeriodResult[] = scrim.periods.map((p, i) => {
    const n = i + 1;
    const scores: [number, number] = [
      periodScore(scrim, n, p.teams[0]),
      periodScore(scrim, n, p.teams[1]),
    ];
    const winner = scores[0] > scores[1] ? p.teams[0] : scores[1] > scores[0] ? p.teams[1] : null;
    return { n, teams: [p.teams[0], p.teams[1]], white: p.white, off: offTeam(p), scores, winner };
  });

  const pairs: [TeamKey, TeamKey][] = [
    ['team1', 'team2'],
    ['team2', 'team3'],
    ['team1', 'team3'],
  ];
  const headToHead: HeadToHead[] = pairs.map(([a, b]) => {
    const h: HeadToHead = { teams: [a, b], points: [0, 0], periods: [], leader: null };
    for (const pr of periods) {
      if (pr.teams.includes(a) && pr.teams.includes(b)) {
        h.points[0] += pr.scores[pr.teams.indexOf(a)];
        h.points[1] += pr.scores[pr.teams.indexOf(b)];
        h.periods.push(pr.n);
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

  return { periods, headToHead, standings };
}

export function ordinal(n: number): string {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}
