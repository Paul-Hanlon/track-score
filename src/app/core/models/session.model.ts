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
