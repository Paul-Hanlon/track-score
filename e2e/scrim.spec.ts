import { test, expect, Page, Browser } from '@playwright/test';
import { clearEmulators, clockTime, signInAnonymously } from './helpers';

test.beforeEach(async () => {
  await clearEmulators();
});

async function joinAs(browser: Browser, name: string, roomCode: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInAnonymously(page, name);
  await page.getByLabel('Room Code').fill(roomCode);
  await page.getByRole('button', { name: 'Join' }).click();
  // Joining a scrim opens the team rosters first
  await page.waitForURL('**/teams');
  await page.getByRole('button', { name: 'Go to scoreboard' }).click();
  await page.waitForURL(/\/session\/[^/]+$/);
  return page;
}

async function assignScorer(host: Page, who: string, team: string): Promise<void> {
  const row = host.locator('mat-list-item', { hasText: who });
  await expect(row).toBeVisible();
  await row.locator('button[mat-icon-button]').click();
  await host.getByRole('menuitem', { name: `Scorer · ${team}` }).click();
  await expect(row.locator('.chip-keeper')).toHaveText(`Scorer · ${team}`);
}

/** Tap + on the given panel (0 = first-listed team, 1 = second) `times` times. */
async function score(page: Page, panel: number, times: number): Promise<void> {
  const add = page
    .locator('.team-panel')
    .nth(panel)
    .locator('app-score-controls button', { hasText: 'add' });
  const scoreEl = page.locator('.team-panel').nth(panel).locator('.team-score');
  const start = Number(await scoreEl.textContent());
  for (let i = 0; i < times; i++) {
    await add.click();
    await expect(scoreEl).toHaveText(String(start + i + 1));
  }
}

async function expectPeriod(page: Page, n: number): Promise<void> {
  await expect(page.getByTestId('scrim-period')).toContainText(`${n}`, { timeout: 5000 });
  await expect(page.getByTestId('scrim-period').locator('strong')).toHaveText(String(n));
}

/** Opens one of the lobby poster's editors (a team, the running order or the tops) in its sheet. */
async function openSheet(host: Page, name: string): Promise<void> {
  await host.getByRole('button', { name, exact: true }).click();
  await expect(host.getByRole('dialog')).toBeVisible();
}

async function closeSheet(host: Page): Promise<void> {
  await host.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await expect(host.getByRole('dialog')).toHaveCount(0);
}

test.describe('Scrim', () => {
  test('three teams, six periods: off team scores, host advances, results at the end', async ({
    browser,
  }) => {
    test.setTimeout(120_000);

    // --- Host sets up a scrim ---
    const hostCtx = await browser.newContext();
    const host = await hostCtx.newPage();
    await signInAnonymously(host, 'Coach');
    await host.getByRole('button', { name: /Set up an Intrascrim/ }).click();
    await host.waitForURL('**/lobby');
    const roomCode = (await host.locator('.room-code').textContent())!.trim();

    // The lobby is one poster: three teams, the running order, the tops and a QR code to join
    await expect(host.getByTestId('poster-team')).toHaveCount(3);
    await expect(host.getByTestId('poster-order').locator('li')).toHaveCount(6);
    await expect(host.getByTestId('poster-order').locator('li').first()).toContainText('11:40');
    await expect(host.getByTestId('join-qr')).toBeVisible({ timeout: 15_000 });
    await expect(host.getByRole('button', { name: 'Start Intrascrim' })).toBeVisible();

    await openSheet(host, 'Edit running order');
    await expect(host.getByTestId('scrim-schedule').locator('li')).toHaveCount(6);
    // Default timings from the day plan, editable by the host
    const timings = host.getByTestId('period-timing');
    await expect(timings.nth(0).getByLabel('Period 1 first whistle')).toHaveValue('11:40');
    await expect(timings.nth(0).getByLabel('Period 1 length in minutes')).toHaveValue('20');
    await expect(timings.nth(0)).toContainText('→ 12:00');
    await expect(timings.nth(5).getByLabel('Period 6 first whistle')).toHaveValue('13:35');
    await expect(timings.nth(5)).toContainText('→ 13:50');
    await timings.nth(1).getByLabel('Period 2 first whistle').fill('12:10');
    await expect(timings.nth(1)).toContainText('→ 12:30');
    await closeSheet(host);
    await expect(host.getByTestId('poster-order').locator('li').nth(1)).toContainText('12:10');
    await openSheet(host, 'Edit tops');
    // Host picks red instead of white for the first top
    await expect(host.getByTestId('scrim-tops')).toContainText(
      '2 colours · teams swap between two',
    );
    await host.getByRole('button', { name: 'Top 1: Red' }).click();
    await expect(host.getByTestId('top-slot').first()).toContainText('Top 1 · Red');
    await expect(host.getByRole('button', { name: 'Top 1: Red' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await closeSheet(host);
    await expect(host.getByTestId('poster-tops')).toContainText('Red');
    // No standard-session controls
    await expect(host.getByRole('button', { name: /Add Team 3/ })).toHaveCount(0);
    await expect(host.getByText('Team Colour')).toHaveCount(0);

    // Name team A so we can see names flow through
    await openSheet(host, 'Edit Team A');
    await host.getByRole('button', { name: 'Name team A' }).click();
    await host.getByTestId('scrim-team-card').getByLabel('Team Name').fill('Rockets');
    await host.getByTestId('scrim-team-card').getByLabel('Team Name').blur();
    await expect(host.getByRole('dialog')).toHaveAccessibleName('Rockets');
    await closeSheet(host);
    await expect(host.getByTestId('poster-team').first()).toContainText('Rockets');

    // --- One scorer from each team joins and is assigned at the start ---
    const scorerA = await joinAs(browser, 'Ann', roomCode);
    const scorerB = await joinAs(browser, 'Ben', roomCode);
    const scorerC = await joinAs(browser, 'Cat', roomCode);
    await assignScorer(host, 'Ann', 'Rockets');
    await assignScorer(host, 'Ben', 'Team B');
    await assignScorer(host, 'Cat', 'Team C');
    await expect(host.getByTestId('poster-team').nth(2)).toContainText('Scorers: Cat');

    // --- Period 1: A v B, C is off and scoring ---
    await expectPeriod(scorerC, 1);
    await expect(scorerC.locator('app-score-controls')).toHaveCount(2);
    await expect(scorerC.getByTestId('scrim-duty')).toContainText("You're crewing period 1");
    await expect(scorerC.getByTestId('scrim-duty')).toContainText('until 12:00');
    await expect(scorerA.locator('app-score-controls')).toHaveCount(0);
    await expect(scorerA.getByTestId('scrim-duty')).toContainText('you crew period 2');
    // Host moved period 2 to 12:10 in the lobby; the scorer's phone shows the new time
    await expect(scorerA.getByTestId('scrim-duty')).toContainText('you crew period 2 at 12:10');
    await expect(scorerC.getByTestId('scrim-period-time')).toHaveText('11:40–12:00');
    await expect(scorerB.locator('app-score-controls')).toHaveCount(0);
    await expect(scorerC.locator('.team-panel').first()).toContainText('Rockets');
    await expect(scorerC.locator('.team-panel').first().locator('.jersey-tag')).toHaveText('Red');
    await expect(scorerC.locator('.team-panel').last().locator('.jersey-tag')).toHaveText('Black');

    await score(scorerC, 0, 3); // A 3
    await score(scorerC, 1, 1); // B 1
    // Everyone sees the live period score
    await expect(scorerA.locator('.team-panel').first().locator('.team-score')).toHaveText('3');

    // The scorer counts jams within the period; scores stay with the period
    await expect(scorerC.getByTestId('scrim-jam')).toHaveText('Jam 1');
    await expect(scorerA.getByRole('button', { name: 'Next jam' })).toHaveCount(0);
    await scorerC.getByRole('button', { name: 'Next jam' }).click();
    await expect(scorerA.getByTestId('scrim-jam')).toHaveText('Jam 2');
    await expect(scorerC.locator('.team-panel').first().locator('.team-score')).toHaveText('3');

    // --- Host moves to period 2 ---
    await host.getByRole('button', { name: 'Go to Scoreboard' }).click();
    await host.waitForURL(/\/session\/[^/]+$/);
    await expectPeriod(host, 1);
    await expect(host.getByRole('button', { name: 'Previous period' })).toBeDisabled();
    await expect(host.getByRole('button', { name: /Next: period 2/ })).toContainText('12:10');
    await host.getByRole('button', { name: /Next: period 2/ }).click();

    // Period 2: B v C, A scoring. Scores are isolated: fresh 0-0, and the jam count restarts.
    await expectPeriod(scorerA, 2);
    await expect(scorerA.getByTestId('scrim-jam')).toHaveText('Jam 1');
    await expect(scorerA.locator('app-score-controls')).toHaveCount(2);
    await expect(scorerC.locator('app-score-controls')).toHaveCount(0);
    await expect(scorerC.getByTestId('scrim-duty')).toContainText('you crew period 4');
    await expect(scorerA.locator('.team-score').first()).toHaveText('0');
    await expect(scorerA.locator('.team-score').last()).toHaveText('0');
    await score(scorerA, 0, 2); // B 2
    await score(scorerA, 1, 4); // C 4

    // Host can step back to fix something and the earlier period's score is intact
    await host.getByRole('button', { name: 'Previous period' }).click();
    await expectPeriod(scorerC, 1);
    await expect(scorerC.locator('.team-score').first()).toHaveText('3');
    await expect(scorerC.locator('.team-score').last()).toHaveText('1');
    await host.getByRole('button', { name: /Next: period 2/ }).click();
    await expectPeriod(host, 2);

    // Period 3: C v A, B scoring
    await host.getByRole('button', { name: /Next: period 3/ }).click();
    await expectPeriod(scorerB, 3);
    await score(scorerB, 0, 5); // C 5
    await score(scorerB, 1, 2); // A 2

    // Period 4: A v B, C scoring
    await host.getByRole('button', { name: /Next: period 4/ }).click();
    await expectPeriod(scorerC, 4);
    await expect(scorerC.locator('.team-panel').first().locator('.jersey-tag')).toHaveText('Black');
    await score(scorerC, 0, 1); // A 1
    await score(scorerC, 1, 1); // B 1

    // Period 5: B v C, A scoring
    await host.getByRole('button', { name: /Next: period 5/ }).click();
    await expectPeriod(scorerA, 5);
    await score(scorerA, 0, 3); // B 3
    await score(scorerA, 1, 1); // C 1
    // Decrement works too
    await scorerA
      .locator('.team-panel')
      .last()
      .locator('app-score-controls button', { hasText: 'remove' })
      .click();
    await expect(scorerA.locator('.team-panel').last().locator('.team-score')).toHaveText('0');

    // Period 6: C v A, B scoring
    await host.getByRole('button', { name: /Next: period 6/ }).click();
    await expectPeriod(scorerB, 6);
    await expect(scorerB.getByTestId('scrim-duty')).toContainText("You're crewing period 6");
    await score(scorerB, 0, 2); // C 2
    await score(scorerB, 1, 2); // A 2

    // --- Finish: totals, head-to-head, podium ---
    // A: 3+2+1+2 = 8 | B: 1+2+1+3 = 7 | C: 4+5+0+2 = 11
    await host.getByRole('button', { name: /Finish Intrascrim/ }).click();
    for (const page of [host, scorerA, scorerB, scorerC]) {
      await expect(page.getByRole('heading', { name: 'Intrascrim results' })).toBeVisible({
        timeout: 5000,
      });
      await expect(page.locator('app-score-controls')).toHaveCount(0);
    }

    const rows = scorerA.getByTestId('standings').locator('tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('1st');
    await expect(rows.nth(0)).toContainText('Team C');
    await expect(rows.nth(0).locator('td').nth(2)).toHaveText('11');
    await expect(rows.nth(1)).toContainText('Rockets');
    await expect(rows.nth(1).locator('td').nth(2)).toHaveText('8');
    await expect(rows.nth(2)).toContainText('Team B');
    await expect(rows.nth(2).locator('td').nth(2)).toHaveText('7');

    // Podium shows 2nd, 1st, 3rd
    const steps = scorerA.getByTestId('podium-step');
    await expect(steps.nth(1)).toContainText('Team C');
    await expect(steps.nth(1)).toContainText('1st');

    // Head to head: Rockets v Team B = (3+1) – (1+1) = 4 – 2
    const h2h = scorerA.getByTestId('head-to-head');
    await expect(h2h.nth(0)).toContainText('Rockets');
    await expect(h2h.nth(0)).toContainText('4 – 2');
    await expect(h2h.nth(0)).toContainText('P1: 3–1');
    await expect(h2h.nth(0)).toContainText('P4: 1–1');

    // Host makes the Instagram images: one per team, then the podium
    await expect(scorerA.getByRole('button', { name: 'Socials' })).toHaveCount(0);
    await host.getByRole('button', { name: 'Socials' }).click();
    const images = host.getByTestId('social-image');
    await expect(images).toHaveCount(4);
    await expect(images.nth(0)).toContainText('Rockets');
    await expect(images.nth(1)).toContainText('Team B');
    await expect(images.nth(2)).toContainText('Team C');
    await expect(images.nth(3)).toContainText('Podium');
    await expect(host.getByRole('link', { name: 'Download Podium' })).toHaveAttribute(
      'download',
      'intrascrim-podium.png',
    );
    const sizes = await images
      .locator('img')
      .evaluateAll((els) =>
        (els as HTMLImageElement[]).map((i) => `${i.naturalWidth}x${i.naturalHeight}`),
      );
    expect(sizes).toEqual(Array(4).fill('1080x1350'));
    if (process.env['SOCIALS_DIR']) {
      const dir = process.env['SOCIALS_DIR'];
      const pngs = await images.locator('img').evaluateAll((els) =>
        Promise.all(
          (els as HTMLImageElement[]).map(async (i) => {
            const buf = await (await fetch(i.src)).arrayBuffer();
            let bin = '';
            new Uint8Array(buf).forEach((b) => (bin += String.fromCharCode(b)));
            return btoa(bin);
          }),
        ),
      );
      const fs = await import('node:fs');
      pngs.forEach((b64, i) =>
        fs.writeFileSync(`${dir}/social-${i + 1}.png`, Buffer.from(b64, 'base64')),
      );
    }

    // Host can reopen the last period
    await host.getByRole('button', { name: /Back to period 6/ }).click();
    await expectPeriod(scorerB, 6);
    await expect(scorerB.locator('app-score-controls')).toHaveCount(2);

    await hostCtx.close();
  });

  test('removing a scorer takes their controls away', async ({ browser }) => {
    const hostCtx = await browser.newContext();
    const host = await hostCtx.newPage();
    await signInAnonymously(host, 'Coach');
    await host.getByRole('button', { name: /Set up an Intrascrim/ }).click();
    await host.waitForURL('**/lobby');
    const roomCode = (await host.locator('.room-code').textContent())!.trim();

    const scorerC = await joinAs(browser, 'Cat', roomCode);
    await assignScorer(host, 'Cat', 'Team C');
    await expect(scorerC.locator('app-score-controls')).toHaveCount(2, { timeout: 5000 });

    await openSheet(host, 'Edit Team C');
    await host
      .getByTestId('scrim-team-card')
      .getByRole('button', { name: 'Remove scorer' })
      .click();
    await expect(scorerC.locator('app-score-controls')).toHaveCount(0, { timeout: 5000 });
    await expect(scorerC.getByTestId('scrim-duty')).toHaveCount(0);

    await hostCtx.close();
  });

  test('rosters: host adds players, joiners flick through teams, then reopen from the scoreboard', async ({
    browser,
  }) => {
    const hostCtx = await browser.newContext();
    const host = await hostCtx.newPage();
    await signInAnonymously(host, 'Coach');
    await host.getByRole('button', { name: /Set up an Intrascrim/ }).click();
    await host.waitForURL('**/lobby');
    const roomCode = (await host.locator('.room-code').textContent())!.trim();

    // Host pastes rosters (number first, one per line)
    await openSheet(host, 'Edit Team A');
    await host
      .getByLabel('Add players to Team A')
      .fill('12 Jane Smith\n#7 Ruth Less\nNo Number Nell');
    await host.getByRole('button', { name: 'Add 3 players' }).click();
    const card = host.getByTestId('scrim-team-card');
    await expect(card).toContainText('Players (3)');
    await card.getByRole('button', { name: 'Remove No Number Nell' }).click();
    await expect(card).toContainText('Players (2)');
    await closeSheet(host);
    await expect(host.getByTestId('poster-team').first()).toContainText('2 players');
    await openSheet(host, 'Edit Team B');
    await host.getByLabel('Add players to Team B').fill('99 Bo Blocker');
    await host.getByRole('button', { name: 'Add 1 player' }).click();
    await expect(card).toContainText('Bo Blocker');
    await closeSheet(host);

    // One tap moves a player across teams, and back again
    const blocks = host.getByTestId('poster-team');
    await openSheet(host, 'Edit Team A');
    await card.getByRole('button', { name: 'Move Ruth Less to Team B' }).click();
    await expect(card).toContainText('Players (1)');
    await closeSheet(host);
    await expect(blocks.nth(1)).toContainText('2 players');
    await openSheet(host, 'Edit Team B');
    await expect(card).toContainText('Ruth Less');
    await card.getByRole('button', { name: 'Move Ruth Less to Team A' }).click();
    await expect(card).toContainText('Players (1)');
    await closeSheet(host);
    await expect(blocks.first()).toContainText('2 players');
    await expect(blocks.nth(1)).toContainText('1 player');

    // A newcomer joins and lands on the rosters, not the scoreboard
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await signInAnonymously(page, 'Newbie');
    await page.getByLabel('Room Code').fill(roomCode);
    await page.getByRole('button', { name: 'Join' }).click();
    await page.waitForURL('**/teams');

    const slides = page.getByTestId('roster-slide');
    await expect(slides).toHaveCount(3);
    const a = slides.nth(0);
    await expect(a).toBeInViewport();
    await expect(a).toContainText('Team A');
    await expect(a).toContainText('2 skaters');
    await expect(a.getByTestId('roster-players')).toContainText('12');
    await expect(a.getByTestId('roster-players')).toContainText('Jane Smith');
    await expect(a.getByTestId('roster-players')).toContainText('Ruth Less');
    // Team A's day in order
    const games = a.locator('.games li');
    await expect(games).toHaveCount(6);
    await expect(games.nth(0)).toContainText('11:40');
    await expect(games.nth(0)).toContainText('White v Team B');
    await expect(games.nth(1)).toContainText('Off · crewing');
    await expect(games.nth(2)).toContainText('Black v Team C');

    // Flick to Team B
    await page.getByRole('button', { name: 'Next team' }).click();
    await expect(slides.nth(1)).toBeInViewport();
    await expect(slides.nth(1)).toContainText('Bo Blocker');
    await expect(page.getByRole('button', { name: 'Show Team B' })).toHaveClass(/active/);
    // Team C has no players yet
    await page.getByRole('button', { name: 'Show Team C' }).click();
    await expect(slides.nth(2)).toBeInViewport();
    await expect(slides.nth(2)).toContainText("Players haven't been added yet.");

    // On to the scoreboard, and back to the rosters from its header
    await page.getByRole('button', { name: 'Go to scoreboard' }).click();
    await page.waitForURL(/\/session\/[^/]+$/);
    await expect(page.getByTestId('scrim-period')).toBeVisible();
    await page.getByRole('button', { name: 'Team rosters' }).click();
    await page.waitForURL('**/teams');
    await expect(slides.nth(0)).toContainText('Jane Smith');
    await page.getByRole('button', { name: 'Go to scoreboard' }).click();
    await page.waitForURL(/\/session\/[^/]+$/);

    await hostCtx.close();
    await ctx.close();
  });

  test('jam rotation: the scorer hands over every jam, the host picks the number of periods', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const hostCtx = await browser.newContext();
    const host = await hostCtx.newPage();
    await signInAnonymously(host, 'Coach');
    await host.getByRole('button', { name: /Set up an Intrascrim/ }).click();
    await host.waitForURL('**/lobby');
    const roomCode = (await host.locator('.room-code').textContent())!.trim();

    // Switch the running order to jams and add a third period
    await openSheet(host, 'Edit running order');
    const schedule = host.getByTestId('scrim-schedule');
    await expect(host.getByRole('radio', { name: 'By period' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await host.getByRole('radio', { name: 'By jam' }).click();
    await expect(schedule.getByRole('heading')).toContainText('2 periods · teams rotate every jam');
    await expect(host.getByTestId('jam-rotation').locator('li')).toHaveCount(6);
    await expect(host.getByTestId('jam-rotation').locator('li').nth(1)).toContainText('Team B');
    await expect(host.getByTestId('period-timing')).toHaveCount(2);
    await expect(host.getByLabel('Period 2 first whistle')).toHaveValue('12:20');
    await host.getByRole('button', { name: 'More periods' }).click();
    await expect(host.getByTestId('period-count')).toHaveText('3');
    await expect(host.getByTestId('period-timing')).toHaveCount(3);
    await expect(host.getByLabel('Period 3 first whistle')).toHaveValue('13:00');
    await closeSheet(host);
    await expect(host.getByTestId('scrim-poster')).toContainText(
      '3 periods · teams rotate every jam',
    );
    await openSheet(host, 'Edit Team C');
    await expect(host.getByTestId('scrim-team-card')).toContainText(
      'every 3rd jam, starting jam 1',
    );
    await closeSheet(host);

    // Three top colours: every team keeps its own, Team C in blue
    await openSheet(host, 'Edit tops');
    await host.getByRole('radio', { name: '3 colours' }).click();
    await expect(host.getByTestId('scrim-tops')).toContainText('each team keeps its own top');
    await expect(host.getByTestId('top-slot')).toHaveCount(3);
    await host.getByRole('button', { name: 'Team C: Blue' }).click();
    await expect(host.getByTestId('top-slot').nth(2)).toContainText('Team C · Blue');
    await closeSheet(host);
    await expect(host.getByTestId('poster-order').locator('li')).toHaveCount(3);
    await openSheet(host, 'Edit running order');
    await expect(host.getByTestId('jam-rotation')).toContainText('repeats every 3 jams');
    await expect(host.getByTestId('jam-rotation').locator('li')).toHaveCount(3);
    await closeSheet(host);

    const ann = await joinAs(browser, 'Ann', roomCode);
    const cat = await joinAs(browser, 'Cat', roomCode);
    await assignScorer(host, 'Ann', 'Team A');
    await assignScorer(host, 'Cat', 'Team C');

    // Joiners' roster cards show their part in the rotation
    await cat.getByRole('button', { name: 'Team rosters' }).click();
    await cat.waitForURL('**/teams');
    const cycle = cat.getByTestId('team-jam-cycle').first();
    await expect(cycle.locator('li').nth(0)).toContainText('White v Team B');
    await expect(cycle.locator('li').nth(2)).toContainText('White v Team C');
    await expect(cycle.locator('li').nth(1)).toContainText('Off · crewing');
    await cat.getByRole('button', { name: 'Go to scoreboard' }).click();
    await cat.waitForURL(/\/session\/[^/]+$/);

    // Jam 1: A v B, C scores
    await expect(cat.getByTestId('scrim-jam')).toHaveText('Jam 1');
    await expect(cat.getByTestId('scrim-duty')).toContainText("You're crewing jam 1");
    await expect(cat.locator('app-score-controls')).toHaveCount(2);
    await expect(ann.locator('app-score-controls')).toHaveCount(0);
    await expect(ann.getByTestId('scrim-duty')).toContainText('you crew jam 2');
    await expect(ann.getByRole('button', { name: 'Next jam' })).toHaveCount(0);
    await score(cat, 0, 2); // A 2
    await score(cat, 1, 1); // B 1

    // Cat hands over: jam 2 is B v C and Ann's phone takes the controls
    await expect(cat.getByRole('button', { name: 'Next jam' })).toContainText('Team B v Team C');
    await cat.getByRole('button', { name: 'Next jam' }).click();
    await expect(ann.getByTestId('scrim-jam')).toHaveText('Jam 2');
    await expect(ann.getByTestId('scrim-duty')).toContainText("You're crewing jam 2");
    await expect(ann.locator('app-score-controls')).toHaveCount(2);
    await expect(cat.locator('app-score-controls')).toHaveCount(0);
    await expect(cat.getByTestId('scrim-duty')).toContainText('you crew jam 4');
    await expect(ann.locator('.team-panel').first()).toContainText('Team B');
    await expect(ann.locator('.team-panel').first().locator('.team-score')).toHaveText('0');
    await expect(ann.locator('.team-panel').last().locator('.jersey-tag')).toHaveText('Blue');
    await score(ann, 1, 3); // C 3

    // Ann hands over to jam 3 (C v A, B scores; B has no scorer so the host moves it on)
    await ann.getByRole('button', { name: 'Next jam' }).click();
    await expect(ann.getByTestId('scrim-jam')).toHaveText('Jam 3');
    await expect(ann.locator('app-score-controls')).toHaveCount(0);
    await host.getByRole('button', { name: 'Go to Scoreboard' }).click();
    await host.waitForURL(/\/session\/[^/]+$/);
    await expect(host.getByTestId('scrim-jam')).toHaveText('Jam 3');
    await host.getByRole('button', { name: 'Next jam' }).click();

    // Jam 4: A v B again, still in their own tops; the A v B running total carries on
    await expect(cat.getByTestId('scrim-jam')).toHaveText('Jam 4');
    await expect(cat.locator('app-score-controls')).toHaveCount(2);
    await expect(cat.locator('.team-panel').first().locator('.jersey-tag')).toHaveText('White');
    await expect(cat.getByTestId('matchup-total').first()).toContainText('2 in all');
    await score(cat, 0, 1); // A 1
    await expect(cat.getByTestId('matchup-total').first()).toContainText('3 in all');

    // Host moves periods independently of jams
    await host.getByRole('button', { name: /Next: period 2/ }).click();
    await expectPeriod(cat, 2);
    await expect(cat.getByTestId('scrim-jam')).toHaveText('Jam 4');

    // Results add every jam up by matchup
    await host.getByRole('button', { name: /Next: period 3/ }).click();
    await host.getByRole('button', { name: /Finish Intrascrim/ }).click();
    await expect(cat.getByRole('heading', { name: 'Intrascrim results' })).toBeVisible();
    await expect(cat.getByText('Full time · 4 jams')).toBeVisible();
    await expect(cat.getByRole('heading', { name: 'Every jam' })).toBeVisible();
    // A: 2+1 = 3 (1 against) | B: 1 | C: 3 (0 against) → A and C tie on 3, C ahead on difference
    const rows = cat.getByTestId('standings').locator('tbody tr');
    await expect(rows.nth(0)).toContainText('Team C');
    await expect(rows.nth(1)).toContainText('Team A');
    await expect(cat.getByTestId('head-to-head').first()).toContainText('3 – 1');
    await expect(cat.getByTestId('head-to-head').first()).toContainText('2 jams');

    await hostCtx.close();
  });

  test('jams in a row: the same pair plays several jams before the rotation moves on', async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const hostCtx = await browser.newContext();
    const host = await hostCtx.newPage();
    await signInAnonymously(host, 'Coach');
    await host.getByRole('button', { name: /Set up an Intrascrim/ }).click();
    await host.waitForURL('**/lobby');
    const roomCode = (await host.locator('.room-code').textContent())!.trim();

    // Not offered for period scrims
    await openSheet(host, 'Edit running order');
    await expect(host.getByRole('button', { name: 'More jams in a row' })).toHaveCount(0);
    await host.getByRole('radio', { name: 'By jam' }).click();
    await expect(host.getByTestId('jams-per-turn')).toHaveText('1');
    await host.getByRole('button', { name: 'More jams in a row' }).click();
    await expect(host.getByTestId('jams-per-turn')).toHaveText('2');
    const schedule = host.getByTestId('scrim-schedule');
    await expect(schedule.getByRole('heading')).toContainText('teams rotate every 2 jams');
    await expect(host.getByTestId('jam-rotation')).toContainText('repeats every 12 jams');
    await expect(host.getByTestId('jam-rotation').locator('li').nth(1)).toContainText('J3–4');
    await closeSheet(host);
    await openSheet(host, 'Edit Team A');
    await expect(host.getByTestId('scrim-team-card')).toContainText(
      '2 jams in a row every 6, starting jam 3',
    );
    await closeSheet(host);

    const ann = await joinAs(browser, 'Ann', roomCode);
    const cat = await joinAs(browser, 'Cat', roomCode);
    await assignScorer(host, 'Ann', 'Team A');
    await assignScorer(host, 'Cat', 'Team C');

    // Jams 1 and 2 are both A v B, so Cat keeps scoring
    await expect(cat.getByTestId('scrim-duty')).toContainText("You're crewing jam 1");
    await expect(ann.getByTestId('scrim-duty')).toContainText('you crew jam 3');
    await score(cat, 0, 2);
    await expect(cat.getByRole('button', { name: 'Next jam' })).toContainText(
      'Team A v Team B · Team C scores',
    );
    await cat.getByRole('button', { name: 'Next jam' }).click();
    await expect(cat.getByTestId('scrim-duty')).toContainText("You're crewing jam 2");
    await expect(cat.locator('.team-panel').first().locator('.team-score')).toHaveText('0');
    await expect(cat.getByTestId('matchup-total').first()).toContainText('2 in all');
    await score(cat, 1, 1);

    // Then B v C for jams 3 and 4, scored by Ann
    await cat.getByRole('button', { name: 'Next jam' }).click();
    await expect(ann.getByTestId('scrim-duty')).toContainText("You're crewing jam 3");
    await expect(ann.locator('.team-panel').first()).toContainText('Team B');
    await expect(cat.getByTestId('scrim-duty')).toContainText('you crew jam 7');

    // Locked once scoring has started
    await openSheet(host, 'Edit running order');
    await expect(host.getByRole('button', { name: 'More jams in a row' })).toBeDisabled();
    await hostCtx.close();
  });
});

test('three-team scrim with a jam timer: the pad moves jams and periods, the host only finishes', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const hostCtx = await browser.newContext();
  const host = await hostCtx.newPage();
  await signInAnonymously(host, 'Coach');
  await host.getByRole('button', { name: /Set up an Intrascrim/ }).click();
  await host.waitForURL('**/lobby');
  const roomCode = (await host.locator('.room-code').textContent())!.trim();

  // Two periods, timed from now so the test doesn't depend on the time of day
  await openSheet(host, 'Edit running order');
  for (let i = 0; i < 4; i++) await host.getByRole('button', { name: 'Fewer periods' }).click();
  await expect(host.getByTestId('period-count')).toHaveText('2');
  await host.getByLabel('Period 1 first whistle').fill(clockTime(-5));
  await host.getByLabel('Period 1 length in minutes').fill('120');
  await host.getByLabel('Period 1 length in minutes').press('Tab');
  await host.getByLabel('Period 2 first whistle').fill(clockTime(120));
  await closeSheet(host);

  // Cat scores for team C (off in period 1); Tina offers to be the jam timer
  const cat = await joinAs(browser, 'Cat', roomCode);
  await assignScorer(host, 'Cat', 'Team C');
  const timer = await (await browser.newContext()).newPage();
  await signInAnonymously(timer, 'Tina Timer');
  await timer.getByLabel('Room Code').fill(roomCode);
  await timer.getByRole('button', { name: 'Join' }).click();
  await timer.waitForURL('**/teams');
  await timer.getByRole('button', { name: 'Volunteer' }).click();
  await timer.getByRole('dialog').getByRole('button', { name: 'Jam timer' }).click();
  await expect(timer.getByTestId('my-request')).toContainText('Offered: Jam timer');

  await host.getByRole('button', { name: 'Approve Tina Timer' }).click();
  // From the rosters, the jam timer heads for their pad
  await timer.getByRole('button', { name: 'Go to Jam timer' }).click();
  await timer.waitForURL(/\/session\/[^/]+$/);
  await expect(timer.getByTestId('jam-timer-pad')).toBeVisible();
  await expect(timer.getByTestId('period-time')).toHaveText(/^1\d\d:\d\d left$/);

  await host.getByRole('button', { name: /Start Intrascrim|Go to Scoreboard/ }).click();
  await host.waitForURL(/\/session\/[^/]+$/);
  await expectPeriod(host, 1);

  // The host and the scorer see the clock, but nobody but the jam timer moves jams or periods
  await expect(host.getByTestId('jam-clock')).toBeVisible();
  for (const page of [host, cat]) {
    for (const name of ['Next jam', 'Previous jam', 'Previous period', /Next: period/]) {
      await expect(page.getByRole('button', { name })).toHaveCount(0);
    }
  }
  await expect(host.getByRole('button', { name: /Start lineup/ })).toHaveCount(0);
  // Finish only shows on the last period
  await expect(host.getByRole('button', { name: /Finish Intrascrim/ })).toHaveCount(0);
  // The scorer still scores
  await expect(cat.locator('app-score-controls')).toHaveCount(2);
  await score(cat, 0, 2);

  // Jam 1, then jam 2, from the pad
  await timer.getByRole('button', { name: 'Start lineup for jam 1' }).click();
  await timer.getByRole('button', { name: 'Start jam 1 now' }).click();
  await expect(cat.getByTestId('scrim-jam')).toHaveText('Jam 1');
  await timer.getByRole('button', { name: 'End jam' }).click();
  await timer.getByRole('button', { name: 'Start jam 2 now' }).click();
  await expect(host.getByTestId('scrim-jam')).toHaveText('Jam 2');
  await timer.getByRole('button', { name: 'End jam' }).click();

  // On to period 2: B v C, so A scores now; the jam count starts again
  await timer.getByRole('button', { name: 'Next period' }).click();
  await timer.getByTestId('period-confirm').getByRole('button', { name: 'Go to P2' }).click();
  await expectPeriod(host, 2);
  await expect(host.getByTestId('scrim-jam')).toHaveText('Jam 1');
  await expect(cat.locator('app-score-controls')).toHaveCount(0);

  // Back to period 1 returns to jam 2, with its score kept
  await timer.getByRole('button', { name: 'Previous period' }).click();
  await timer.getByTestId('period-confirm').getByRole('button', { name: 'Go to P1' }).click();
  await expectPeriod(cat, 1);
  await expect(cat.getByTestId('scrim-jam')).toHaveText('Jam 2');
  await expect(cat.locator('.team-panel').first().locator('.team-score')).toHaveText('2');
  await expect(timer.getByTestId('clock-label')).toHaveText('Jam 2 over · jam 3 next');

  // The last period: the host gets Finish (and still no period buttons)
  await timer.getByRole('button', { name: 'Next period' }).click();
  await timer.getByTestId('period-confirm').getByRole('button', { name: 'Go to P2' }).click();
  await expectPeriod(host, 2);
  await expect(host.getByRole('button', { name: 'Previous period' })).toHaveCount(0);
  await host.getByRole('button', { name: /Finish Intrascrim/ }).click();
  await expect(cat.getByRole('heading', { name: 'Intrascrim results' })).toBeVisible();

  await hostCtx.close();
});
