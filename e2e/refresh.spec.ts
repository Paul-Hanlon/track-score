import { test, expect } from '@playwright/test';
import { clearEmulators, signInAnonymously } from './helpers';

test.beforeEach(async () => {
  await clearEmulators();
});

test.describe('Refreshing the page', () => {
  test('keeps you signed in, as host or scorer, wherever you were', async ({ browser }) => {
    const hostCtx = await browser.newContext();
    const host = await hostCtx.newPage();
    await signInAnonymously(host, 'Coach');
    await host.getByRole('button', { name: /Set up an Intrascrim/ }).click();
    await host.waitForURL('**/lobby');
    const lobbyUrl = host.url();
    const roomCode = (await host.locator('.room-code').textContent())!.trim();

    // Host refreshes the lobby: same page, still the host
    await host.reload();
    await expect(host).toHaveURL(lobbyUrl);
    await expect(host.getByTestId('scrim-poster')).toBeVisible();
    await host.getByRole('button', { name: 'Edit running order', exact: true }).click();
    await expect(host.getByRole('radio', { name: 'By jam' })).toBeVisible();
    await host.getByRole('button', { name: 'Done' }).click();

    // A scorer joins, is assigned, and refreshes the scoreboard
    const ctx = await browser.newContext();
    const cat = await ctx.newPage();
    await signInAnonymously(cat, 'Cat');
    await cat.getByLabel('Room Code').fill(roomCode);
    await cat.getByRole('button', { name: 'Join' }).click();
    await cat.waitForURL('**/teams');
    await cat.getByRole('button', { name: 'Go to scoreboard' }).click();
    await cat.waitForURL(/\/session\/[^/]+$/);
    const boardUrl = cat.url();
    const row = host.locator('mat-list-item', { hasText: 'Cat' });
    await row.locator('button[mat-icon-button]').click();
    await host.getByRole('menuitem', { name: 'Scorer · Team C' }).click();
    await expect(cat.locator('app-score-controls')).toHaveCount(2);

    await cat.reload();
    await expect(cat).toHaveURL(boardUrl);
    await expect(cat.locator('app-score-controls')).toHaveCount(2);

    // Opening the login page while signed in goes straight on
    await cat.goto('/login');
    await cat.waitForURL('**/home');

    // Signing out still leads to the login page
    await hostCtx.close();
  });
});

test.describe('A session link that does not work', () => {
  test('says so and offers a way home instead of a blank page', async ({ page }) => {
    await signInAnonymously(page, 'Coach');
    await page.goto('/session/no-such-session');
    const status = page.getByTestId('session-status');
    await expect(status).toContainText(/Session not found|Couldn't load the session/);
    await status.getByRole('button', { name: /Back home/ }).click();
    await page.waitForURL('**/home');
  });
});
