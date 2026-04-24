import { Timestamp } from 'firebase/firestore';

export type TeamColor = 'blue' | 'black' | 'white';
export type Role = 'host' | 'scoreKeeper' | 'viewer';
export type SessionStatus = 'active' | 'closed';
export type TeamKey = 'team1' | 'team2' | 'team3';

export interface Team {
  name: string;
  color: TeamColor;
  score: number;
  scoreKeeperUid: string | null;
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
}

export interface SavedSession {
  sessionId: string;
  roomCode: string;
  role: Role;
  createdAt: number;
}
