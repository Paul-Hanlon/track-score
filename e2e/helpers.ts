import { Page } from '@playwright/test';

const AUTH_EMULATOR = 'http://localhost:9099';
const FIRESTORE_EMULATOR = 'http://localhost:8080';
const PROJECT_ID = 'track-score-app';

/** Clear all data from Auth and Firestore emulators */
export async function clearEmulators(): Promise<void> {
  await fetch(
    `${AUTH_EMULATOR}/emulator/v1/projects/${PROJECT_ID}/accounts`,
    { method: 'DELETE' }
  );
  await fetch(
    `${FIRESTORE_EMULATOR}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
    { method: 'DELETE' }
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
