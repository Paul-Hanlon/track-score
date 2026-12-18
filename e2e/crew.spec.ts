import { test, expect, Browser, Page } from '@playwright/test';
import { clearEmulators, signInAnonymously } from './helpers';

test.beforeEach(async () => {
  await clearEmulators();
});

async function joinAndVolunteer(
  browser: Browser,
  roomCode: string,
  name: string,
  role: string,
): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signInAnonymously(page, name);
  await page.getByLabel('Room Code').fill(roomCode);
  await page.getByRole('button', { name: 'Join' }).click();
  await page.waitForURL('**/teams');
  await expect(page.getByTestId('my-role')).toHaveText('Spectator');
  await page.getByRole('button', { name: 'Volunteer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: role }).click();
  await expect(page.getByTestId('my-request')).toContainText(`Offered: ${role}`);
  await page.getByRole('button', { name: 'Go to scoreboard' }).click();
  await page.waitForURL(/\/session\/[^/]+$/);
  return page;
}

test('crew: volunteers approved, jam timer runs the clock, penalties pause between jams', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const host = await (await browser.newContext()).newPage();
  await signInAnonymously(host, 'Host');
  await host.getByRole('button', { name: /Start a scrim/ }).click();
  await host.waitForURL('**/lobby');
  const roomCode = (await host.locator('.room-code').textContent())!.trim();

  await host.getByRole('button', { name: 'Edit Team 1', exact: true }).click();
  const sheet = host.getByRole('dialog');
  await sheet.getByLabel('Add players to Team 1').fill('12 Jane Smith\n7 Ruth Less');
  await sheet.getByRole('button', { name: 'Add 2 players' }).click();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await host.getByRole('button', { name: 'Start scrim' }).click();
  await host.waitForURL(/\/session\/[^/]+$/);

  const timer = await joinAndVolunteer(browser, roomCode, 'Tina Timer', 'Jam timer');
  const pens = await joinAndVolunteer(browser, roomCode, 'Pat Pen', 'Penalty tracker');

  // No clock until a jam timer is appointed
  await expect(timer.getByTestId('jam-clock')).toHaveCount(0);

  // Host approves both
  await host.getByRole('button', { name: 'Volunteers (2)' }).click();
  await expect(host.getByTestId('role-request')).toHaveCount(2);
  await host.getByRole('button', { name: 'Approve Tina Timer' }).click();
  await host.getByRole('button', { name: 'Approve Pat Pen' }).click();
  await expect(host.getByText('No one waiting.')).toBeVisible();
  await host.getByRole('dialog').getByRole('button', { name: 'Done' }).click();

  await expect(timer.getByTestId('my-role')).toHaveText('Jam timer');
  await expect(timer.getByTestId('clock-label')).toHaveText('Waiting for jam 1');
  // Spectators see the clock, without controls
  await expect(pens.getByTestId('jam-clock')).toBeVisible();
  await expect(pens.getByRole('button', { name: /Start jam/ })).toHaveCount(0);

  // Jam 1 starts; the penalty tracker puts Jane in the box
  await timer.getByRole('button', { name: 'Start jam 1' }).click();
  await expect(host.getByTestId('clock-label')).toHaveText('Jam 1');
  await expect(host.getByTestId('game-jam')).toHaveText('Jam 1');
  await pens.getByRole('button', { name: /Penalty box/ }).click();
  await pens.getByRole('button', { name: '#12 Jane Smith', exact: true }).click();
  const penalty = pens.getByTestId('penalty');
  await expect(penalty).toContainText('Jane Smith');
  await expect(pens.getByRole('button', { name: '#12 Jane Smith', exact: true })).toBeDisabled();

  // Jam ended early: the jam number stays, the penalty clock stops
  await timer.getByRole('button', { name: 'End jam' }).click();
  await expect(timer.getByTestId('clock-label')).toHaveText('Lineup · jam 1 over');
  await expect(host.getByTestId('game-jam')).toHaveText('Jam 1');
  const frozen = await penalty.locator('.left').textContent();
  await pens.waitForTimeout(2_000);
  await expect(penalty.locator('.left')).toHaveText(frozen!);

  // Back into the jam by mistake: the jam clock never stopped, so the penalty catches up
  await timer.getByRole('button', { name: 'Back into jam 1' }).click();
  await expect(timer.getByTestId('clock-label')).toHaveText('Jam 1');
  await expect(penalty.locator('.left')).not.toHaveText(frozen!);

  // End it, pause the lineup, restart from 10 s: the warning shows, then jam 2 starts
  await timer.getByRole('button', { name: 'End jam' }).click();
  await timer.getByRole('button', { name: 'Pause lineup' }).click();
  await expect(timer.getByTestId('clock-label')).toHaveText('Lineup paused');
  await timer.getByRole('button', { name: 'Restart lineup from 0:10' }).click();
  await expect(host.getByTestId('game-jam')).toHaveText('Jam 1');
  await expect(host.getByTestId('clock-label')).toContainText('5 second warning', {
    timeout: 10_000,
  });
  await expect(host.getByTestId('game-jam')).toHaveText('Jam 2', { timeout: 10_000 });
  await expect(timer.getByTestId('clock-label')).toHaveText('Jam 2');

  // The jam timer moves the period; the clock waits for the first whistle of jam 1
  await timer.getByRole('button', { name: 'Next period' }).click();
  await expect(host.getByTestId('game-period')).toContainText('2');
  await expect(host.getByTestId('game-jam')).toHaveText('Jam 1');
  await expect(timer.getByTestId('clock-label')).toHaveText('Waiting for jam 1');

  // Released early (or a mistake): gone from the box
  await pens.getByRole('button', { name: 'Cancel #12 Jane Smith' }).click();
  await expect(penalty).toHaveCount(0);
});

test('penalty box without a jam timer: the tracker pauses and resumes penalty clocks', async ({
  browser,
}) => {
  const host = await (await browser.newContext()).newPage();
  await signInAnonymously(host, 'Host');
  await host.getByRole('button', { name: /Start a scrim/ }).click();
  await host.waitForURL('**/lobby');
  const roomCode = (await host.locator('.room-code').textContent())!.trim();
  await host.getByRole('button', { name: 'Edit Team 2', exact: true }).click();
  const sheet = host.getByRole('dialog');
  await sheet.getByLabel('Add players to Team 2').fill('9 Nova Rush');
  await sheet.getByRole('button', { name: 'Add 1 player' }).click();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await host.getByRole('button', { name: 'Start scrim' }).click();
  await host.waitForURL(/\/session\/[^/]+$/);

  const pens = await joinAndVolunteer(browser, roomCode, 'Pat Pen', 'Penalty tracker');
  await host.getByRole('button', { name: 'Volunteers (1)' }).click();
  await host.getByRole('button', { name: 'Approve Pat Pen' }).click();

  await pens.getByRole('button', { name: /Penalty box/ }).click();
  await expect(pens.getByRole('button', { name: /pause penalty clocks/ })).toHaveCount(0);
  await pens.getByRole('button', { name: '#9 Nova Rush', exact: true }).click();
  const penalty = pens.getByTestId('penalty');
  await expect(penalty).toContainText('Nova Rush');

  await pens.getByRole('button', { name: /pause penalty clocks/ }).click();
  await expect(penalty).toContainText('Paused');
  const frozen = await penalty.locator('.left').textContent();
  await pens.waitForTimeout(2_000);
  await expect(penalty.locator('.left')).toHaveText(frozen!);

  await pens.getByRole('button', { name: /resume penalty clocks/ }).click();
  await expect(penalty).not.toContainText('Paused');
  await expect(penalty.locator('.left')).not.toHaveText(frozen!, { timeout: 3_000 });
});
