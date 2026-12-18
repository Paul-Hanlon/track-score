import * as QRCodeModule from 'qrcode';
import { Matchup, Session } from '../models/session.model';
import {
  SCRIM_LETTERS,
  SCRIM_SCHEDULE,
  SCRIM_TEAMS,
  jamCycleTurns,
  jamsPerTurn,
  periodMatchup,
  offTeam,
  scrimFormat,
  scrimTeamName,
  scrimTops,
  topColour,
  topFor,
  turnLabel,
} from './scrim';
import {
  C,
  DISPLAY,
  MONO,
  SOCIAL_W,
  background,
  fitText,
  footer,
  hardBox,
  loadFonts,
  newCanvas,
  sessionDate,
} from './scrim-socials';

/** The link players open (or scan) to join: home with the room code filled in. */
export function inviteUrl(roomCode: string, origin = location.origin): string {
  return `${origin}/home?code=${roomCode}`;
}

type QRLib = typeof import('qrcode');

/** qrcode is CommonJS: depending on the bundler its functions sit on the module or on `default`. */
function qrLib(): QRLib {
  const mod = QRCodeModule as QRLib & { default?: QRLib };
  return typeof mod.toDataURL === 'function' ? mod : mod.default!;
}

/** A PNG data URL of a QR code for the link, dark on white. */
export async function qrDataUrl(text: string, width = 480): Promise<string> {
  return qrLib().toDataURL(text, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: C.navy, light: '#ffffff' },
  });
}

/** One line of the poster's running order. */
export interface PosterRow {
  label: string;
  time: string;
  m: Matchup;
}

/** The rows the poster lists: each period, or one rotation of jam turns. */
export function posterRows(session: Session): PosterRow[] {
  const scrim = session.scrim;
  if (!scrim) return [];
  if (scrimFormat(scrim) === 'jams') {
    const perTurn = jamsPerTurn(scrim);
    return SCRIM_SCHEDULE.slice(0, jamCycleTurns(scrim)).map((m, i) => ({
      label: turnLabel(i + 1, perTurn),
      time: '',
      m,
    }));
  }
  return scrim.periods.map((p, i) => ({
    label: `P${i + 1}`,
    time: p.start ?? '',
    m: periodMatchup(p),
  }));
}

/** "6 periods · off team keeps score", or the jam version. */
export function posterTitle(session: Session): string {
  const scrim = session.scrim;
  if (!scrim) return '';
  const n = scrim.periods.length;
  const periods = `${n} period${n === 1 ? '' : 's'}`;
  if (scrimFormat(scrim) === 'periods') return `${periods} · off team keeps score`;
  const k = jamsPerTurn(scrim);
  return `${periods} · teams rotate every ${k === 1 ? 'jam' : `${k} jams`}`;
}

/** Identity colours for the team blocks when teams swap two tops and so have none of their own. */
const BRAND = [
  { hex: '#ff5a1f', ink: '#ffffff' },
  { hex: '#c7ff3f', ink: '#0b1026' },
  { hex: '#0b1026', ink: '#ffffff' },
];

/** A team block's colours: its own top with 3 tops, else a fixed brand colour. */
export function teamBlockColours(session: Session, index: number): { hex: string; ink: string } {
  const tops = scrimTops(session.scrim);
  if (tops.count === 3) {
    const top = topColour(tops.colours[index]);
    return { hex: top.hex, ink: top.ink };
  }
  return BRAND[index];
}

/** Draws the shareable invite poster: teams, running order and a QR code to join. */
export async function drawInvitePoster(session: Session, qr: string): Promise<Blob> {
  await loadFonts();
  const qrImg = await loadImage(qr);
  const canvas = newCanvas();
  const ctx = canvas.getContext('2d')!;
  const scrim = session.scrim!;
  const tops = scrimTops(scrim);
  const name = (i: number) => scrimTeamName(session, SCRIM_TEAMS[i]);

  background(ctx);
  ctx.fillStyle = C.navy;
  ctx.fillRect(0, 0, SOCIAL_W, 290);
  ctx.fillStyle = C.lime;
  ctx.font = `700 30px ${MONO}`;
  ctx.fillText(`SCRIM · ${sessionDate(session).toUpperCase()}`, 60, 90);
  ctx.fillStyle = C.white;
  ctx.font = `700 96px ${DISPLAY}`;
  ctx.fillText('3-team scrim', 60, 190);
  ctx.fillStyle = C.lime;
  fitText(ctx, posterTitle(session), 60, 250, SOCIAL_W - 120, 38, 26, '500', DISPLAY);

  // Team blocks
  const bw = 300;
  const gap = (SOCIAL_W - 120 - bw * 3) / 2;
  SCRIM_TEAMS.forEach((t, i) => {
    const x = 60 + i * (bw + gap);
    const col = teamBlockColours(session, i);
    hardBox(ctx, x, 330, bw, 150, col.hex);
    ctx.fillStyle = col.ink;
    ctx.font = `700 26px ${MONO}`;
    ctx.fillText(`TEAM ${SCRIM_LETTERS[t]}`, x + 24, 375);
    fitText(ctx, name(i), x + 24, 440, bw - 48, 44, 26, '700', DISPLAY);
  });

  // Running order
  const rows = posterRows(session);
  const top = 530;
  const rh = Math.min(88, 420 / Math.max(rows.length, 1));
  ctx.fillStyle = C.muted;
  ctx.font = `700 24px ${MONO}`;
  ctx.fillText(scrimFormat(scrim) === 'jams' ? 'JAM ROTATION' : 'RUNNING ORDER', 60, top);
  rows.forEach((r, i) => {
    const y = top + 30 + i * rh + rh * 0.62;
    if (i % 2 === 0) {
      ctx.fillStyle = C.creamAlt;
      ctx.fillRect(60, top + 30 + i * rh, SOCIAL_W - 120, rh);
    }
    const size = Math.min(34, rh * 0.48);
    ctx.fillStyle = C.navy;
    ctx.font = `700 ${size}px ${MONO}`;
    ctx.fillText(r.label, 80, y);
    ctx.fillStyle = C.muted;
    ctx.fillText(r.time, 230, y);
    let x = 380;
    r.m.teams.forEach((t, k) => {
      const topC = topFor(tops, r.m, t);
      ctx.beginPath();
      ctx.arc(x + size * 0.4, y - size * 0.35, size * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = topC.hex;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = C.navy;
      ctx.stroke();
      ctx.fillStyle = C.navy;
      ctx.font = `700 ${size}px ${DISPLAY}`;
      const label = name(SCRIM_TEAMS.indexOf(t));
      const w = Math.min(ctx.measureText(label).width, 200);
      fitText(ctx, label, x + size, y, 200, size, 16, '700', DISPLAY);
      x += size + w + 16;
      if (k === 0) {
        ctx.fillStyle = C.muted;
        ctx.fillText('v', x, y);
        x += size + 6;
      }
    });
    ctx.fillStyle = C.orange;
    ctx.font = `700 ${size * 0.8}px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${SCRIM_LETTERS[offTeam(r.m)]} SCORES`, SOCIAL_W - 80, y);
    ctx.textAlign = 'left';
  });

  // Join block
  const jy = 1010;
  hardBox(ctx, 60, jy, SOCIAL_W - 130, 260, C.navy);
  ctx.drawImage(qrImg, 85, jy + 25, 210, 210);
  ctx.fillStyle = C.lime;
  ctx.font = `700 28px ${MONO}`;
  ctx.fillText('SCAN TO JOIN', 330, jy + 75);
  ctx.fillStyle = C.white;
  ctx.font = `700 96px ${MONO}`;
  ctx.fillText(session.roomCode, 330, jy + 175);
  ctx.fillStyle = C.border;
  ctx.font = `500 24px ${DISPLAY}`;
  ctx.fillText(`or enter the code at ${location.host}`, 330, jy + 220);
  footer(ctx);

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not render image'))),
      'image/png',
    ),
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load QR code'));
    img.src = src;
  });
}
