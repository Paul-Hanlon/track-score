import { Session, TeamKey } from '../models/session.model';
import { SCRIM_TEAMS, jamKey, periodKey, scoreAt, scrimFormat } from './scrim';

/** Which jam is on, and the points each team has in whatever that jam counts towards. */
export interface JamTally {
  /** Identifies the jam; a new id starts a new tally. */
  id: string;
  /** Exact per-jam points (Intrascrim jams format keeps a score entry per jam). */
  exact: boolean;
  points: Partial<Record<TeamKey, number>>;
}

export function jamTally(s: Session): JamTally | null {
  const scrim = s.scrim;
  if (scrim) {
    const n = scrim.currentPeriod;
    if (scrimFormat(scrim) === 'jams') {
      const key = jamKey(scrim.currentJam ?? 1);
      const points: Partial<Record<TeamKey, number>> = {};
      for (const t of SCRIM_TEAMS) points[t] = scoreAt(scrim, key, t);
      return { id: key, exact: true, points };
    }
    const key = periodKey(n);
    const points: Partial<Record<TeamKey, number>> = {};
    for (const t of SCRIM_TEAMS) points[t] = scoreAt(scrim, key, t);
    return { id: `${key}-j${scrim.periodJam ?? 1}`, exact: false, points };
  }
  if (!s.game) return null;
  const points: Partial<Record<TeamKey, number>> = {
    team1: s.teams.team1.score,
    team2: s.teams.team2.score,
  };
  if (s.teams.team3) points.team3 = s.teams.team3.score;
  return { id: `p${s.game.currentPeriod}-j${s.game.currentJam}`, exact: false, points };
}

/** Where each team's points stood when a jam was first seen. */
export interface JamBase {
  id: string;
  points: Partial<Record<TeamKey, number>>;
}

/** Points `team` has scored in the current jam. */
export function jamPoints(t: JamTally, base: JamBase | null, team: TeamKey): number {
  const now = t.points[team] ?? 0;
  if (t.exact) return now;
  return base?.id === t.id ? now - (base.points[team] ?? 0) : 0;
}
