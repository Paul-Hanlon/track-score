import { test, expect, Browser, Page } from '@playwright/test';
import {
  clearEmulators,
  clockTime,
  sessionIdOf,
  setGamePeriods,
  signInAnonymously,
} from './helpers';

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
  // No scheduled times, so the period never runs out mid-test whatever the time of day
  await setGamePeriods(sessionIdOf(host), [{ minutes: 30 }, { minutes: 30 }]);

  const timer = await joinAndVolunteer(browser, roomCode, 'Tina Timer', 'Jam timer');
  const pens = await joinAndVolunteer(browser, roomCode, 'Pat Pen', 'Penalty tracker');

  // No clock until a jam timer is appointed
  await expect(timer.getByTestId('jam-clock')).toHaveCount(0);

  // Host approves both
  // Before a jam timer is appointed the host moves jams and periods on
  await expect(host.getByRole('button', { name: 'Next jam' })).toBeVisible();
  await expect(host.getByRole('button', { name: /Next: period 2/ })).toBeVisible();

  await host.getByRole('button', { name: 'Volunteers (2)' }).click();
  await expect(host.getByTestId('role-request')).toHaveCount(2);
  await host.getByRole('button', { name: 'Approve Tina Timer' }).click();
  await host.getByRole('button', { name: 'Approve Pat Pen' }).click();
  await expect(host.getByText('No one waiting.')).toBeVisible();
  await host.getByRole('dialog').getByRole('button', { name: 'Done' }).click();

  await expect(timer.getByTestId('jam-timer-pad')).toBeVisible();
  // ...after, only the jam timer does: the host sees the clock, without controls
  await expect(host.getByTestId('jam-clock')).toBeVisible();
  for (const name of [
    /Start lineup/,
    'Next jam',
    'Previous jam',
    'Previous period',
    /Next: period/,
  ]) {
    await expect(host.getByRole('button', { name })).toHaveCount(0);
  }
  // ...except the clock settings, for the penalty length
  await expect(host.getByRole('button', { name: 'Clock settings' })).toBeVisible();
  // From the rosters, the jam timer's way back is to their jam timer
  await timer.getByRole('button', { name: 'Team rosters' }).click();
  await timer.getByRole('button', { name: 'Go to Jam timer' }).click();
  await expect(timer.getByTestId('jam-timer-pad')).toBeVisible();
  // Clock settings: the jam timer sets jam and lineup lengths; penalty length is the host's
  await timer.getByRole('button', { name: 'Clock settings' }).click();
  const settings = timer.getByRole('dialog');
  await expect(settings.getByLabel('Jam length')).toHaveValue('120');
  await expect(settings.getByLabel('Lineup')).toHaveValue('30');
  await expect(settings.getByLabel('Penalty')).toHaveCount(0);
  await settings.getByRole('button', { name: 'Done' }).click();
  await expect(timer.getByTestId('score-bar-team')).toHaveCount(2);
  // The jam timer gets the one-thumb pad in place of the small clock
  await expect(timer.getByTestId('jam-clock')).toHaveCount(0);
  await expect(timer.getByTestId('clock-label')).toHaveText('Waiting for jam 1');
  // Spectators see the clock, without controls
  await expect(pens.getByTestId('jam-clock')).toBeVisible();
  await expect(pens.getByRole('button', { name: /Start jam/ })).toHaveCount(0);

  // Jam 1 starts; the penalty tracker puts Jane in the box
  await timer.getByRole('button', { name: 'Start lineup for jam 1' }).click();
  await expect(timer.getByTestId('clock-label')).toHaveText('Lineup · jam 1 next');
  await timer.getByRole('button', { name: 'Start jam 1 now' }).click();
  await expect(host.getByTestId('clock-label')).toHaveText('Jam 1');
  await expect(host.getByTestId('game-jam')).toHaveText('Jam 1');
  // The tracker's scoreboard is the penalty box page, scores on top
  await expect(pens.getByTestId('penalty-page')).toBeVisible();
  await expect(pens.getByRole('button', { name: /Penalty box/ })).toHaveCount(0);
  await expect(pens.getByTestId('score-bar-team')).toHaveCount(2);
  await expect(pens.getByTestId('score-bar-jam')).toHaveText(['+0', '+0']);
  // Tapping a skater alone doesn't start anything: the timer comes first
  await pens.getByRole('button', { name: '#12 Jane Smith', exact: true }).click();
  await expect(pens.getByRole('status')).toContainText('Tap the timer first');
  const penalty = pens.getByTestId('penalty');
  await expect(penalty).toHaveCount(0);
  // Two skaters sit at once: two taps on the timer queue two penalties
  const timerBtn = pens.getByTestId('penalty-timer');
  await timerBtn.click();
  await timerBtn.click();
  await expect(pens.getByTestId('queue-count')).toHaveText('2');
  // Holding the timer shows the waiting timers; tapping elsewhere hides them
  const tb = (await timerBtn.boundingBox())!;
  await pens.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
  await pens.mouse.down();
  await expect(pens.getByTestId('penalty-queue').locator('li')).toHaveCount(2);
  await pens.mouse.up();
  // ...and the hold didn't add a timer
  await expect(pens.getByTestId('queue-count')).toHaveText('2');
  await pens.mouse.click(10, 10);
  await expect(pens.getByTestId('penalty-queue')).toHaveCount(0);
  // The first skater tapped takes the oldest timer
  await pens.getByRole('button', { name: '#12 Jane Smith', exact: true }).click();
  await expect(penalty).toContainText('Jane Smith');
  await expect(pens.getByTestId('queue-count')).toHaveText('1');
  // The second was hers too: she sits both, back to back
  await pens.getByRole('button', { name: '#12 Jane Smith', exact: true }).click();
  await expect(penalty.getByTestId('penalty-count')).toHaveText('×2');
  await expect(pens.getByTestId('queue-count')).toHaveCount(0);
  // A timer started by mistake: hold the timer and drop it with ✕
  await timerBtn.click();
  await expect(pens.getByTestId('queue-count')).toHaveText('1');
  await pens.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
  await pens.mouse.down();
  await pens.getByRole('button', { name: 'Drop timer 1' }).waitFor();
  await pens.mouse.up();
  await pens.getByRole('button', { name: 'Drop timer 1' }).click();
  await expect(pens.getByTestId('queue-count')).toHaveCount(0);
  await expect(penalty).toHaveCount(1);
  // Her record fills a circle per penalty, out of the 7 allowed
  await expect(penalty.getByTestId('penalty-dots')).toHaveAttribute(
    'aria-label',
    '2 of 7 penalties',
  );
  await expect(penalty.locator('.left')).toContainText(/[01]:[0-9]{2}/);
  // ✕ takes one off again
  await pens.getByRole('button', { name: 'Cancel #12 Jane Smith' }).click();
  await expect(penalty.getByTestId('penalty-count')).toHaveCount(0);
  await expect(penalty.getByTestId('penalty-dots')).toHaveAttribute(
    'aria-label',
    '1 of 7 penalties',
  );
  await expect(penalty).toHaveCount(1);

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
  // It takes a second tap: the first only asks, and warns the running jam will be stopped
  await timer.getByRole('button', { name: 'Next period' }).click();
  const confirm = timer.getByTestId('period-confirm');
  await expect(confirm).toContainText('On to period 2?');
  await expect(confirm).toContainText('Jam 2 is still running');
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(timer.getByTestId('clock-label')).toHaveText('Jam 2');

  await timer.getByRole('button', { name: 'Next period' }).click();
  await confirm.getByRole('button', { name: 'Go to P2' }).click();
  await expect(host.getByTestId('game-period')).toContainText('2');
  await expect(host.getByTestId('game-jam')).toHaveText('Jam 1');
  await expect(timer.getByTestId('clock-label')).toHaveText('Waiting for jam 1');

  // Back to period 1 returns to the jam it ended on; the next start moves on from there
  await timer.getByRole('button', { name: 'Previous period' }).click();
  await expect(confirm).toContainText('Back to period 1?');
  await expect(confirm).toContainText('Returns to jam 2');
  await confirm.getByRole('button', { name: 'Go to P1' }).click();
  await expect(host.getByTestId('game-period')).toContainText('1');
  await expect(host.getByTestId('game-jam')).toHaveText('Jam 2');
  await expect(timer.getByTestId('clock-label')).toHaveText('Jam 2 over · jam 3 next');

  // And on again: period 2 was never under way, so it starts fresh at jam 1
  await timer.getByRole('button', { name: 'Next period' }).click();
  await confirm.getByRole('button', { name: 'Go to P2' }).click();
  await expect(host.getByTestId('game-period')).toContainText('2');
  await expect(host.getByTestId('game-jam')).toHaveText('Jam 1');

  // A tap adds a penalty; holding lets her out early
  const jane = pens.getByRole('button', { name: '#12 Jane Smith', exact: true });
  const box = (await jane.boundingBox())!;
  await pens.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await pens.mouse.down();
  await expect(penalty).toContainText('Releasing');
  await expect(penalty).toHaveCount(0, { timeout: 3_000 });
  await pens.mouse.up();
  // The click at the end of the hold doesn't start a new penalty
  await pens.waitForTimeout(500);
  await expect(penalty).toHaveCount(0);
  // Released, but the penalty stays on her record
  await expect(
    pens.getByTestId('skater').filter({ hasText: 'Jane Smith' }).getByTestId('penalty-dots'),
  ).toHaveAttribute('aria-label', '1 of 7 penalties');

  // Holding a skater who isn't in the box opens her record to amend it
  const janeOut = pens.getByRole('button', { name: '#12 Jane Smith', exact: true });
  const out = (await janeOut.boundingBox())!;
  await pens.mouse.move(out.x + out.width / 2, out.y + out.height / 2);
  await pens.mouse.down();
  const amend = pens.getByRole('dialog', { name: 'Amend #12 Jane Smith' });
  await expect(amend).toBeVisible({ timeout: 3_000 });
  await pens.mouse.up();
  await expect(amend.getByTestId('amend-count')).toHaveText('1');
  await amend.getByRole('button', { name: 'One penalty more' }).click();
  await expect(amend.getByTestId('amend-count')).toHaveText('2');
  // Wrong skater: move one to Ruth
  await amend.getByRole('button', { name: 'Move one penalty to #7 Ruth Less' }).click();
  await expect(amend.getByTestId('amend-count')).toHaveText('1');
  await amend.getByRole('button', { name: 'Done' }).click();
  await expect(
    pens.getByTestId('skater').filter({ hasText: 'Ruth Less' }).getByTestId('penalty-dots'),
  ).toHaveAttribute('aria-label', '1 of 7 penalties');
  // Amending put nobody in the box
  await expect(penalty).toHaveCount(0);
});

test('penalty box without a jam timer: one tracker per team, one pause for the whole box', async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const host = await (await browser.newContext()).newPage();
  await signInAnonymously(host, 'Host');
  await host.getByRole('button', { name: /Start a scrim/ }).click();
  await host.waitForURL('**/lobby');
  const roomCode = (await host.locator('.room-code').textContent())!.trim();
  const sheet = host.getByRole('dialog');
  for (const [team, player] of [
    ['Team 1', '12 Jane Smith'],
    ['Team 2', '9 Nova Rush'],
  ]) {
    await host.getByRole('button', { name: `Edit ${team}`, exact: true }).click();
    await sheet.getByLabel(`Add players to ${team}`).fill(player);
    await sheet.getByRole('button', { name: 'Add 1 player' }).click();
    await sheet.getByRole('button', { name: 'Done' }).click();
  }
  await host.getByRole('button', { name: 'Start scrim' }).click();
  await host.waitForURL(/\/session\/[^/]+$/);

  const pat = await joinAndVolunteer(browser, roomCode, 'Pat Pen', 'Penalty tracker');
  const sam = await joinAndVolunteer(browser, roomCode, 'Sam Sin', 'Penalty tracker');
  await host.getByRole('button', { name: 'Volunteers (2)' }).click();
  await host.getByRole('button', { name: 'Approve Pat Pen' }).click();
  await host.getByRole('button', { name: 'Approve Sam Sin' }).click();

  // Pat watches Team 2, Sam watches Team 1
  await pat.getByRole('button', { name: 'Team 2', exact: true }).click();
  await sam.getByRole('button', { name: 'Team 1', exact: true }).click();
  await expect(pat.getByRole('button', { name: 'Team 2', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(pat.getByRole('button', { name: 'Team 1', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(pat.getByRole('button', { name: /Jane Smith/ })).toHaveCount(0);
  await expect(sam.getByRole('button', { name: /Nova Rush/ })).toHaveCount(0);
  await expect(pat.getByRole('button', { name: /pause penalty clocks/ })).toHaveCount(0);

  await pat.getByTestId('penalty-timer').click();
  await pat.getByRole('button', { name: '#9 Nova Rush', exact: true }).click();
  const nova = pat.getByTestId('penalty');
  await expect(nova).toContainText('Nova Rush');
  // Sam doesn't see Team 2's skater, but can pause the whole box
  await expect(sam.getByTestId('penalty')).toHaveCount(0);

  await sam.getByRole('button', { name: /pause penalty clocks/ }).click();
  await expect(nova).toContainText('Paused');
  await expect(pat.getByRole('button', { name: /resume penalty clocks/ })).toBeVisible();
  const frozen = await nova.locator('.left').textContent();
  await pat.waitForTimeout(2_000);
  await expect(nova.locator('.left')).toHaveText(frozen!);

  // A penalty started between jams waits with the rest
  await sam.getByTestId('penalty-timer').click();
  // Sam's queue is his own: Pat's screen shows no waiting timer
  await expect(pat.getByTestId('queue-count')).toHaveCount(0);
  await sam.getByRole('button', { name: '#12 Jane Smith', exact: true }).click();
  const jane = sam.getByTestId('penalty');
  await expect(jane).toContainText('Paused');
  await expect(pat.getByTestId('penalty')).toHaveCount(1);

  // Either tracker restarts the whole box
  await pat.getByRole('button', { name: /resume penalty clocks/ }).click();
  await expect(nova).not.toContainText('Paused');
  await expect(jane).not.toContainText('Paused');
  await expect(nova.locator('.left')).not.toHaveText(frozen!, { timeout: 3_000 });

  // Tapping the other team switches the filter to them
  const team1 = pat.getByRole('button', { name: 'Team 1', exact: true });
  await team1.click();
  await expect(team1).toHaveAttribute('aria-pressed', 'true');
  await expect(pat.getByRole('button', { name: 'Team 2', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(pat.getByRole('button', { name: /Nova Rush/ })).toHaveCount(0);
  await expect(pat.getByTestId('penalty')).toHaveCount(1);
  await expect(pat.getByTestId('penalty')).toContainText('Jane Smith');
  // Tapping it again clears the filter: both teams
  await team1.click();
  await expect(team1).toHaveAttribute('aria-pressed', 'false');
  await expect(pat.getByTestId('penalty')).toHaveCount(2);
});

test('penalties count down after the jam timer is removed', async ({ browser }) => {
  test.setTimeout(90_000);
  const host = await (await browser.newContext()).newPage();
  await signInAnonymously(host, 'Host');
  await host.getByRole('button', { name: /Start a scrim/ }).click();
  await host.waitForURL('**/lobby');
  const roomCode = (await host.locator('.room-code').textContent())!.trim();
  await host.getByRole('button', { name: 'Edit Team 1', exact: true }).click();
  const sheet = host.getByRole('dialog');
  await sheet.getByLabel('Add players to Team 1').fill('12 Jane Smith');
  await sheet.getByRole('button', { name: 'Add 1 player' }).click();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await host.getByRole('button', { name: 'Start scrim' }).click();
  await host.waitForURL(/\/session\/[^/]+$/);

  const tina = await joinAndVolunteer(browser, roomCode, 'Tina Timer', 'Jam timer');
  const pat = await joinAndVolunteer(browser, roomCode, 'Pat Pen', 'Penalty tracker');
  await host.getByRole('button', { name: 'Volunteers (2)' }).click();
  await host.getByRole('button', { name: 'Approve Tina Timer' }).click();
  await host.getByRole('button', { name: 'Approve Pat Pen' }).click();
  await host.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await expect(tina.getByTestId('jam-timer-pad')).toBeVisible();

  // The host takes Tina off the jam timer: the clock she was given stays in the room
  await host.getByRole('button', { name: 'Lobby settings' }).click();
  await host.waitForURL('**/lobby');
  await host
    .locator('mat-list-item', { hasText: 'Tina Timer' })
    .getByRole('button', { name: 'Change role' })
    .click();
  await host.getByRole('menuitem', { name: /Spectator/ }).click();
  await expect(tina.getByTestId('jam-timer-pad')).toHaveCount(0);

  // With no jam timer, penalty time runs on its own
  await expect(pat.getByRole('button', { name: /pause penalty clocks/ })).toHaveCount(0);
  await pat.getByTestId('penalty-timer').click();
  await pat.getByRole('button', { name: '#12 Jane Smith', exact: true }).click();
  const jane = pat.getByTestId('penalty');
  await expect(jane).toContainText('Jane Smith');
  await expect(jane).not.toContainText('Paused');
  const start = await jane.locator('.left').textContent();
  await expect(jane.locator('.left')).not.toHaveText(start!, { timeout: 3_000 });
  await expect(pat.getByRole('button', { name: /pause penalty clocks/ })).toBeVisible();
});

test('jam timer: period time left, undo a period change, period over moves on', async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const host = await (await browser.newContext()).newPage();
  await signInAnonymously(host, 'Host');
  await host.getByRole('button', { name: /Start a scrim/ }).click();
  await host.waitForURL('**/lobby');
  const roomCode = (await host.locator('.room-code').textContent())!.trim();
  await host.getByRole('button', { name: 'Start scrim' }).click();
  await host.waitForURL(/\/session\/[^/]+$/);
  const id = sessionIdOf(host);
  // Period 1 started 5 minutes ago and runs an hour; period 2 is later
  const p2 = { start: clockTime(70), minutes: 30 };
  await setGamePeriods(id, [{ start: clockTime(-5), minutes: 60 }, p2]);

  const timer = await joinAndVolunteer(browser, roomCode, 'Tina Timer', 'Jam timer');
  await host.getByRole('button', { name: 'Volunteers (1)' }).click();
  await host.getByRole('button', { name: 'Approve Tina Timer' }).click();
  await host.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await expect(timer.getByTestId('jam-timer-pad')).toBeVisible();

  // Time left in the period shows next to its number
  await expect(timer.getByTestId('period-time')).toHaveText(/^5\d:\d\d left$/);
  // Sound is on by default and can be switched off (kept on this phone)
  const sound = timer.getByRole('button', { name: 'Sound' });
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await timer.reload();
  await expect(timer.getByRole('button', { name: 'Sound' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );

  // Jam 1, ended early
  await timer.getByRole('button', { name: 'Start lineup for jam 1' }).click();
  await timer.getByRole('button', { name: 'Start jam 1 now' }).click();
  await expect(timer.getByTestId('clock-label')).toHaveText('Jam 1');
  await timer.getByRole('button', { name: 'End jam' }).click();
  await expect(timer.getByTestId('clock-label')).toHaveText('Lineup · jam 1 over');

  // On to period 2 by mistake: Undo puts the period and the lineup back as they were
  await timer.getByRole('button', { name: 'Next period' }).click();
  await timer.getByTestId('period-confirm').getByRole('button', { name: 'Go to P2' }).click();
  await expect(host.getByTestId('game-period')).toContainText('2');
  await expect(timer.getByTestId('period-time')).toHaveText(`starts ${p2.start}`);
  const undo = timer.getByTestId('period-undo');
  await expect(undo).toContainText('Moved to period 2');
  await undo.getByRole('button', { name: 'Undo' }).click();
  await expect(host.getByTestId('game-period')).toContainText('1');
  await expect(timer.getByTestId('clock-label')).toHaveText('Lineup · jam 1 over');
  await expect(timer.getByRole('button', { name: 'Back into jam 1' })).toBeVisible();
  await expect(undo).toHaveCount(0);

  // Period 1's time runs out: the lineup holds, and the big button moves on to period 2
  await setGamePeriods(id, [{ start: clockTime(-90), minutes: 60 }, p2]);
  await expect(timer.getByTestId('period-time')).toHaveText('time up');
  await expect(timer.getByTestId('clock-label')).toHaveText('Period 1 over');
  await expect(host.getByTestId('clock-label')).toHaveText('Period 1 over');
  // Held: jam 2 doesn't start itself
  await timer.waitForTimeout(1_000);
  await expect(host.getByTestId('game-jam')).toHaveText('Jam 1');
  await timer.getByRole('button', { name: 'Start period 2' }).click();
  await expect(host.getByTestId('game-period')).toContainText('2');
  await expect(host.getByTestId('game-jam')).toHaveText('Jam 1');
  await expect(timer.getByTestId('clock-label')).toHaveText('Waiting for jam 1');
  await expect(timer.getByTestId('period-undo')).toContainText('Moved to period 2');
});
