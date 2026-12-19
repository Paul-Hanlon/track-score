import { Timestamp } from 'firebase/firestore';

export type TeamColor = 'blue' | 'black' | 'white';
export type Role = 'host' | 'scoreKeeper' | 'viewer';
export type SessionStatus = 'active' | 'closed';
export type TeamKey = 'team1' | 'team2' | 'team3';
export type SessionType = 'standard' | 'scrim';
export type ScrimPhase = 'live' | 'finished';

export interface Team {
  name: string;
  color: TeamColor;
  score: number;
  scoreKeeperUid: string | null;
  /** Team roster, in the order the host entered it. Used by scrims. */
  players?: Player[];
}

export interface Player {
  name: string;
  /** Skater number as written on the jersey, e.g. "12" or "007"; '' if none. */
  number: string;
}

export interface Participant {
  displayName: string;
  role: Role;
}

export interface Session {
  id?: string;
  roomCode: string;
  hostUid: string;
  status: SessionStatus;
  createdAt: Timestamp;
  teams: {
    team1: Team;
    team2: Team;
    team3?: Team;
  };
  participants: Record<string, Participant>;
  /** Absent on sessions created before room types existed (treated as standard). */
  type?: SessionType;
  scrim?: Scrim;
  /** Scrim (two teams) periods and jam counter. */
  game?: GameClock;
  /** Officials the host has appointed beyond scorers. */
  crew?: Crew;
  /** People offering to take a role, waiting for the host. Keyed by uid. */
  requests?: Record<string, RoleRequest>;
  /** The jam timer's clock, shared by every phone. Present once a jam timer is appointed. */
  clock?: JamClock;
  /** Players in the penalty box, keyed by a random id. */
  penalties?: Record<string, Penalty>;
  /** Penalties given to each skater this game, by team then skater key (see penaltyKey). */
  penaltyTally?: Partial<Record<TeamKey, Record<string, number>>>;
  /** Penalties a skater may get before fouling out; set by the host (absent = 7). */
  maxPenalties?: number;
}

export type CrewRole = 'scorer' | 'jamTimer' | 'penalties';

export interface RoleRequest {
  role: CrewRole;
  /** For scorers: the team they offer to score for ('all' = every team, Scrim only). */
  team?: TeamKey | 'all';
}

export interface Crew {
  jamTimer?: string | null;
  /** Penalty trackers' uids. */
  penalties?: string[];
}

export type ClockPhase = 'idle' | 'jam' | 'lineup' | 'paused';

/**
 * Times are epoch milliseconds from the device that wrote them, so every phone can work out
 * what the clock shows now.
 */
export interface JamClock {
  phase: ClockPhase;
  /** Counts jams started under this clock; penalties remember the jam they were counted to. */
  seq: number;
  jamMs: number;
  lineupMs: number;
  penaltyMs: number;
  /** When the current (or last) jam started. Its clock runs until jamStart + jamMs. */
  jamStart: number | null;
  /** Set when the jam timer ended the jam early: they can go back into it until it would end. */
  endedAt: number | null;
  /** When the lineup countdown started, and from how many ms. */
  lineupStart: number | null;
  lineupFrom: number;
  /** Lineup time left when paused. */
  pausedLeft: number | null;
  /** True once the jam number on show has been played, so the next start moves it on. */
  used: boolean;
}

export interface Penalty {
  team: TeamKey;
  player: string;
  /** Penalty time already served (ms) up to `since`. */
  servedMs: number;
  /** Counting from here (epoch ms); with a jam clock only jam time counts. */
  since: number;
  /** The clock's seq when `since` was set. */
  seq: number;
  /** Without a jam timer, the penalty tracker pauses penalty clocks between jams. */
  paused?: boolean;
  startedBy: string;
  /** Penalties stacked on this skater, served back to back (absent = 1). */
  count?: number;
  /**
   * Started from the penalty timer and waiting for its tracker (startedBy) to tap the skater.
   * Its time runs like any penalty; `team` and `player` mean nothing until it's assigned.
   */
  queued?: boolean;
}

/**
 * How a scrim's running order works.
 * - `periods`: each period is one matchup; the third team is off and keeps score.
 * - `jams`: periods are time blocks; the matchup rotates every jam (A v B, B v C, C v A, …)
 *   and the team sitting out that jam keeps score.
 */
export type ScrimFormat = 'periods' | 'jams';

/** Two teams playing each other, and which of them wears the first (white) top. */
export interface Matchup {
  /** The two playing teams, in the order they are announced (left/top first). */
  teams: [TeamKey, TeamKey];
  /** Which team wears the first top (white by default); the other wears the second. */
  white: TeamKey;
}

/**
 * One period of a scrim. In the `periods` format it is a matchup; in the `jams` format it is
 * only a time block, so `teams` and `white` are absent.
 */
export interface ScrimPeriod {
  teams?: [TeamKey, TeamKey];
  white?: TeamKey;
  /** Scheduled first whistle, 24h "HH:MM". Absent on scrims created before timings existed. */
  start?: string;
  /** Scheduled length in minutes. */
  minutes?: number;
}

/**
 * Scrim tops. With 2 colours, teams swap between them through the running order
 * (`colours[0]` is worn by the matchup's `white` team). With 3, each team keeps its own top:
 * `colours[i]` for team A, B, C. Colours are keys of TOP_COLOURS in scrim.ts.
 */
export interface ScrimTops {
  count: 2 | 3;
  colours: string[];
}

/** A scrim period's scheduled first whistle (HH:MM) and length in minutes. */
export interface GamePeriod {
  start?: string;
  minutes?: number;
}

/**
 * Scrim (two teams) clock: its periods, which one is on, and the jam within it. The score itself
 * stays one running total on the teams. Absent on scrims created before periods existed.
 */
export interface GameClock {
  periods: GamePeriod[];
  /** 1-based index into `periods`. */
  currentPeriod: number;
  /** Jam within the current period, from 1. */
  currentJam: number;
  /** The jam each period was left on, keyed `p1`..`pN`, so going back returns to it. */
  periodEndJams?: Record<string, number>;
}

export interface Scrim {
  /** Absent on scrims created before top colours existed (white and black, swapping). */
  tops?: ScrimTops;
  /** Absent on scrims created before formats existed (treated as `periods`). */
  format?: ScrimFormat;
  /** 1-based index into `periods`. */
  currentPeriod: number;
  /** Jams format: the jam being played, 1-based and counted across the whole scrim. */
  currentJam?: number;
  /** Periods format: the jam being played within the current period, from 1 (a count only). */
  periodJam?: number;
  /** Periods format: the jam each period was left on, keyed `p1`..`pN`, to return to it. */
  periodEndJams?: Record<string, number>;
  /** Jams format: how many jams in a row the same two teams play before the next pair is up. */
  jamsPerTurn?: number;
  phase: ScrimPhase;
  periods: ScrimPeriod[];
  /**
   * Isolated scores, keyed `p1`..`pN` (periods format) or `j1`..`jN` (jams format, one entry
   * per jam reached). Only the two playing teams have entries.
   */
  scores: Record<string, Partial<Record<TeamKey, number>>>;
  /** Participants who keep score whenever their team is the one that is off. */
  keepers: Record<TeamKey, string[]>;
}

export interface SavedSession {
  sessionId: string;
  roomCode: string;
  role: Role;
  createdAt: number;
}
