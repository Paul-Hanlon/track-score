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
}

/** One period of a scrim: two teams play, the third is off and keeps score. */
export interface ScrimPeriod {
  /** The two playing teams, in the order they are announced (left/top first). */
  teams: [TeamKey, TeamKey];
  /** Which of the two playing teams wears white; the other wears black. */
  white: TeamKey;
  /** Scheduled first whistle, 24h "HH:MM". Absent on scrims created before timings existed. */
  start?: string;
  /** Scheduled length in minutes. */
  minutes?: number;
}

export interface Scrim {
  /** 1-based index into `periods`. */
  currentPeriod: number;
  phase: ScrimPhase;
  periods: ScrimPeriod[];
  /** Scores isolated per period, keyed `p1`..`pN`; only the two playing teams have entries. */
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
