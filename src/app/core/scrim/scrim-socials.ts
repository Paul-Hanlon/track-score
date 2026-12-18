import { Session, TeamKey } from '../models/session.model';
import {
  SCRIM_LETTERS,
  ScrimResults,
  TopColour,
  computeScrimResults,
  ordinal,
  scrimTeamName,
  scrimTops,
  topFor,
} from './scrim';

/** Instagram portrait feed size (4:5). */
export const SOCIAL_W = 1080;
export const SOCIAL_H = 1350;

export const C = {
  navy: '#0b1026',
  navyLight: '#1c2450',
  cream: '#f4f1e9',
  creamAlt: '#ede9de',
  white: '#ffffff',
  orange: '#ff5a1f',
  lime: '#c7ff3f',
  muted: '#6a6f85',
  border: '#d9d4c4',
};
export const DISPLAY = "'Space Grotesk', system-ui, sans-serif";
export const MONO = "'JetBrains Mono', ui-monospace, monospace";

export interface SocialImage {
  key: string;
  title: string;
  filename: string;
  blob: Blob;
  url: string;
}

/** Draws the four scrim result images (one per team, then the podium) and returns them as PNGs. */
export async function generateScrimSocials(session: Session): Promise<SocialImage[]> {
  if (!session.scrim) return [];
  await loadFonts();
  const results = computeScrimResults(session.scrim);
  const date = sessionDate(session);
  const name = (t: TeamKey) => scrimTeamName(session, t);

  const images: SocialImage[] = [];
  for (const s of results.standings
    .slice()
    .sort((a, b) => SCRIM_LETTERS[a.team].localeCompare(SCRIM_LETTERS[b.team]))) {
    const canvas = newCanvas();
    drawTeamCard(canvas.getContext('2d')!, session, results, s.team, date);
    images.push(await toImage(canvas, s.team, name(s.team), `intrascrim-${slug(name(s.team))}.png`));
  }
  const canvas = newCanvas();
  drawPodiumCard(canvas.getContext('2d')!, session, results, date);
  images.push(await toImage(canvas, 'podium', 'Podium', 'intrascrim-podium.png'));
  return images;
}

export function drawTeamCard(
  ctx: CanvasRenderingContext2D,
  session: Session,
  results: ScrimResults,
  team: TeamKey,
  date: string,
): void {
  const name = (t: TeamKey) => scrimTeamName(session, t);
  const standing = results.standings.find((s) => s.team === team)!;
  const tied = results.standings.filter((s) => s.rank === standing.rank).length > 1;
  const M = 72;

  background(ctx);

  // Header band
  ctx.fillStyle = C.navy;
  ctx.fillRect(0, 0, SOCIAL_W, 400);
  ctx.fillStyle = C.lime;
  ctx.font = `700 30px ${MONO}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`INTRASCRIM RESULTS · ${date.toUpperCase()}`, M, 120);
  ctx.fillStyle = C.white;
  fitLines(ctx, name(team), M, 250, SOCIAL_W - M * 2 - 240, 140, 56, 'middle');

  // Placing badge
  const bx = SOCIAL_W - M - 190;
  hardBox(ctx, bx, 170, 190, 150, standing.rank === 1 ? C.lime : C.white);
  ctx.fillStyle = C.navy;
  ctx.textAlign = 'center';
  ctx.font = `700 76px ${DISPLAY}`;
  ctx.fillText(ordinal(standing.rank), bx + 95, 262);
  ctx.font = `700 20px ${MONO}`;
  ctx.fillText(tied ? 'TIED' : 'PLACE', bx + 95, 298);
  ctx.textAlign = 'left';

  // Stats row
  const stats: [string, string][] = [
    ['POINTS', `${standing.pointsFor}`],
    ['+/-', `${standing.diff > 0 ? '+' : ''}${standing.diff}`],
    [
      results.unit === 'jam' ? 'JAMS W-L-T' : 'W-L-T',
      `${standing.won}-${standing.lost}-${standing.tied}`,
    ],
  ];
  const gap = 28;
  const sw = (SOCIAL_W - M * 2 - gap * 2) / 3;
  stats.forEach(([label, value], i) => {
    const x = M + i * (sw + gap);
    hardBox(ctx, x, 450, sw, 160, i === 0 ? C.orange : C.white);
    ctx.fillStyle = i === 0 ? C.white : C.muted;
    ctx.font = `700 22px ${MONO}`;
    ctx.fillText(label, x + 28, 498);
    ctx.fillStyle = i === 0 ? C.white : C.navy;
    fitText(ctx, value, x + 28, 580, sw - 56, 72, 36, '700', MONO);
  });

  // Periods played, or (jams format) the head-to-head against each opponent
  const tops = scrimTops(session.scrim);
  const jams = results.unit === 'jam';
  const rows = jams
    ? results.headToHead
        .filter((h) => h.teams.includes(team))
        .map((h) => {
          const me = h.teams.indexOf(team);
          return {
            label: `${h.bouts.length} jams`,
            top: null as TopColour | null,
            opp: h.teams[1 - me],
            mine: h.points[me],
            theirs: h.points[1 - me],
            result: h.leader === team ? 'W' : h.leader === null ? 'T' : 'L',
          };
        })
    : results.bouts
        .filter((p) => p.teams.includes(team))
        .map((p) => {
          const me = p.teams.indexOf(team);
          return {
            label: `P${p.n}`,
            top: topFor(tops, p, team) as TopColour | null,
            opp: p.teams[1 - me],
            mine: p.scores[me],
            theirs: p.scores[1 - me],
            result: p.winner === team ? 'W' : p.winner === null ? 'T' : 'L',
          };
        });
  let y = 690;
  ctx.fillStyle = C.navy;
  ctx.font = `700 24px ${MONO}`;
  ctx.fillText(jams ? 'HEAD TO HEAD · JAMS' : 'PERIODS', M, y);
  y += 24;
  // Long running orders shrink the rows so the roster still fits.
  const rowH = Math.min(74, Math.floor(420 / Math.max(1, rows.length)));
  const k = rowH / 74;
  rows.forEach((r, i) => {
    const top = y + i * rowH;
    ctx.fillStyle = i % 2 ? C.cream : C.white;
    ctx.fillRect(M, top, SOCIAL_W - M * 2, rowH);
    const mid = top + rowH / 2 + 11 * k;
    ctx.fillStyle = C.muted;
    ctx.font = `700 ${Math.round(26 * k)}px ${MONO}`;
    ctx.fillText(r.label, M + 24, mid);
    if (r.top !== null) {
      ctx.beginPath();
      ctx.arc(M + 112, top + rowH / 2, 13 * k, 0, Math.PI * 2);
      ctx.fillStyle = r.top.hex;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = C.navy;
      ctx.stroke();
    }
    ctx.fillStyle = C.navy;
    fitText(ctx, `vs ${name(r.opp)}`, M + 145, mid, 470, Math.round(34 * k), 16, '600', DISPLAY);
    ctx.textAlign = 'right';
    ctx.font = `700 ${Math.round(36 * k)}px ${MONO}`;
    ctx.fillText(`${r.mine} – ${r.theirs}`, SOCIAL_W - M - 100, mid);
    ctx.fillStyle = r.result === 'W' ? C.orange : C.muted;
    ctx.font = `700 ${Math.round(34 * k)}px ${DISPLAY}`;
    ctx.fillText(r.result, SOCIAL_W - M - 28, mid);
    ctx.textAlign = 'left';
  });
  ctx.strokeStyle = C.navy;
  ctx.lineWidth = 4;
  ctx.strokeRect(M, y, SOCIAL_W - M * 2, rowH * rows.length);
  y += rowH * rows.length + 70;

  // Roster
  const players = session.teams[team]?.players ?? [];
  const bottom = SOCIAL_H - 90;
  if (players.length && bottom - y > 80) {
    ctx.fillStyle = C.navy;
    ctx.font = `700 24px ${MONO}`;
    ctx.fillText(`ROSTER · ${players.length}`, M, y);
    y += 18;
    const cols = players.length > 8 ? 3 : 2;
    const rows = Math.ceil(players.length / cols);
    const lineH = Math.min(46, (bottom - y) / rows);
    const size = Math.max(14, Math.floor(lineH * 0.62));
    const colW = (SOCIAL_W - M * 2) / cols;
    players.forEach((pl, i) => {
      const col = Math.floor(i / rows);
      const row = i % rows;
      const x = M + col * colW;
      const ly = y + (row + 1) * lineH;
      ctx.fillStyle = C.orange;
      ctx.font = `700 ${size}px ${MONO}`;
      const num = pl.number || '–';
      ctx.fillText(num, x, ly);
      ctx.fillStyle = C.navy;
      const nx = x + size * 2.6;
      fitText(
        ctx,
        pl.name,
        nx,
        ly,
        colW - (nx - x) - 16,
        size,
        Math.max(12, size - 6),
        '500',
        DISPLAY,
      );
    });
  }

  footer(ctx);
}

export function drawPodiumCard(
  ctx: CanvasRenderingContext2D,
  session: Session,
  results: ScrimResults,
  date: string,
): void {
  const name = (t: TeamKey) => scrimTeamName(session, t);
  const M = 72;
  background(ctx);

  ctx.fillStyle = C.navy;
  ctx.fillRect(0, 0, SOCIAL_W, 300);
  ctx.fillStyle = C.lime;
  ctx.font = `700 30px ${MONO}`;
  ctx.fillText(`INTRASCRIM · ${date.toUpperCase()}`, M, 120);
  ctx.fillStyle = C.white;
  ctx.font = `700 120px ${DISPLAY}`;
  ctx.fillText('Results', M, 240);

  // Podium: 2nd, 1st, 3rd
  const s = results.standings;
  const order = s.length === 3 ? [s[1], s[0], s[2]] : s;
  const heights: Record<number, number> = { 1: 460, 2: 360, 3: 280 };
  const colors: Record<number, string> = { 1: C.lime, 2: C.white, 3: C.creamAlt };
  const gap = 24;
  const w = (SOCIAL_W - M * 2 - gap * 2) / 3;
  const base = 950;
  order.forEach((st, i) => {
    const x = M + i * (w + gap);
    const h = heights[st.rank] ?? 280;
    const top = base - h;
    hardBox(ctx, x, top, w, h + 8, colors[st.rank] ?? C.creamAlt);
    ctx.fillStyle = C.navy;
    ctx.textAlign = 'center';
    ctx.font = `700 64px ${DISPLAY}`;
    ctx.fillText(ordinal(st.rank), x + w / 2, top + 84);
    ctx.font = `700 52px ${MONO}`;
    ctx.fillText(`${st.pointsFor}`, x + w / 2, top + 156);
    ctx.font = `700 20px ${MONO}`;
    ctx.fillText('PTS', x + w / 2, top + 186);
    // team name above the block (fitText honours the centre alignment)
    fitLines(ctx, name(st.team), x + w / 2, top - 28, w, 40, 26, 'bottom');
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'left';

  // Head to head
  let y = 1030;
  ctx.fillStyle = C.navy;
  ctx.font = `700 24px ${MONO}`;
  ctx.fillText('HEAD TO HEAD', M, y);
  y += 22;
  const rowH = 72;
  results.headToHead.forEach((h, i) => {
    const top = y + i * rowH;
    ctx.fillStyle = i % 2 ? C.cream : C.white;
    ctx.fillRect(M, top, SOCIAL_W - M * 2, rowH);
    const mid = top + rowH / 2 + 12;
    const cx = SOCIAL_W / 2;
    ctx.fillStyle = C.navy;
    ctx.textAlign = 'center';
    ctx.font = `700 36px ${MONO}`;
    ctx.fillText(`${h.points[0]} – ${h.points[1]}`, cx, mid);
    ctx.textAlign = 'right';
    ctx.fillStyle = h.leader === h.teams[0] ? C.orange : C.navy;
    fitText(ctx, name(h.teams[0]), cx - 110, mid, cx - 110 - M - 24, 34, 20, '700', DISPLAY);
    ctx.textAlign = 'left';
    ctx.fillStyle = h.leader === h.teams[1] ? C.orange : C.navy;
    fitText(
      ctx,
      name(h.teams[1]),
      cx + 110,
      mid,
      SOCIAL_W - M - 24 - (cx + 110),
      34,
      20,
      '700',
      DISPLAY,
    );
  });
  ctx.strokeStyle = C.navy;
  ctx.lineWidth = 4;
  ctx.strokeRect(M, y, SOCIAL_W - M * 2, rowH * results.headToHead.length);

  footer(ctx);
}

// ── helpers ───────────────────────────────────────────────

export function background(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = C.cream;
  ctx.fillRect(0, 0, SOCIAL_W, SOCIAL_H);
}

export function footer(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = C.navy;
  ctx.fillRect(0, SOCIAL_H - 56, SOCIAL_W, 56);
  ctx.fillStyle = C.lime;
  ctx.font = `700 22px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText('TRACK SCORE', SOCIAL_W / 2, SOCIAL_H - 20);
  ctx.textAlign = 'left';
}

/** A filled box with the app's thick border and hard offset shadow. */
export function hardBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
): void {
  ctx.fillStyle = C.navy;
  ctx.fillRect(x + 10, y + 10, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.lineWidth = 5;
  ctx.strokeStyle = C.navy;
  ctx.strokeRect(x, y, w, h);
}

/** Draws text at (x, y) in the current alignment, shrinking from max to min size, then truncating, to fit width. */
export function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  max: number,
  min: number,
  weight: string,
  family: string,
): void {
  let size = max;
  ctx.font = `${weight} ${size}px ${family}`;
  while (size > min && ctx.measureText(text).width > width) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  ctx.fillText(truncate(ctx, text, width), x, y);
}

/**
 * Draws a name on one line if it fits at min size or larger, otherwise wraps it onto two lines.
 * `anchor` says whether y is the vertical middle of the block or the baseline of its last line.
 */
function fitLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  max: number,
  min: number,
  anchor: 'middle' | 'bottom',
): void {
  const set = (size: number) => (ctx.font = `700 ${size}px ${DISPLAY}`);
  const fits = (t: string) => ctx.measureText(t).width <= width;
  for (let size = max; size >= min; size -= 2) {
    set(size);
    if (fits(text)) {
      ctx.fillText(text, x, anchor === 'middle' ? y + size * 0.35 : y);
      return;
    }
  }
  // Two lines: pick the word break that best balances the lines, then the largest size that fits.
  const words = text.split(/\s+/);
  let lines = [text, ''];
  let best = Infinity;
  set(min);
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const longest = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
    if (longest < best) {
      best = longest;
      lines = [a, b];
    }
  }
  let size = Math.round(max * 0.6);
  for (; size > min; size -= 2) {
    set(size);
    if (fits(lines[0]) && fits(lines[1])) break;
  }
  set(size);
  const lh = size * 1.05;
  const first = anchor === 'middle' ? y - lh / 2 + size * 0.35 : y - lh;
  ctx.fillText(truncate(ctx, lines[0], width), x, first);
  ctx.fillText(truncate(ctx, lines[1], width), x, first + lh);
}

function truncate(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > width) t = t.slice(0, -1);
  return t + '…';
}

export function newCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = SOCIAL_W;
  c.height = SOCIAL_H;
  return c;
}

async function toImage(
  canvas: HTMLCanvasElement,
  key: string,
  title: string,
  filename: string,
): Promise<SocialImage> {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not render image'))),
      'image/png',
    ),
  );
  return { key, title, filename, blob, url: URL.createObjectURL(blob) };
}

export async function loadFonts(): Promise<void> {
  if (!('fonts' in document)) return;
  await Promise.all(
    [
      '700 40px "Space Grotesk"',
      '600 40px "Space Grotesk"',
      '500 40px "Space Grotesk"',
      '700 40px "JetBrains Mono"',
    ].map((f) => document.fonts.load(f).catch(() => [])),
  );
}

export function sessionDate(session: Session): string {
  const d = session.createdAt?.toDate?.() ?? new Date();
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'team'
  );
}
