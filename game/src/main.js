// Mint & Ember Curling — game flow.
// Real four-player curling: eight stones a side (lead, second, third,
// skip), free-guard-zone and no-tick protection for five stones, hammer
// tactics, extra ends when tied. You skip Mint against the Ember AI.
// Aim with the mouse, hold for weight, release to throw, sweep with S.
// Phases: title -> aim -> charge -> sliding -> (aiAim -> sliding) ->
// endCard -> aim ... -> matchOver.

import {
  W, H, SHEET, TEAMS, MIN_SPEED, MAX_SPEED, STONES_PER_END, TOTAL_ENDS,
  MATCH_LENGTHS, roleForStone,
} from './config.js';
import {
  makeStone, stepPhysics, retireStones, scoreEnd, anyMoving, speedOf,
  simulateThrow, distToButton, snapshotStones, applyGuardRules,
  hammerAfterEnd, classifyEnd, matchStateAfterEnd,
} from './physics.js';
import { planAiShot } from './ai.js';
import {
  drawBackdrop, drawSheet, drawBrushTrails, drawStone, drawSweepers,
  drawSpray, drawAim, drawHud, drawControls, drawTitle, drawEndCard,
  houseSummary, drawRings, drawStoneTrail, drawConfetti,
  HANDLE_BUTTONS, SWEEP_BUTTON, TITLE_DIFFICULTY, TITLE_LENGTH,
} from './render.js';
import {
  unlockAudio, setSlide, clack, release, chime, toggleMute,
  zoneTick, buttonDing, cheer,
} from './sound.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const state = {
  phase: 'title',
  time: 0,
  end: 1,
  hammer: 1, // Ember starts with last stone; loser of an end takes it next.
  score: [0, 0],
  endScores: [],
  stonesLeft: [STONES_PER_END, STONES_PER_END],
  stones: [],
  trails: [],
  particles: [],
  turn: 0,
  aimAngle: 0,
  spin: 1,
  power01: 0,
  charging: false,
  chargeDir: 1,
  delivered: null,
  sweeping: false,
  aiPlan: null,
  aiTimer: 0,
  settleTimer: 0,
  lastEnd: { team: -1, points: 0, counting: [] },
  message: 'Welcome to the sheet',
  shotLabel: '',
  hint: '',
  mouse: { x: SHEET.teeX, y: SHEET.centreY },
  keys: new Set(),
  shotMode: null,
  difficulty: 'pro',
  matchLength: 'standard',
  totalEnds: TOTAL_ENDS,
  throwNumber: 1,
  preThrow: null,
  lastEndInfo: '',
  nextIsExtra: false,
  sweepEnergy: 1,
  touchSweep: false,
  chargePointer: null,
  aimOffset: 0,
  rings: [],
  confetti: [],
  camera: { scale: 1 },
  previewCache: { key: '', value: null },
  lastZone: -1,
};

function say(text) {
  state.message = text;
  if (statusEl) statusEl.textContent = text;
}

function currentTeam() {
  return state.turn;
}

function stonesThrown(team) {
  return STONES_PER_END - state.stonesLeft[team];
}

function nextTurnTeam() {
  // Non-hammer team throws first each end; teams then alternate.
  const first = 1 - state.hammer;
  const thrown = stonesThrown(0) + stonesThrown(1);
  return thrown % 2 === 0 ? first : 1 - first;
}

function startMatch() {
  state.totalEnds = MATCH_LENGTHS[state.matchLength].ends;
  state.nextIsExtra = false;
  state.lastEndInfo = '';
  state.end = 1;
  state.hammer = 1;
  state.score = [0, 0];
  state.endScores = [];
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.trails = [];
  state.particles = [];
  state.stonesLeft = [STONES_PER_END, STONES_PER_END];
  state.delivered = null;
  state.lastEnd = { team: -1, points: 0, counting: [] };
  beginTurn();
}

function beginTurn() {
  if (state.stonesLeft[0] === 0 && state.stonesLeft[1] === 0) {
    finishEnd();
    return;
  }
  state.turn = nextTurnTeam();
  state.power01 = 0;
  state.charging = false;
  state.delivered = null;
  // Deliveries 1-5 of the end carry free-guard / no-tick protection.
  state.throwNumber = stonesThrown(0) + stonesThrown(1) + 1;
  const team = TEAMS[state.turn];
  const stoneNo = stonesThrown(state.turn) + 1;
  const role = roleForStone(stoneNo);
  const who = `${team.name} ${role} ${team.roster[role]}`;
  const guardNote =
    state.throwNumber <= 5
      ? ` Stone ${state.throwNumber} of 16 — guards protected.`
      : '';
  if (state.turn === 0) {
    state.phase = 'aim';
    state.shotLabel = `${who} · stone ${stoneNo}/${STONES_PER_END}`;
    state.hint = 'Mouse aims · hold to charge · Q/E curl';
    say(
      `${houseSummary(state.stones)}. ${who} to throw.` +
        (role === 'Skip' ? ' Hammer stones, skip.' : '') +
        guardNote,
    );
  } else {
    state.phase = 'aiAim';
    state.aiTimer = 1.15;
    state.aiPlan = planAiShot(state.stones, {
      stonesLeft: state.stonesLeft,
      difficulty: state.difficulty,
      hammer: state.hammer,
      throwNumber: state.throwNumber,
      score: state.score,
      end: state.end,
      totalEnds: state.totalEnds,
    });
    state.shotLabel = `${who}: ${state.aiPlan.label}`;
    state.hint = 'Ember skip is calling the shot…';
    say(`Ember calls a ${state.aiPlan.label.toLowerCase()} for ${who}.${guardNote}`);
  }
}

function throwStone(team, angle, speed, spin) {
  state.preThrow = snapshotStones(state.stones);
  const stone = makeStone(team, SHEET.hackX, SHEET.centreY);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.moving = true;
  state.stones.push(stone);
  state.stonesLeft[team] -= 1;
  state.delivered = stone;
  state.phase = 'sliding';
  state.settleTimer = 0;
  release();
  state.hint = team === 0 ? 'Hold S to sweep!' : 'Watch it curl…';
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.lastEnd = result;
  const hammerBefore = state.hammer;
  const row = [0, 0];
  if (result.team >= 0) {
    row[result.team] = result.points;
    state.score[result.team] += result.points;
  }
  // The hammer moves only when its holder scores: a steal and a blank
  // both leave it in place.
  state.hammer = hammerAfterEnd(hammerBefore, result.team);
  state.endScores[state.end - 1] = row;

  const kind = classifyEnd(result, hammerBefore);
  const scorer = result.team >= 0 ? TEAMS[result.team].name : '';
  const hammerName = TEAMS[state.hammer].name;
  state.lastEndInfo =
    kind === 'blank'
      ? `Blank end — ${hammerName} keeps the hammer`
      : kind === 'steal'
        ? `Steal of ${result.points}! ${hammerName} keeps the hammer`
        : kind === 'forced'
          ? `Forced to one — hammer passes to ${hammerName}`
          : kind === 'deuce'
            ? `Deuce with the hammer — ${hammerName} takes it next`
            : `Big end of ${result.points} — hammer passes to ${hammerName}`;

  const match = matchStateAfterEnd(state.end, state.totalEnds, state.score);
  state.nextIsExtra = match === 'extra';
  chime(result.team === 0);
  if (result.team === 0) {
    cheer(match === 'over' && state.score[0] > state.score[1]);
    spawnConfetti(result.points >= 3 ? 160 : 90);
  }
  if (match === 'over') {
    state.phase = 'matchOver';
    say(
      `Match complete. ${scorer ? '' : ''}${state.lastEndInfo}. ` +
        'Handshakes all round.',
    );
  } else {
    state.phase = 'endCard';
    say(
      match === 'extra'
        ? `Tied after ${state.totalEnds} ends — extra end. ${state.lastEndInfo}.`
        : `End ${state.end} complete. ${state.lastEndInfo}.`,
    );
  }
  state.shotLabel = '';
  state.hint = '';
}

function advanceAfterCard() {
  if (state.phase === 'matchOver') {
    startMatch();
  } else {
    state.end += 1;
    startEnd();
  }
}

// ---- input ---------------------------------------------------------------

function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((evt.clientX - rect.left) / rect.width) * W,
    y: ((evt.clientY - rect.top) / rect.height) * H,
  };
}

canvas.addEventListener('pointermove', (evt) => {
  state.mouse = canvasPos(evt);
});

const inRect = (pt, r) => pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;

canvas.addEventListener('pointerdown', (evt) => {
  unlockAudio();
  state.mouse = canvasPos(evt);
  if (state.phase === 'title') {
    const picked = TITLE_DIFFICULTY.find((b) => inRect(state.mouse, b));
    if (picked) {
      state.difficulty = picked.key;
      say(`Ember skip: ${picked.key}. Click to play.`);
      return;
    }
    const length = TITLE_LENGTH.find((b) => inRect(state.mouse, b));
    if (length) {
      state.matchLength = length.key;
      say(`${MATCH_LENGTHS[length.key].label}. Click to play.`);
      return;
    }
    startMatch();
    return;
  }
  if (state.phase === 'endCard' || state.phase === 'matchOver') {
    advanceAfterCard();
    return;
  }
  if (state.phase === 'sliding' && inRect(state.mouse, SWEEP_BUTTON)) {
    state.touchSweep = true;
    return;
  }
  if (state.phase === 'aim') {
    const handle = HANDLE_BUTTONS.find((b) => inRect(state.mouse, b));
    if (handle) {
      state.spin = handle.spin;
      return;
    }
    state.phase = 'charge';
    state.charging = true;
    state.chargePointer = evt.pointerId;
    state.power01 = 0;
    state.chargeDir = 1;
    state.lastZone = 0;
  }
});

window.addEventListener('pointerup', (evt) => {
  state.touchSweep = false;
  if (
    state.phase === 'charge' &&
    state.charging &&
    (state.chargePointer === null || evt.pointerId === state.chargePointer)
  ) {
    const speed = MIN_SPEED + state.power01 * (MAX_SPEED - MIN_SPEED);
    state.charging = false;
    state.chargePointer = null;
    throwStone(0, state.aimAngle, speed, state.spin);
  }
});

// Mouse wheel trims the line a hair at a time for draw-to-the-button work.
canvas.addEventListener('wheel', (evt) => {
  evt.preventDefault();
  state.aimOffset = Math.max(-0.02, Math.min(0.02, state.aimOffset + Math.sign(evt.deltaY) * 0.0012));
}, { passive: false });

window.addEventListener('keydown', (evt) => {
  const key = evt.key.toLowerCase();
  state.keys.add(key);
  unlockAudio();
  if (key === 'q') state.spin = -1;
  if (key === 'e') state.spin = 1;
  if (key === 'm') say(toggleMute() ? 'Sound off' : 'Sound on');
  const diffKeys = { 1: 'club', 2: 'pro', 3: 'championship' };
  if (state.phase === 'title' && diffKeys[key]) state.difficulty = diffKeys[key];
  if (state.phase === 'title' && key === '4') state.matchLength = 'quick';
  if (state.phase === 'title' && key === '5') state.matchLength = 'standard';
  if (key === ' ' || key === 'spacebar') {
    evt.preventDefault();
    if (evt.repeat) return;
    if (state.phase === 'title') startMatch();
    else if (state.phase === 'endCard' || state.phase === 'matchOver') advanceAfterCard();
    else if (state.phase === 'aim') {
      state.phase = 'charge';
      state.charging = true;
      state.chargePointer = null;
      state.power01 = 0;
      state.chargeDir = 1;
      state.lastZone = 0;
    }
  }
  if (key === 'r' && (state.phase === 'endCard' || state.phase === 'matchOver')) {
    startMatch();
  }
});

window.addEventListener('keyup', (evt) => {
  const key = evt.key.toLowerCase();
  state.keys.delete(key);
  if ((key === ' ' || key === 'spacebar') && state.phase === 'charge' && state.charging) {
    const speed = MIN_SPEED + state.power01 * (MAX_SPEED - MIN_SPEED);
    state.charging = false;
    throwStone(0, state.aimAngle, speed, state.spin);
  }
});

// ---- simulation ----------------------------------------------------------

const SPRAY_COLOURS = ['#ffffff', '#dff2ff', '#ffd94d', '#7ef0d8', '#ffb287'];
function spawnSpray(x, y, n, spread) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 20 + Math.random() * spread;
    state.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      r: 1 + Math.random() * 2.4,
      life: 0.7 + Math.random() * 0.5,
      colour: SPRAY_COLOURS[(Math.random() * SPRAY_COLOURS.length) | 0],
    });
  }
}

function spawnConfetti(n) {
  const colours = ['#19c2a6', '#ffd94d', '#ff7a3c', '#7ef0d8', '#ffffff'];
  for (let i = 0; i < n; i++) {
    state.confetti.push({
      x: W / 2 + (Math.random() - 0.5) * 760,
      y: 120 + Math.random() * 80,
      vx: (Math.random() - 0.5) * 90,
      vy: 40 + Math.random() * 130,
      w: 5 + Math.random() * 6,
      h: 3 + Math.random() * 5,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 9,
      life: 2.2 + Math.random() * 1.4,
      colour: colours[(Math.random() * colours.length) | 0],
    });
  }
}

function update(dt) {
  state.time += dt;

  // Aim follows the mouse, clamped to a sane delivery cone. Arrow keys nudge.
  if (state.phase === 'aim' || state.phase === 'charge') {
    const dx = state.mouse.x - SHEET.hackX;
    const dy = state.mouse.y - SHEET.centreY;
    let angle = Math.atan2(dy, Math.max(60, dx));
    if (state.keys.has('arrowup')) angle -= 0.35 * dt;
    if (state.keys.has('arrowdown')) angle += 0.35 * dt;
    state.aimAngle = Math.max(-0.16, Math.min(0.16, angle + state.aimOffset));
  }

  if (state.phase === 'charge' && state.charging) {
    state.power01 += state.chargeDir * dt * 0.85;
    if (state.power01 >= 1) {
      state.power01 = 1;
      state.chargeDir = -1;
    } else if (state.power01 <= 0) {
      state.power01 = 0;
      state.chargeDir = 1;
    }
    const pct = Math.round(state.power01 * 100);
    const zone = state.power01 < 0.34 ? 0 : state.power01 < 0.72 ? 1 : 2;
    if (zone !== state.lastZone) {
      state.lastZone = zone;
      zoneTick(zone === 2);
    }
    const call = ['Guard weight', 'Draw weight', 'Take-out weight'][zone];
    state.shotLabel = `${call} · ${pct}%`;
  }

  if (state.phase === 'aiAim') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0 && state.aiPlan) {
      throwStone(1, state.aiPlan.angle, state.aiPlan.speed, state.aiPlan.spin);
      state.aiPlan = null;
    }
  }

  const wantsSweep =
    state.phase === 'sliding' &&
    state.delivered &&
    state.delivered.team === 0 &&
    (state.keys.has('s') || state.keys.has('shift') || state.touchSweep);
  state.sweeping = wantsSweep && state.sweepEnergy > 0.04;
  // Brushes tire: hard sweeping drains stamina, resting brings it back,
  // so the call is when to sweep, not just whether.
  state.sweepEnergy = Math.max(
    0,
    Math.min(1, state.sweepEnergy + (state.sweeping ? -0.34 : 0.22) * dt),
  );

  if (state.phase === 'sliding') {
    const events = stepPhysics(state.stones, dt, state.delivered, state.sweeping);
    for (const e of events) {
      clack(e.strength);
      spawnSpray(e.x, e.y, 12 + Math.round(e.strength * 22), 120);
      state.rings.push({ x: e.x, y: e.y, age: 0 });
    }
    for (const s of state.stones) {
      if (!s.removed && speedOf(s) > 70) {
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 16) s.trail.shift();
      } else if (s.trail.length) {
        s.trail.shift();
      }
    }
    const d = state.delivered;
    if (d && !d.removed) {
      const sp = speedOf(d);
      setSlide(Math.min(1, sp / 700), state.sweeping);
      if (state.sweeping && sp > 40) {
        state.trails.push({
          x: d.x + (d.vx / sp) * 52,
          y: d.y + (d.vy / sp) * 52,
          angle: Math.atan2(d.vy, d.vx),
          age: 0,
        });
        if (Math.random() < 0.7) spawnSpray(d.x, d.y, 2, 40);
      }
      if (sp > 60 && Math.random() < 0.35) spawnSpray(d.x - 14, d.y, 1, 26);
    }
    if (!anyMoving(state.stones)) {
      state.settleTimer += dt;
      if (state.settleTimer > 0.55) {
        setSlide(0, false);
        const retired = retireStones(state.stones, state.delivered);
        const violation = applyGuardRules(
          state.stones, state.delivered, state.preThrow, state.throwNumber,
        );
        const d2 = state.delivered;
        let verdict = '';
        if (violation) {
          verdict =
            violation.type === 'fgz'
              ? 'Free guard zone foul — delivered stone removed, guards restored.'
              : 'No-tick foul — centre guard protected, sheet restored.';
          say(verdict);
        } else if (retired.length && d2 && retired.includes(d2)) {
          verdict = 'That one never made the hog line — removed.';
          say(verdict);
        } else if (d2 && !d2.removed && distToButton(d2) < 26) {
          buttonDing();
          verdict = 'Right on the button!';
          say(verdict);
        }
        beginTurn();
        // Keep the verdict on screen over the next call.
        const live = scoreEnd(state.stones);
        if (verdict && state.phase !== 'endCard' && state.phase !== 'matchOver') {
          say(`${verdict} ${state.turn === 0 ? 'Your throw.' : 'Ember to throw.'}`);
        } else if (live.team >= 0 && state.phase !== 'endCard' && state.phase !== 'matchOver') {
          say(
            `${live.team === 0 ? 'Mint' : 'Ember'} counting ${live.points}. ` +
              (state.turn === 0 ? 'Your throw, skip.' : 'Ember to throw.'),
          );
        }
      }
    } else {
      state.settleTimer = 0;
    }
  }

  for (const t of state.trails) t.age += dt;
  state.trails = state.trails.filter((t) => t.age < 6.5);
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt * 1.4;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const r of state.rings) r.age += dt;
  state.rings = state.rings.filter((r) => r.age < 0.45);
  for (const c of state.confetti) {
    c.x += c.vx * dt + Math.sin(state.time * 3 + c.rot) * 24 * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
    c.life -= dt * 0.45;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0 && c.y < H + 20);

  // Gentle camera push toward the house as the stone arrives, easing back
  // for the next delivery. HUD and controls never move.
  const focus =
    state.phase === 'sliding' && state.delivered
      ? 1 + Math.max(0, Math.min(1, (state.delivered.x - 620) / 520)) * 0.09
      : 1;
  state.camera.scale += (focus - state.camera.scale) * Math.min(1, dt * 2.4);
}

// ---- drawing -------------------------------------------------------------

// Simulated preview of the current aim, cached so a still mouse costs
// nothing and a moving one re-simulates at most a few times per frame.
function aimPreview(team, angle, power01, spin) {
  const speed = MIN_SPEED + power01 * (MAX_SPEED - MIN_SPEED);
  const key = [
    team,
    angle.toFixed(4),
    Math.round(speed / 4),
    spin,
    state.stones.filter((x) => !x.removed).length,
    state.stonesLeft.join(','),
    state.throwNumber,
  ].join('|');
  if (state.previewCache.key !== key) {
    state.previewCache = {
      key,
      value: simulateThrow(state.stones, team, angle, speed, spin, {
        throwNumber: state.throwNumber,
      }),
    };
  }
  return state.previewCache.value;
}

function draw() {
  if (state.phase === 'title') {
    drawTitle(ctx, state);
    return;
  }
  drawBackdrop(ctx);

  // Sheet and stones live under the camera push; HUD stays put.
  ctx.save();
  const scale = state.camera.scale;
  ctx.translate(SHEET.teeX, SHEET.centreY);
  ctx.scale(scale, scale);
  ctx.translate(-SHEET.teeX, -SHEET.centreY);
  drawSheet(ctx);
  ctx.save();
  ctx.beginPath();
  ctx.rect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  ctx.clip();
  drawBrushTrails(ctx, state.trails);

  // Counting stones glow gold live, not just on the end card, so the
  // house can be read at a glance before every call.
  const live = scoreEnd(state.stones);
  const counting = new Set(
    state.phase === 'endCard' || state.phase === 'matchOver'
      ? state.lastEnd.counting || []
      : live.counting,
  );
  for (const s of state.stones) {
    if (s.removed) continue;
    drawStoneTrail(ctx, s);
    drawStone(ctx, s, {
      glow: state.delivered && s.id === state.delivered.id && state.phase === 'sliding',
      counting: counting.has(s.id),
      time: state.time,
    });
  }

  if (state.phase === 'sliding') {
    drawSweepers(ctx, state.delivered, state.time, state.sweeping);
  }
  drawRings(ctx, state.rings);
  drawSpray(ctx, state.particles);
  ctx.restore();

  if (state.phase === 'aim' || state.phase === 'charge') {
    const power = state.phase === 'charge' ? state.power01 : 0.45;
    drawAim(ctx, aimPreview(0, state.aimAngle, power, state.spin), 0);
    drawStone(ctx, makeStonePreview(), { glow: true });
  }
  if (state.phase === 'aiAim' && state.aiPlan) {
    const plan = state.aiPlan;
    const power = (plan.speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED);
    drawAim(ctx, aimPreview(1, plan.angle, Math.max(0, Math.min(1, power)), plan.spin), 1);
    drawStone(ctx, { ...makeStonePreview(), team: 1 }, { glow: true });
  }
  ctx.restore();

  drawHud(ctx, state);
  drawControls(ctx, state);
  if (state.phase === 'endCard' || state.phase === 'matchOver') {
    drawEndCard(ctx, state);
    drawConfetti(ctx, state.confetti);
  }
}

function makeStonePreview() {
  return {
    id: -1,
    team: state.turn,
    x: SHEET.hackX,
    y: SHEET.centreY,
    vx: 0,
    vy: 0,
    spin: state.spin,
    angle: state.spin * 0.7,
    removed: false,
  };
}

// ---- screenshot scenes ---------------------------------------------------
// ?shot=cover|play|end|title dresses a real mid-game moment so the maker can
// capture honest screenshots of the game's own rendering.

function dressStones(list) {
  state.stones = list.map(([team, x, y, angle]) => {
    const s = makeStone(team, x, y);
    s.angle = angle;
    return s;
  });
}

function setupShot(name) {
  state.shotMode = name;
  if (name === 'title') {
    dressStones([
      [0, SHEET.teeX - 18, SHEET.centreY - 26, 0.6],
      [1, SHEET.teeX + 34, SHEET.centreY + 30, 2.2],
      [0, SHEET.teeX - 74, SHEET.centreY + 44, 1.4],
      [1, SHEET.teeX - 150, SHEET.centreY - 12, 3.4],
    ]);
    state.phase = 'title';
    return;
  }
  state.end = 4;
  state.hammer = 0;
  state.score = [3, 2];
  state.endScores = [[1, 0], [0, 2], [2, 0]];
  state.stonesLeft = [3, 2];
  state.throwNumber = 12;
  state.totalEnds = TOTAL_ENDS;
  state.turn = 0;

  if (name === 'cover') {
    dressStones([
      [0, SHEET.teeX - 22, SHEET.centreY - 30, 0.6],
      [1, SHEET.teeX + 30, SHEET.centreY + 26, 2.4],
      [0, SHEET.teeX - 68, SHEET.centreY + 40, 1.2],
      [1, SHEET.teeX - 96, SHEET.centreY - 58, 4.0],
      [0, SHEET.teeX - 168, SHEET.centreY + 8, 2.9],
      [1, SHEET.teeX + 66, SHEET.centreY - 44, 5.1],
      [1, SHEET.teeX - 210, SHEET.centreY - 84, 0.2],
    ]);
    state.trails = [];
    for (let i = 0; i < 9; i++) {
      state.trails.push({
        x: SHEET.teeX - 330 + i * 38,
        y: SHEET.centreY + 58 - i * 7,
        angle: -0.16,
        age: i * 0.35,
      });
    }
    state.phase = 'charge';
    state.charging = false;
    state.power01 = 0.58;
    state.spin = 1;
    state.aimAngle = -0.035;
    state.shotLabel = 'Mint Third Juno · stone 6/8';
    state.hint = 'Mouse aims · hold to charge · Q/E curl';
    state.camera.scale = 1.05;
    say('Mint sits shot. Draw around the guard for the deuce.');
    return;
  }

  if (name === 'play') {
    dressStones([
      [1, SHEET.teeX - 14, SHEET.centreY + 18, 2.1],
      [0, SHEET.teeX - 58, SHEET.centreY - 42, 0.9],
      [1, SHEET.teeX - 150, SHEET.centreY + 6, 3.8],
      [0, SHEET.teeX + 44, SHEET.centreY - 30, 5.4],
    ]);
    const delivered = makeStone(0, SHEET.teeX - 330, SHEET.centreY + 66);
    delivered.vx = 430;
    delivered.vy = -52;
    delivered.spin = 1;
    delivered.moving = true;
    state.stones.push(delivered);
    state.delivered = delivered;
    state.sweeping = true;
    state.trails = [];
    for (let i = 0; i < 10; i++) {
      state.trails.push({
        x: delivered.x - 190 + i * 26,
        y: delivered.y + 26 - i * 3.4,
        angle: -0.12,
        age: i * 0.3,
      });
    }
    for (let i = 0; i < 26; i++) {
      state.particles.push({
        x: delivered.x - 20 + Math.random() * 60,
        y: delivered.y - 22 + Math.random() * 44,
        vx: -30 - Math.random() * 60,
        vy: (Math.random() - 0.5) * 70,
        r: 1 + Math.random() * 2.4,
        life: 0.5 + Math.random() * 0.6,
      });
    }
    state.phase = 'sliding';
    state.power01 = 0.62;
    state.shotLabel = 'Sweep! Sweep!';
    state.sweepEnergy = 0.68;
    state.camera.scale = 1.06;
    delivered.trail = Array.from({ length: 14 }, (_, i) => ({
      x: delivered.x - 150 + i * 11,
      y: delivered.y + 18 - i * 1.3,
    }));
    state.rings = [{ x: SHEET.teeX - 150, y: SHEET.centreY + 6, age: 0.12 }];
    state.hint = 'Hold S — straighter, farther';
    say('Mint is sweeping the draw toward the button.');
    return;
  }

  if (name === 'end') {
    dressStones([
      [0, SHEET.teeX - 16, SHEET.centreY - 20, 0.6],
      [0, SHEET.teeX + 28, SHEET.centreY + 30, 1.8],
      [1, SHEET.teeX - 62, SHEET.centreY + 48, 3.1],
      [0, SHEET.teeX - 88, SHEET.centreY - 52, 4.4],
      [1, SHEET.teeX + 70, SHEET.centreY - 38, 2.7],
    ]);
    state.lastEnd = scoreEnd(state.stones);
    spawnConfetti(110);
    for (const c of state.confetti) c.y = 140 + Math.random() * 300;
    state.endScores = [[1, 0], [0, 2], [2, 0], [2, 0]];
    state.score = [5, 2];
    state.stonesLeft = [0, 0];
    state.hammer = 1;
    state.lastEndInfo = 'Deuce with the hammer — Ember takes it next';
    state.phase = 'endCard';
    say('End 4 complete.');
  }
}

// ---- boot ----------------------------------------------------------------

function resize() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.width = W;
  canvas.height = H;
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  setupShot(shot);
  draw();
  // Keep the dressed scene alive (title pulse, spray) without gameplay.
  setInterval(() => {
    state.time += 1 / 30;
    for (const p of state.particles) p.life -= 0.02;
    draw();
  }, 33);
} else {
  dressStones([
    [0, SHEET.teeX - 18, SHEET.centreY - 26, 0.6],
    [1, SHEET.teeX + 34, SHEET.centreY + 30, 2.2],
    [0, SHEET.teeX - 74, SHEET.centreY + 44, 1.4],
    [1, SHEET.teeX - 150, SHEET.centreY - 12, 3.4],
  ]);
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
