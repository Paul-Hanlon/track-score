import { test, expect, Page, BrowserContext } from '@playwright/test';
import { clearEmulators, signInAnonymously } from './helpers';

test.beforeEach(async () => {
  await clearEmulators();
});

test.describe('Session Flow', () => {
  test('full session lifecycle: create, join, promote, score, close', async ({ browser }) => {
    // --- Host: create session ---
    const hostContext = await browser.newContext();
    const hostPage = await hostContext.newPage();

    await signInAnonymously(hostPage, 'Host User');

    // Create a session
    await hostPage.getByRole('button', { name: /Start a scrim/ }).click();
    await hostPage.waitForURL('**/lobby');

    // Grab the room code
    const roomCodeEl = hostPage.locator('.room-code');
    await expect(roomCodeEl).toBeVisible();
    const roomCode = (await roomCodeEl.textContent())!.trim();
    expect(roomCode).toHaveLength(6);

    // --- Viewer: join session ---
    const viewerContext = await browser.newContext();
    const viewerPage = await viewerContext.newPage();

    await signInAnonymously(viewerPage, 'Viewer User');

    // Join with room code
    await viewerPage.getByLabel('Room Code').fill(roomCode);
    await viewerPage.getByRole('button', { name: 'Join' }).click();
    // Joiners see the team rosters first, then go on to the scoreboard
    await viewerPage.waitForURL('**/teams');
    await viewerPage.getByRole('button', { name: 'Go to scoreboard' }).click();
    await viewerPage.waitForURL(/\/session\/[^/]+$/);

    // Viewer sees the scoreboard with both team scores at 0
    await expect(viewerPage.locator('.team-score').first()).toHaveText('0');
    await expect(viewerPage.locator('.team-score').last()).toHaveText('0');

    // Viewer should NOT see +/- buttons
    await expect(viewerPage.locator('app-score-controls')).toHaveCount(0);

    // --- Host: promote viewer to score keeper for Team 1 ---
    // The viewer should appear in the participant list on the lobby
    const participantItem = hostPage.getByText('Viewer User');
    await expect(participantItem).toBeVisible();

    // Open the role menu for the viewer
    const viewerRow = hostPage.locator('mat-list-item', { hasText: 'Viewer User' });
    await viewerRow.locator('button[mat-icon-button]').click();

    // Click "Score Keeper - Team 1"
    await hostPage
      .getByRole('menuitem', { name: /Score Keeper/ })
      .first()
      .click();

    // --- Viewer: now should see score controls ---
    // Wait for the controls to appear (real-time update from Firestore)
    await expect(viewerPage.locator('app-score-controls')).toBeVisible({ timeout: 5000 });

    // Increment score twice
    const addButton = viewerPage.locator('app-score-controls button', { hasText: 'add' });
    await addButton.click();
    await addButton.click();

    // Score should be 2
    await expect(viewerPage.locator('.team-panel').first().locator('.team-score')).toHaveText('2');

    // Decrement once
    const removeButton = viewerPage.locator('app-score-controls button', { hasText: 'remove' });
    await removeButton.click();

    // Score should be 1
    await expect(viewerPage.locator('.team-panel').first().locator('.team-score')).toHaveText('1');

    // --- Host: sees score update in real-time ---
    // Host goes to scoreboard
    await hostPage.getByRole('button', { name: 'Go to Scoreboard' }).click();
    await hostPage.waitForURL(/\/session\/[^/]+$/);

    // Host should see the same score
    await expect(hostPage.locator('.team-panel').first().locator('.team-score')).toHaveText('1');

    // --- Host: close the session ---
    // Go back to lobby
    await hostPage.locator('button', { hasText: 'settings' }).click();
    await hostPage.waitForURL('**/lobby');

    await hostPage.getByRole('button', { name: 'Close Session' }).click();
    await hostPage.waitForURL('**/home');

    // Viewer should see closed banner
    await expect(viewerPage.locator('.closed-banner')).toBeVisible({ timeout: 5000 });

    // Cleanup
    await hostContext.close();
    await viewerContext.close();
  });

  test('viewer cannot modify score', async ({ browser }) => {
    // Host creates a session
    const hostContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    await signInAnonymously(hostPage, 'Host');
    await hostPage.getByRole('button', { name: /Start a scrim/ }).click();
    await hostPage.waitForURL('**/lobby');
    const roomCode = (await hostPage.locator('.room-code').textContent())!.trim();

    // Viewer joins
    const viewerContext = await browser.newContext();
    const viewerPage = await viewerContext.newPage();
    await signInAnonymously(viewerPage, 'JustWatching');
    await viewerPage.getByLabel('Room Code').fill(roomCode);
    await viewerPage.getByRole('button', { name: 'Join' }).click();
    // Joiners see the team rosters first, then go on to the scoreboard
    await viewerPage.waitForURL('**/teams');
    await viewerPage.getByRole('button', { name: 'Go to scoreboard' }).click();
    await viewerPage.waitForURL(/\/session\/[^/]+$/);

    // Verify no score controls are visible
    await expect(viewerPage.locator('app-score-controls')).toHaveCount(0);

    // Verify scores are visible and at 0
    const scores = viewerPage.locator('.team-score');
    await expect(scores.first()).toHaveText('0');
    await expect(scores.last()).toHaveText('0');

    await hostContext.close();
    await viewerContext.close();
  });

  test('user promoted to both teams sees controls on both panels', async ({ browser }) => {
    // Host creates session
    const hostContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    await signInAnonymously(hostPage, 'Host');
    await hostPage.getByRole('button', { name: /Start a scrim/ }).click();
    await hostPage.waitForURL('**/lobby');
    const roomCode = (await hostPage.locator('.room-code').textContent())!.trim();

    // Keeper joins
    const keeperContext = await browser.newContext();
    const keeperPage = await keeperContext.newPage();
    await signInAnonymously(keeperPage, 'Solo Keeper');
    await keeperPage.getByLabel('Room Code').fill(roomCode);
    await keeperPage.getByRole('button', { name: 'Join' }).click();
    // Joiners see the team rosters first, then go on to the scoreboard
    await keeperPage.waitForURL('**/teams');
    await keeperPage.getByRole('button', { name: 'Go to scoreboard' }).click();
    await keeperPage.waitForURL(/\/session\/[^/]+$/);

    // Initially no controls
    await expect(keeperPage.locator('app-score-controls')).toHaveCount(0);

    // Host promotes keeper to team 1, then team 2 (selecting both individually)
    const keeperRow = hostPage.locator('mat-list-item', { hasText: 'Solo Keeper' });
    await expect(keeperRow).toBeVisible();
    await keeperRow.locator('button[mat-icon-button]').click();
    await hostPage
      .getByRole('menuitem', { name: /Score Keeper/ })
      .first()
      .click();

    await keeperRow.locator('button[mat-icon-button]').click();
    await hostPage
      .getByRole('menuitem', { name: /Score Keeper/ })
      .nth(1)
      .click();

    // Keeper should see TWO sets of score controls (one per team)
    await expect(keeperPage.locator('app-score-controls')).toHaveCount(2, { timeout: 5000 });

    // Increment Team 1 score
    const team1Controls = keeperPage.locator('.team-panel').first().locator('app-score-controls');
    await team1Controls.locator('button', { hasText: 'add' }).click();
    await expect(keeperPage.locator('.team-panel').first().locator('.team-score')).toHaveText('1');

    // Increment Team 2 score twice
    const team2Controls = keeperPage.locator('.team-panel').last().locator('app-score-controls');
    await team2Controls.locator('button', { hasText: 'add' }).click();
    await team2Controls.locator('button', { hasText: 'add' }).click();
    await expect(keeperPage.locator('.team-panel').last().locator('.team-score')).toHaveText('2');

    // Decrement Team 2 score
    await team2Controls.locator('button', { hasText: 'remove' }).click();
    await expect(keeperPage.locator('.team-panel').last().locator('.team-score')).toHaveText('1');

    // Team 1 score should still be 1
    await expect(keeperPage.locator('.team-panel').first().locator('.team-score')).toHaveText('1');

    // Host sees same scores on scoreboard
    await hostPage.getByRole('button', { name: 'Go to Scoreboard' }).click();
    await hostPage.waitForURL(/\/session\/[^/]+$/);
    await expect(hostPage.locator('.team-panel').first().locator('.team-score')).toHaveText('1');
    await expect(hostPage.locator('.team-panel').last().locator('.team-score')).toHaveText('1');

    await hostContext.close();
    await keeperContext.close();
  });

  test('score cannot go below zero', async ({ browser }) => {
    // Host creates session
    const hostContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    await signInAnonymously(hostPage, 'Host');
    await hostPage.getByRole('button', { name: /Start a scrim/ }).click();
    await hostPage.waitForURL('**/lobby');
    const roomCode = (await hostPage.locator('.room-code').textContent())!.trim();

    // Keeper joins
    const keeperContext = await browser.newContext();
    const keeperPage = await keeperContext.newPage();
    await signInAnonymously(keeperPage, 'Keeper');
    await keeperPage.getByLabel('Room Code').fill(roomCode);
    await keeperPage.getByRole('button', { name: 'Join' }).click();
    // Joiners see the team rosters first, then go on to the scoreboard
    await keeperPage.waitForURL('**/teams');
    await keeperPage.getByRole('button', { name: 'Go to scoreboard' }).click();
    await keeperPage.waitForURL(/\/session\/[^/]+$/);

    // Host promotes keeper for team 1
    const keeperRow = hostPage.locator('mat-list-item', { hasText: 'Keeper' });
    await expect(keeperRow).toBeVisible();
    await keeperRow.locator('button[mat-icon-button]').click();
    await hostPage
      .getByRole('menuitem', { name: /Score Keeper/ })
      .first()
      .click();

    await expect(keeperPage.locator('app-score-controls')).toBeVisible({ timeout: 5000 });

    // Score starts at 0 — the decrement button should be disabled
    const removeButton = keeperPage.locator('app-score-controls button', { hasText: 'remove' });
    await expect(removeButton).toBeDisabled();

    // Increment to 1
    const addButton = keeperPage.locator('app-score-controls button', { hasText: 'add' });
    await addButton.click();
    await expect(keeperPage.locator('.team-panel').first().locator('.team-score')).toHaveText('1');

    // Now decrement should be enabled
    await expect(removeButton).toBeEnabled();
    await removeButton.click();
    await expect(keeperPage.locator('.team-panel').first().locator('.team-score')).toHaveText('0');

    // At 0 again — decrement should be disabled
    await expect(removeButton).toBeDisabled();

    await hostContext.close();
    await keeperContext.close();
  });

  test('share link works for users who are not signed in', async ({ browser }) => {
    // Host creates a session
    const hostContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    await signInAnonymously(hostPage, 'Host');
    await hostPage.getByRole('button', { name: /Start a scrim/ }).click();
    await hostPage.waitForURL('**/lobby');
    const roomCode = (await hostPage.locator('.room-code').textContent())!.trim();

    // New user (not signed in) opens the share link directly
    const guestContext = await browser.newContext();
    const guestPage = await guestContext.newPage();
    await guestPage.goto(`/home?code=${roomCode}`);

    // Should be redirected to login with returnUrl preserved
    await guestPage.waitForURL(/\/login/);
    expect(guestPage.url()).toContain('returnUrl');
    expect(guestPage.url()).toContain(roomCode);

    // Sign in anonymously
    await guestPage.getByLabel('Display Name').fill('Invited User');
    await guestPage.getByRole('button', { name: 'Join as Guest' }).click();

    // Should auto-join and land on the team rosters, then the scoreboard
    await guestPage.waitForURL('**/teams', { timeout: 10000 });
    await guestPage.getByRole('button', { name: 'Go to scoreboard' }).click();
    await guestPage.waitForURL(/\/session\/[^/]+$/);

    // Should see the scoreboard
    await expect(guestPage.locator('.team-score').first()).toHaveText('0');

    await hostContext.close();
    await guestContext.close();
  });

  test('scrim lobby: two-team poster, edit a team in its sheet, one keeper scores both', async ({
    browser,
  }) => {
    // Host creates session
    const hostContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    await signInAnonymously(hostPage, 'Host');
    await hostPage.getByRole('button', { name: /Start a scrim/ }).click();
    await hostPage.waitForURL('**/lobby');
    const roomCode = (await hostPage.locator('.room-code').textContent())!.trim();

    // Same poster lobby as the Intrascrim: two team blocks, a QR code, and no third team
    await expect(hostPage.getByTestId('poster-team')).toHaveCount(2);
    await expect(hostPage.getByTestId('join-qr')).toBeVisible({ timeout: 15_000 });
    await expect(hostPage.getByRole('button', { name: /Add Team 3/ })).toHaveCount(0);
    await expect(hostPage.getByRole('button', { name: 'Start scrim' })).toBeVisible();

    // Two periods from 11:40 by default; the host adds a third
    await expect(hostPage.getByTestId('poster-periods').locator('li')).toHaveCount(2);
    await expect(hostPage.getByTestId('poster-periods')).toContainText('11:40–12:10');
    await hostPage.getByRole('button', { name: 'Edit periods' }).click();
    await expect(hostPage.getByTestId('game-period-count')).toHaveText('2');
    await hostPage.getByRole('button', { name: 'More periods' }).click();
    await expect(hostPage.getByTestId('game-period-count')).toHaveText('3');
    await expect(hostPage.getByLabel('Period 3 first whistle')).toHaveValue('13:00');
    await hostPage.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
    await expect(hostPage.getByTestId('poster-periods').locator('li')).toHaveCount(3);

    // Tap a team to name it and change its colour
    await hostPage.getByRole('button', { name: 'Edit Team 1', exact: true }).click();
    const sheet = hostPage.getByRole('dialog');
    await sheet.getByLabel('Team Name').fill('Rollers');
    await sheet.getByLabel('Team Name').blur();
    await sheet.getByText('White').click();
    await expect(sheet).toHaveAccessibleName('Rollers');
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(hostPage.getByTestId('poster-team').first()).toContainText('Rollers');
    await expect(hostPage.getByTestId('poster-team').first()).toContainText('White');

    // Add players to each team from its panel, and move one across
    await hostPage.getByRole('button', { name: 'Edit Rollers', exact: true }).click();
    await sheet.getByLabel('Add players to Rollers').fill('12 Jane Smith\n#7 Ruth Less');
    await sheet.getByRole('button', { name: 'Add 2 players' }).click();
    await expect(sheet.getByTestId('scrim-team-card')).toContainText('Players (2)');
    await sheet.getByRole('button', { name: 'Move Ruth Less to Team 2' }).click();
    await expect(sheet.getByTestId('scrim-team-card')).toContainText('Players (1)');
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(hostPage.getByTestId('poster-team').first()).toContainText('1 player');
    await expect(hostPage.getByTestId('poster-team').nth(1)).toContainText('1 player');

    // Keeper joins
    const keeperContext = await browser.newContext();
    const keeperPage = await keeperContext.newPage();
    await signInAnonymously(keeperPage, 'All Teams Keeper');
    await keeperPage.getByLabel('Room Code').fill(roomCode);
    await keeperPage.getByRole('button', { name: 'Join' }).click();
    // Joiners see the team rosters first, then go on to the scoreboard
    await keeperPage.waitForURL('**/teams');
    const slides = keeperPage.getByTestId('roster-slide');
    await expect(slides).toHaveCount(2);
    await expect(slides.first()).toContainText('Rollers');
    await expect(slides.first()).toContainText('Jane Smith');
    await expect(slides.nth(1)).toContainText('Ruth Less');
    await keeperPage.getByRole('button', { name: 'Go to scoreboard' }).click();
    await keeperPage.waitForURL(/\/session\/[^/]+$/);
    await expect(keeperPage.locator('.team-panel')).toHaveCount(2);
    // The rosters are one tap away from the scoreboard
    await keeperPage.getByRole('button', { name: 'Team rosters' }).click();
    await keeperPage.waitForURL('**/teams');
    await keeperPage.getByRole('button', { name: 'Go to scoreboard' }).click();
    await keeperPage.waitForURL(/\/session\/[^/]+$/);

    // Host makes them keeper for both teams; the poster shows it
    const keeperRow = hostPage.locator('mat-list-item', { hasText: 'All Teams Keeper' });
    await expect(keeperRow).toBeVisible();
    await keeperRow.locator('button[mat-icon-button]').click();
    await hostPage.getByRole('menuitem', { name: /Score Keeper - All teams/ }).click();
    await expect(hostPage.getByTestId('poster-team').nth(1)).toContainText(
      'Scorer: All Teams Keeper',
    );
    await expect(keeperPage.locator('app-score-controls')).toHaveCount(2, { timeout: 5000 });

    const team2Controls = keeperPage.locator('.team-panel').nth(1).locator('app-score-controls');
    await team2Controls.locator('button', { hasText: 'add' }).click();
    await team2Controls.locator('button', { hasText: 'add' }).click();
    await expect(keeperPage.locator('.team-panel').nth(1).locator('.team-score')).toHaveText('2');

    // Periods and jams: the keeper counts jams, the host moves the period on
    await expect(keeperPage.getByTestId('game-period')).toContainText('1');
    await expect(keeperPage.getByTestId('game-period')).toContainText('/ 3');
    await expect(keeperPage.getByTestId('game-period-time')).toHaveText('11:40–12:10');
    await expect(keeperPage.getByTestId('game-jam')).toHaveText('Jam 1');
    await expect(keeperPage.getByRole('button', { name: /Next: period/ })).toHaveCount(0);
    await keeperPage.getByRole('button', { name: 'Next jam' }).click();
    await keeperPage.getByRole('button', { name: 'Next jam' }).click();
    await expect(keeperPage.getByTestId('game-jam')).toHaveText('Jam 3');
    await keeperPage.getByRole('button', { name: 'Previous jam' }).click();
    await expect(keeperPage.getByTestId('game-jam')).toHaveText('Jam 2');
    await hostPage.getByRole('button', { name: 'Go to Scoreboard' }).click();
    await hostPage.waitForURL(/\/session\/[^/]+$/);
    await expect(hostPage.getByTestId('game-jam')).toHaveText('Jam 2');
    await hostPage.getByRole('button', { name: /Next: period 2/ }).click();
    await expect(keeperPage.getByTestId('game-period')).toContainText('2');
    await expect(keeperPage.getByTestId('game-jam')).toHaveText('Jam 1');
    // One running total: the score carries on into period 2
    await expect(keeperPage.locator('.team-panel').nth(1).locator('.team-score')).toHaveText('2');

    await hostContext.close();
    await keeperContext.close();
  });

  test('join with invalid room code stays on home page', async ({ page }) => {
    await signInAnonymously(page, 'Lost User');

    await page.getByLabel('Room Code').fill('XXXXXX');
    await page.getByRole('button', { name: 'Join' }).click();

    // Should still be on home page (joinSession returned null)
    await expect(page).toHaveURL(/\/home/);
  });
});
