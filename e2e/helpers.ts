import { Page } from '@playwright/test';

const AUTH_EMULATOR = 'http://localhost:9099';
const FIRESTORE_EMULATOR = 'http://localhost:8080';
const PROJECT_ID = 'track-score-app';

/** Clear all data from Auth and Firestore emulators */
export async function clearEmulators(): Promise<void> {
  await fetch(`${AUTH_EMULATOR}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: 'DELETE' });
  await fetch(
    `${FIRESTORE_EMULATOR}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
}

/** Sign in anonymously via the login page */
export async function signInAnonymously(page: Page, displayName: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Display Name').fill(displayName);
  await page.getByRole('button', { name: 'Join as Guest' }).click();
  // Wait for navigation to /home
  await page.waitForURL('**/home');
}

/** "HH:MM" local time, `offsetMin` minutes from now. */
export function clockTime(offsetMin: number): string {
  const d = new Date(Date.now() + offsetMin * 60_000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** The session id in a /session/<id> URL. */
export function sessionIdOf(page: Page): string {
  return new URL(page.url()).pathname.split('/')[2];
}

/**
 * Sets a two-team scrim's period times straight in the emulator (bypassing rules), so tests
 * don't depend on the time of day. Periods without `start` have no schedule.
 */
export async function setGamePeriods(
  sessionId: string,
  periods: { start?: string; minutes?: number }[],
): Promise<void> {
  const values = periods.map((p) => ({
    mapValue: {
      fields: {
        ...(p.start ? { start: { stringValue: p.start } } : {}),
        ...(p.minutes ? { minutes: { integerValue: String(p.minutes) } } : {}),
      },
    },
  }));
  const res = await fetch(
    `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/sessions/${sessionId}?updateMask.fieldPaths=game.periods`,
    {
      method: 'PATCH',
      headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: { game: { mapValue: { fields: { periods: { arrayValue: { values } } } } } },
      }),
    },
  );
  if (!res.ok) throw new Error(`setGamePeriods: ${res.status} ${await res.text()}`);
}
