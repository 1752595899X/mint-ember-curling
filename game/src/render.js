// Rendering: a top-down sheet with pebbled ice, painted house rings, granite
// stones with coloured handles, brush trails, snow spray and a scoreboard
// HUD that always shows the end, the hammer and the score.

import {
  W, H, SHEET, STONE_R, TEAMS, FONT, STONES_PER_END, DIFFICULTIES,
  MATCH_LENGTHS,
} from './config.js';
import { distToButton, scoreEnd } from './physics.js';

// Clickable regions, shared with main.js hit-testing (stage coordinates).
export const HANDLE_BUTTONS = [
  { spin: -1, x: 545, y: H - 66, w: 118, h: 30 },
  { spin: 1, x: 675, y: H - 66, w: 118, h: 30 },
];
export const SWEEP_BUTTON = { x: 1072, y: H - 100, w: 150, h: 62 };
export const TITLE_DIFFICULTY = Object.keys(DIFFICULTIES).map((key, i) => ({
  key,
  x: W / 2 - 264 + i * 184,
  y: 446,
  w: 168,
  h: 36,
}));
export const TITLE_LENGTH = Object.keys(MATCH_LENGTHS).map((key, i) => ({
  key,
  x: W / 2 - 186 + i * 192,
  y: 512,
  w: 180,
  h: 34,
}));

// Deterministic pebble speckle so the ice looks the same every frame.
const pebbles = [];
{
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let i = 0; i < 2600; i++) {
    pebbles.push({
      x: SHEET.left + rnd() * (SHEET.right - SHEET.left),
      y: SHEET.top + rnd() * (SHEET.bottom - SHEET.top),
      r: 0.6 + rnd() * 1.7,
      a: 0.05 + rnd() * 0.16,
    });
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBackdrop(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b1626');
  g.addColorStop(0.55, '#0e1e33');
  g.addColorStop(1, '#081120');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Faint arena glow behind the sheet.
  const glow = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, 780);
  glow.addColorStop(0, 'rgba(90,160,220,0.20)');
  glow.addColorStop(1, 'rgba(90,160,220,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
}

export function drawSheet(ctx) {
  const { left, right, top, bottom, centreY, teeX, houseR } = SHEET;

  // Boards and shadow.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 14;
  roundRect(ctx, left - 16, top - 16, right - left + 32, bottom - top + 32, 26);
  ctx.fillStyle = '#123a5e';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, left - 16, top - 16, right - left + 32, bottom - top + 32, 26);
  ctx.strokeStyle = 'rgba(140,200,245,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Ice.
  const ice = ctx.createLinearGradient(left, top, right, bottom);
  ice.addColorStop(0, '#dceefb');
  ice.addColorStop(0.45, '#cfe7f8');
  ice.addColorStop(1, '#e6f3fd');
  roundRect(ctx, left, top, right - left, bottom - top, 18);
  ctx.fillStyle = ice;
  ctx.fill();

  ctx.save();
  roundRect(ctx, left, top, right - left, bottom - top, 18);
  ctx.clip();

  // Long skating sheen bands.
  for (let i = 0; i < 7; i++) {
    const y = top + 34 + i * 62;
    const band = ctx.createLinearGradient(left, y, right, y + 30);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.5, 'rgba(255,255,255,0.20)');
    band.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = band;
    ctx.fillRect(left, y, right - left, 30);
  }

  // Pebble.
  for (const p of pebbles) {
    ctx.fillStyle = `rgba(255,255,255,${p.a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // The far house at the delivery end, painted fainter under the ice.
  for (const [r, colour] of [
    [houseR, 'rgba(43,108,176,0.20)'],
    [houseR * 0.67, 'rgba(255,255,255,0.35)'],
    [houseR * 0.36, 'rgba(214,69,80,0.20)'],
    [houseR * 0.14, 'rgba(255,255,255,0.4)'],
  ]) {
    ctx.beginPath();
    ctx.arc(258, centreY, r, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  }

  // Free guard zone: hog line to tee line, house excluded. Guards here
  // are protected for the first five stones of an end (no-tick on the
  // centre line), so the ice itself shows where the rule lives.
  ctx.fillStyle = 'rgba(255,176,32,0.13)';
  ctx.fillRect(SHEET.hogX, top, teeX - SHEET.hogX, bottom - top);
  ctx.fillStyle = 'rgba(160,105,10,0.55)';
  ctx.font = `700 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('FREE GUARD ZONE', (SHEET.hogX + teeX) / 2, top + 30);

  // House rings: 12, 8, 4 foot and the button.
  const rings = [
    [houseR, '#2b6cb0'],
    [houseR * 0.67, '#f4f9fd'],
    [houseR * 0.36, '#d64550'],
    [houseR * 0.14, '#f4f9fd'],
  ];
  for (const [r, colour] of rings) {
    ctx.beginPath();
    ctx.arc(teeX, centreY, r, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(teeX, centreY, houseR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(20,60,100,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Lines: centre, tee, hog, back, and the hack.
  ctx.strokeStyle = 'rgba(43,108,176,0.55)';
  ctx.lineWidth = 2;
  line(ctx, left + 24, centreY, right - 24, centreY);
  line(ctx, teeX, top + 18, teeX, bottom - 18);
  ctx.strokeStyle = 'rgba(214,69,80,0.75)';
  ctx.lineWidth = 4;
  line(ctx, SHEET.hogX, top + 10, SHEET.hogX, bottom - 10);
  ctx.strokeStyle = 'rgba(43,108,176,0.7)';
  line(ctx, SHEET.backX, top + 10, SHEET.backX, bottom - 10);

  // Hack footholds.
  ctx.fillStyle = '#31597e';
  roundRect(ctx, SHEET.hackX - 26, centreY - 30, 16, 60, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(49,89,126,0.9)';
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('HACK', SHEET.hackX - 18, centreY + 52);
  ctx.fillStyle = 'rgba(160,40,50,0.85)';
  ctx.fillText('HOG LINE', SHEET.hogX, top + 30);
  ctx.fillStyle = 'rgba(43,108,176,0.9)';
  ctx.fillText('BACK LINE', SHEET.backX, bottom - 18);

  ctx.restore();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

// Fading polished streaks the brushes leave on the ice.
export function drawBrushTrails(ctx, trails) {
  for (const t of trails) {
    const age = t.age;
    if (age > 6) continue;
    const alpha = 0.34 * (1 - age / 6);
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle);
    const g = ctx.createLinearGradient(-46, 0, 46, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    roundRect(ctx, -46, -15, 92, 30, 15);
    ctx.fill();
    // Brush bristle lines.
    ctx.strokeStyle = `rgba(120,180,225,${alpha * 0.8})`;
    ctx.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      line(ctx, -40, i * 6, 40, i * 6);
    }
    ctx.restore();
  }
}

export function drawStone(ctx, s, opts = {}) {
  const team = TEAMS[s.team];
  ctx.save();
  ctx.translate(s.x, s.y);

  // Shadow.
  ctx.beginPath();
  ctx.ellipse(3, 6, STONE_R + 2, STONE_R - 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15,45,75,0.30)';
  ctx.fill();

  if (opts.glow) {
    ctx.beginPath();
    ctx.arc(0, 0, STONE_R + 9, 0, Math.PI * 2);
    ctx.fillStyle = team.glow;
    ctx.fill();
  }

  // Granite body.
  const body = ctx.createRadialGradient(-6, -7, 3, 0, 0, STONE_R + 2);
  body.addColorStop(0, '#fdfefe');
  body.addColorStop(0.55, '#cfd9e2');
  body.addColorStop(1, '#8fa3b5');
  ctx.beginPath();
  ctx.arc(0, 0, STONE_R, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,85,110,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Striking band.
  ctx.beginPath();
  ctx.arc(0, 0, STONE_R - 4.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(90,115,140,0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Handle: coloured grip on a gooseneck, rotated by the stone's spin.
  ctx.rotate(s.angle);
  ctx.beginPath();
  ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
  ctx.fillStyle = team.handleDark;
  ctx.fill();
  const grip = ctx.createLinearGradient(-11, 0, 11, 0);
  grip.addColorStop(0, team.handleDark);
  grip.addColorStop(0.5, team.handle);
  grip.addColorStop(1, team.handleDark);
  roundRect(ctx, -11.5, -4.6, 23, 9.2, 4.6);
  ctx.fillStyle = grip;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();

  ctx.restore();

  if (opts.counting) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(s.x, s.y, STONE_R + 6 + Math.sin((opts.time || 0) * 5) * 1.6, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.stroke();
    ctx.restore();
  }
}

// The two sweepers skating beside the delivered stone, brushes down.
export function drawSweepers(ctx, stone, time, active) {
  if (!stone) return;
  const sp = Math.hypot(stone.vx, stone.vy);
  if (sp < 25) return;
  const ux = stone.vx / sp;
  const uy = stone.vy / sp;
  const px = -uy;
  const py = ux;
  for (const side of [-1, 1]) {
    const bob = Math.sin(time * 16 + side * 2) * (active ? 5 : 2);
    const bx = stone.x + ux * (STONE_R + 30) + px * side * 26;
    const by = stone.y + uy * (STONE_R + 30) + py * side * 26;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(Math.atan2(uy, ux));
    // Brush head sweeping side to side.
    ctx.save();
    ctx.translate(0, bob);
    roundRect(ctx, -6, -20, 12, 40, 5);
    ctx.fillStyle = active ? '#ffb020' : '#8aa6bd';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.stroke();
    ctx.restore();
    // Handle back to the sweeper's hands.
    ctx.strokeStyle = 'rgba(70,50,30,0.85)';
    ctx.lineWidth = 4;
    line(ctx, 0, bob * 0.6, -34, side * 12);
    // Skater: simple top-down body with team colours.
    ctx.beginPath();
    ctx.ellipse(-44, side * 14, 15, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[stone.team].handleDark;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-50, side * 14, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#f2c9a0';
    ctx.fill();
    ctx.restore();
  }
}

export function drawSpray(ctx, particles) {
  for (const p of particles) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life)) * 0.9;
    ctx.fillStyle = p.colour || '#ffffff';
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Expanding shockwave rings where stones collide.
export function drawRings(ctx, rings) {
  for (const r of rings) {
    ctx.beginPath();
    ctx.arc(r.x, r.y, 8 + r.age * 130, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,235,180,${Math.max(0, 0.75 - r.age * 1.8)})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

// Fading motion trail behind a sliding stone, in its team colour.
export function drawStoneTrail(ctx, stone) {
  if (!stone.trail || stone.trail.length < 2) return;
  const team = TEAMS[stone.team];
  stone.trail.forEach((pt, i) => {
    const t = i / stone.trail.length;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, STONE_R * 0.72 * t, 0, Math.PI * 2);
    ctx.globalAlpha = 0.10 * t;
    ctx.fillStyle = team.handle;
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

// Confetti over the end card when Mint scores.
export function drawConfetti(ctx, confetti) {
  for (const c of confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
    ctx.fillStyle = c.colour;
    ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// Aim guide: the dotted path is a real physics simulation of this exact
// throw (curl, friction, first contact), ending in a ghost ring where the
// stone would rest. What you see is what the ice will do.
export function drawAim(ctx, preview, teamId) {
  if (!preview) return;
  const team = TEAMS[teamId];
  ctx.save();
  const path = preview.path;
  for (let i = 2; i < path.length; i += 2) {
    const t = i / path.length;
    ctx.beginPath();
    ctx.arc(path[i].x, path[i].y, 3.6 - t * 1.6, 0, Math.PI * 2);
    ctx.globalAlpha = 0.9 - t * 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (preview.contact) {
    const { x, y } = preview.contact;
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 9, y - 9);
    ctx.lineTo(x + 9, y + 9);
    ctx.moveTo(x + 9, y - 9);
    ctx.lineTo(x - 9, y + 9);
    ctx.stroke();
  }
  if (preview.violation) {
    // The guide itself calls the foul before you throw it.
    const label =
      preview.violation.type === 'fgz'
        ? '⚠ FREE GUARD ZONE — stone removed, guards restored'
        : '⚠ NO-TICK — centre guard protected, sheet restored';
    ctx.font = `800 17px ${FONT}`;
    const w = ctx.measureText(label).width + 32;
    roundRect(ctx, W / 2 - w / 2, SHEET.top + 44, w, 34, 17);
    ctx.fillStyle = 'rgba(120,20,20,0.92)';
    ctx.fill();
    ctx.strokeStyle = '#ff8a7a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(label, W / 2, SHEET.top + 67);
  }
  const rest = preview.delivered;
  if (rest && !rest.removed) {
    ctx.beginPath();
    ctx.arc(rest.x, rest.y, STONE_R, 0, Math.PI * 2);
    ctx.strokeStyle = team.handle;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(rest.x, rest.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = team.handle;
    ctx.fill();
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = 'rgba(8,22,40,0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(130,195,245,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function hammerIcon(ctx, x, y, colour) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = colour;
  roundRect(ctx, -3, -4, 6, 22, 3);
  ctx.fill();
  roundRect(ctx, -11, -13, 22, 10, 3);
  ctx.fill();
  ctx.restore();
}

// Top scoreboard: title, end, hammer, score, stones left, message line.
export function drawHud(ctx, state) {
  panel(ctx, 36, 22, W - 72, 92);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#eaf6ff';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText('Mint & Ember Curling', 60, 62);
  ctx.font = `600 16px ${FONT}`;
  ctx.fillStyle = 'rgba(190,225,250,0.85)';
  ctx.fillText(state.message, 60, 92);

  // End and hammer in the middle.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText(
    state.end > state.totalEnds
      ? `EXTRA END ${state.end - state.totalEnds}`
      : `END ${state.end} / ${state.totalEnds}`,
    W / 2,
    58,
  );
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = 'rgba(220,240,255,0.9)';
  const hammerTeam = TEAMS[state.hammer];
  ctx.fillText(`${hammerTeam.name} has the hammer`, W / 2 + 16, 88);
  hammerIcon(ctx, W / 2 - 108, 80, hammerTeam.handle);

  // Team scores on the right.
  const drawTeam = (team, score, stonesLeft, x) => {
    ctx.textAlign = 'left';
    ctx.beginPath();
    ctx.arc(x + 12, 48, 11, 0, Math.PI * 2);
    ctx.fillStyle = team.handle;
    ctx.fill();
    ctx.fillStyle = '#eaf6ff';
    ctx.font = `700 21px ${FONT}`;
    ctx.fillText(team.name, x + 32, 56);
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(String(score), x + 118, 58);
    // Stones remaining as pips.
    for (let i = 0; i < STONES_PER_END; i++) {
      ctx.beginPath();
      ctx.arc(x + 12 + i * 22, 88, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = i < stonesLeft ? team.handle : 'rgba(255,255,255,0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  };
  drawTeam(TEAMS[0], state.score[0], state.stonesLeft[0], 872);
  drawTeam(TEAMS[1], state.score[1], state.stonesLeft[1], 1062);

  // Live projection: who would score if the end stopped right now.
  const live = scoreEnd(state.stones);
  if (live.team >= 0 && state.phase !== 'endCard' && state.phase !== 'matchOver') {
    const team = TEAMS[live.team];
    const label = `${team.name} counting ${live.points}`;
    ctx.font = `800 16px ${FONT}`;
    const w = ctx.measureText(label).width + 44;
    roundRect(ctx, W / 2 - w / 2, 118, w, 30, 15);
    ctx.fillStyle = 'rgba(8,22,40,0.88)';
    ctx.fill();
    ctx.strokeStyle = team.handle;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W / 2 - w / 2 + 18, 133, 7, 0, Math.PI * 2);
    ctx.fillStyle = team.handle;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(label, W / 2 - w / 2 + 32, 139);
  }
}

// Bottom control strip: power meter, handle choice and key hints.
export function drawControls(ctx, state) {
  panel(ctx, 36, H - 108, W - 72, 86);
  const y = H - 108;

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(220,240,255,0.92)';
  ctx.font = `700 16px ${FONT}`;
  ctx.fillText('WEIGHT', 60, y + 32);

  // Power bar with draw / take-out zones.
  const bx = 60;
  const bw = 430;
  const by = y + 44;
  roundRect(ctx, bx, by, bw, 20, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  const zones = [
    [0, 0.34, 'rgba(90,180,255,0.35)'],
    [0.34, 0.72, 'rgba(60,220,170,0.40)'],
    [0.72, 1, 'rgba(255,110,70,0.45)'],
  ];
  for (const [a, b, colour] of zones) {
    ctx.save();
    roundRect(ctx, bx, by, bw, 20, 10);
    ctx.clip();
    ctx.fillStyle = colour;
    ctx.fillRect(bx + bw * a, by, bw * (b - a), 20);
    ctx.restore();
  }
  if (state.power01 > 0) {
    roundRect(ctx, bx, by, Math.max(18, bw * state.power01), 20, 10);
    const pg = ctx.createLinearGradient(bx, by, bx + bw, by);
    pg.addColorStop(0, '#35d0ba');
    pg.addColorStop(0.65, '#ffd94d');
    pg.addColorStop(1, '#ff6b4a');
    ctx.fillStyle = pg;
    ctx.fill();
  }
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = 'rgba(220,240,255,0.8)';
  ctx.fillText('GUARD', bx + 8, by + 38);
  ctx.fillText('DRAW', bx + bw * 0.5 - 16, by + 38);
  ctx.fillText('TAKE-OUT', bx + bw - 62, by + 38);

  // Handle / curl choice.
  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = 'rgba(220,240,255,0.92)';
  ctx.fillText('HANDLE', 545, y + 32);
  const handleBtn = (x, label, active) => {
    roundRect(ctx, x, y + 42, 118, 30, 9);
    ctx.fillStyle = active ? '#ffd94d' : 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.fillStyle = active ? '#233044' : 'rgba(230,245,255,0.9)';
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x + 59, y + 62);
    ctx.textAlign = 'left';
  };
  HANDLE_BUTTONS.forEach((b, i) =>
    handleBtn(b.x, i === 0 ? 'Q  ↩ curl' : 'E  curl ↪', state.spin === b.spin),
  );

  // Shot call + hints.
  ctx.fillStyle = '#ffd94d';
  ctx.font = `800 19px ${FONT}`;
  ctx.fillText(state.shotLabel, 845, y + 36);
  ctx.fillStyle = 'rgba(210,235,255,0.85)';
  ctx.font = `600 14.5px ${FONT}`;
  ctx.fillText(state.hint, 845, y + 62);

  // Sweep stamina: brushing hard drains it, resting refills it. The big
  // button is the touch target; S / SHIFT does the same on a keyboard.
  if (state.phase === 'sliding') {
    const b = SWEEP_BUTTON;
    roundRect(ctx, b.x, b.y, b.w, b.h, 14);
    ctx.fillStyle = state.sweeping ? '#ffd94d' : 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,77,0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = state.sweeping ? '#233044' : '#ffe9a8';
    ctx.font = `900 21px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SWEEP!', b.x + b.w / 2, b.y + 30);
    roundRect(ctx, b.x + 14, b.y + 40, b.w - 28, 10, 5);
    ctx.fillStyle = 'rgba(10,25,45,0.55)';
    ctx.fill();
    roundRect(ctx, b.x + 14, b.y + 40, Math.max(8, (b.w - 28) * state.sweepEnergy), 10, 5);
    ctx.fillStyle = state.sweepEnergy > 0.3 ? '#35d0ba' : '#ff6b4a';
    ctx.fill();
    ctx.textAlign = 'left';
  }
}

export function drawTitle(ctx, state) {
  drawBackdrop(ctx);
  drawSheet(ctx);
  // A dressed house behind the title card.
  for (const s of state.stones) drawStone(ctx, s);
  drawBrushTrails(ctx, state.trails);

  ctx.fillStyle = 'rgba(5,14,28,0.55)';
  ctx.fillRect(0, 0, W, H);

  panel(ctx, W / 2 - 360, 78, 720, 566);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7ef0d8';
  ctx.font = `800 25px ${FONT}`;
  ctx.fillText('M I N T   &   E M B E R', W / 2, 156);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 80px ${FONT}`;
  ctx.fillText('CURLING', W / 2, 234);
  ctx.font = `600 20px ${FONT}`;
  ctx.fillStyle = 'rgba(215,238,255,0.92)';
  ctx.fillText('Real four-player curling: eight stones a side, lead to skip,', W / 2, 276);
  ctx.fillText('free guards, no-tick, hammer tactics — sweep your stone home.', W / 2, 304);

  const lines = [
    'Mouse aims — the dotted line is a true simulation of the throw',
    'Hold mouse or SPACE for weight · Q / E curl · S sweeps (watch stamina)',
    'Touch works too: drag to aim, hold to charge, tap SWEEP to brush.',
  ];
  ctx.font = `600 17px ${FONT}`;
  ctx.fillStyle = 'rgba(190,225,250,0.9)';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 342 + i * 27));

  ctx.font = `700 14px ${FONT}`;
  ctx.fillStyle = 'rgba(190,225,250,0.75)';
  ctx.fillText('EMBER SKIP DIFFICULTY  (keys 1 · 2 · 3)', W / 2, 436);
  for (const b of TITLE_DIFFICULTY) {
    const active = state.difficulty === b.key;
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fillStyle = active ? '#19c2a6' : 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = active ? '#7ef0d8' : 'rgba(160,210,245,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = active ? '#06231d' : 'rgba(230,245,255,0.92)';
    ctx.font = `800 17px ${FONT}`;
    ctx.fillText(DIFFICULTIES[b.key].label, b.x + b.w / 2, b.y + 24);
  }

  ctx.font = `700 14px ${FONT}`;
  ctx.fillStyle = 'rgba(190,225,250,0.75)';
  ctx.fillText('MATCH LENGTH  (keys 4 · 5)', W / 2, 502);
  for (const b of TITLE_LENGTH) {
    const active = state.matchLength === b.key;
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fillStyle = active ? '#ffd94d' : 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffe9a8' : 'rgba(160,210,245,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = active ? '#233044' : 'rgba(230,245,255,0.92)';
    ctx.font = `800 16px ${FONT}`;
    ctx.fillText(MATCH_LENGTHS[b.key].label, b.x + b.w / 2, b.y + 23);
  }

  const pulse = 0.75 + Math.sin(state.time * 3.2) * 0.25;
  roundRect(ctx, W / 2 - 150, 562, 300, 50, 16);
  ctx.fillStyle = `rgba(255,217,77,${pulse})`;
  ctx.fill();
  ctx.fillStyle = '#233044';
  ctx.font = `900 23px ${FONT}`;
  ctx.fillText('CLICK TO PLAY', W / 2, 595);
}

export function drawEndCard(ctx, state) {
  ctx.fillStyle = 'rgba(5,14,28,0.45)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 330, 168, 660, 384);
  ctx.textAlign = 'center';

  const { lastEnd } = state;
  ctx.fillStyle = '#ffd94d';
  ctx.font = `800 24px ${FONT}`;
  ctx.fillText(
    state.phase === 'matchOver'
      ? 'FINAL SCORE'
      : state.end > state.totalEnds
        ? `EXTRA END ${state.end - state.totalEnds} COMPLETE`
        : `END ${state.end} COMPLETE`,
    W / 2,
    228,
  );

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 44px ${FONT}`;
  const headline =
    state.phase === 'matchOver'
      ? state.score[0] === state.score[1]
        ? 'A dead heat!'
        : `${TEAMS[state.score[0] > state.score[1] ? 0 : 1].name} wins the match`
      : lastEnd.team === -1
        ? 'Blank end — no score'
        : `${TEAMS[lastEnd.team].name} scores ${lastEnd.points}`;
  ctx.fillText(headline, W / 2, 282);
  if (state.lastEndInfo) {
    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(state.lastEndInfo, W / 2, 312);
  }

  // End-by-end scoreboard.
  const cols = Math.max(state.totalEnds, state.endScores.length);
  const tw = 560;
  const tx = W / 2 - tw / 2;
  const ty = 344;
  const cw = tw / (cols + 2);
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = 'rgba(190,225,250,0.9)';
  ctx.fillText('', tx + cw / 2, ty);
  for (let e = 0; e < cols; e++) ctx.fillText(String(e + 1), tx + cw * (e + 1.5), ty);
  ctx.fillText('TOTAL', tx + cw * (cols + 1.5), ty);
  for (let team = 0; team < 2; team++) {
    const ry = ty + 36 + team * 38;
    ctx.fillStyle = TEAMS[team].text;
    ctx.font = `800 18px ${FONT}`;
    ctx.fillText(TEAMS[team].name, tx + cw / 2, ry);
    ctx.fillStyle = '#ffffff';
    for (let e = 0; e < cols; e++) {
      const v = state.endScores[e] ? state.endScores[e][team] : null;
      ctx.fillText(v === null ? '·' : String(v), tx + cw * (e + 1.5), ry);
    }
    ctx.font = `900 22px ${FONT}`;
    ctx.fillText(String(state.score[team]), tx + cw * (cols + 1.5), ry);
  }

  ctx.font = `700 18px ${FONT}`;
  ctx.fillStyle = 'rgba(230,245,255,0.95)';
  ctx.fillText(
    state.phase === 'matchOver'
      ? 'Click or press SPACE to play again'
      : state.nextIsExtra
        ? `Tied — click for the extra end. ${TEAMS[state.hammer].name} has the hammer.`
        : `Click or press SPACE — ${TEAMS[state.hammer].name} has the hammer in end ${state.end + 1}`,
    W / 2,
    508,
  );
}

export function houseSummary(stones) {
  const live = stones.filter((s) => !s.removed && distToButton(s) <= SHEET.houseR + STONE_R);
  if (!live.length) return 'House is empty';
  const best = [...live].sort((a, b) => distToButton(a) - distToButton(b))[0];
  return `${TEAMS[best.team].name} sits shot`;
}
