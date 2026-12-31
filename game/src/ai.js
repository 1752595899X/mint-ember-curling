// The Ember skip: reads the house, drafts candidate shots (draw, guard,
// freeze, take-out, raise, peel), simulates each one on a cloned sheet
// with the real physics and the real guard rules, and calls the line,
// weight and handle whose simulated outcome leaves Ember best off —
// tactically, not just on the scoreboard: with the hammer it hunts two
// and will blank rather than take a forced one; without it, it guards
// against the big end and takes a steal when one is offered. Difficulty
// sets how many candidates it weighs and how human-sized its error is.

import { SHEET, STONE_R, DIFFICULTIES } from './config.js';
import { distToButton, speedForDistance, simulateThrow } from './physics.js';

function gauss() {
  return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
}

// A plan aimed at a target point: pick the handle that curls back toward
// the centre line and aim off by the expected curl drift.
function planAt(target, speed, label, spinOverride) {
  const spin = spinOverride ?? (target.y >= SHEET.centreY ? -1 : 1);
  const curlDrift = 34;
  const heavy = label === 'Take-out' || label === 'Raise' || label === 'Peel';
  const aimY = target.y - spin * curlDrift * (heavy ? 0.35 : 1);
  return {
    angle: Math.atan2(aimY - SHEET.centreY, target.x - SHEET.hackX),
    speed,
    spin,
    label,
  };
}

// Draft the shots a skip would consider from this house.
function draftShots(stones, ctx) {
  const live = stones.filter((s) => !s.removed);
  const mine = live.filter((s) => s.team === 1);
  const theirs = live.filter((s) => s.team === 0);
  const inHouse = (s) => distToButton(s) <= SHEET.houseR + STONE_R;
  const byDist = (a, b) => distToButton(a) - distToButton(b);
  const theirBest = theirs.filter(inHouse).sort(byDist)[0];
  const myBest = mine.filter(inHouse).sort(byDist)[0];
  const lastStone = ctx.stonesLeft[1] === 1;
  const drafts = [];

  const draw = (tx, ty) =>
    drafts.push(planAt({ x: tx, y: ty }, speedForDistance(tx - SHEET.hackX), 'Draw'));
  draw(SHEET.teeX, SHEET.centreY);
  draw(SHEET.teeX - 30, SHEET.centreY - 54);
  draw(SHEET.teeX - 30, SHEET.centreY + 54);
  draw(SHEET.teeX + 34, SHEET.centreY);

  if (theirBest) {
    // Take-out, a touch thin either side so the shooter can roll and stay.
    for (const off of [-8, 0, 8]) {
      drafts.push(
        planAt(
          { x: theirBest.x, y: theirBest.y + off },
          speedForDistance(theirBest.x - SHEET.hackX + 520),
          'Take-out',
        ),
      );
    }
    // Freeze onto their shot stone.
    const fx = theirBest.x - STONE_R * 2 - 4;
    drafts.push(planAt({ x: fx, y: theirBest.y }, speedForDistance(fx - SHEET.hackX), 'Freeze'));
    // Raise one of our guards onto their stone.
    const guard = mine
      .filter((s) => s.x < theirBest.x - 60 && Math.abs(s.y - theirBest.y) < 46)
      .sort((a, b) => Math.abs(a.y - theirBest.y) - Math.abs(b.y - theirBest.y))[0];
    if (guard) {
      drafts.push(
        planAt(
          { x: guard.x, y: guard.y },
          speedForDistance(guard.x - SHEET.hackX + 430),
          'Raise',
        ),
      );
    }
  }

  if (myBest && !lastStone) {
    // Sitting shot: guard it, centre or corner.
    for (const gy of [myBest.y, SHEET.centreY]) {
      const gx = SHEET.teeX - SHEET.houseR - 78;
      drafts.push(planAt({ x: gx, y: gy }, speedForDistance(gx - SHEET.hackX), 'Guard'));
    }
  }

  // Early in the end the free guard zone protects guards for five stones,
  // so the lead's job is to put one up: centre guard with the hammer to
  // build for two, corner guard without it to keep the house open for a
  // steal and cap the damage at one.
  const throwNumber = ctx.throwNumber ?? 99;
  if (throwNumber <= 4 && !lastStone) {
    const gx = SHEET.teeX - SHEET.houseR - 72;
    const guardYs =
      ctx.hammer === 1
        ? [SHEET.centreY, SHEET.centreY - 72, SHEET.centreY + 72]
        : [SHEET.centreY - 78, SHEET.centreY + 78, SHEET.centreY];
    for (const gy of guardYs) {
      drafts.push(planAt({ x: gx, y: gy }, speedForDistance(gx - SHEET.hackX), 'Guard'));
    }
  }

  // Peel: heavy weight through their shot stone and out the back. With
  // the hammer and nothing better on offer this blanks the end and keeps
  // the hammer; without it, it caps Mint at one.
  if (theirBest) {
    drafts.push(
      planAt(
        { x: theirBest.x, y: theirBest.y },
        speedForDistance(theirBest.x - SHEET.hackX + 900),
        'Peel',
      ),
    );
  }
  // Blank-it-yourself: throw the last stone through the house entirely.
  if (lastStone && ctx.hammer === 1) {
    drafts.push(
      planAt({ x: SHEET.teeX, y: SHEET.centreY }, speedForDistance(1500), 'Blank'),
    );
  }
  return drafts;
}

// How good a simulated sheet is for Ember: counting stones dominate, then
// shot stone, house presence, guards in front, and stones still alive —
// adjusted for the tactics of the hammer. A guard-rule foul is never
// worth it: the stone comes off and the sheet is restored.
function evaluate(sim, ctx) {
  const { result, stones } = sim;
  if (sim.violation) return -600;
  let value = 0;
  if (result.team === 1) value += 100 + result.points * 46;
  else if (result.team === 0) value -= 100 + result.points * 46;

  const hammer = ctx.hammer ?? 1;
  const lastStone = ctx.stonesLeft[1] === 1 && ctx.stonesLeft[0] === 0;
  const lateEnd = ctx.stonesLeft[0] + ctx.stonesLeft[1] <= 4;
  if (lastStone) {
    // The end is decided by this stone: price the outcomes as a skip
    // would. Blank keeps the hammer; a forced one hands it over; a
    // steal is found money.
    if (result.team === -1) value += hammer === 1 ? 58 : -58;
    else if (result.team === 1 && hammer === 1 && result.points === 1) value -= 34;
    else if (result.team === 1 && hammer !== 1) value += 30 + result.points * 10;
    else if (result.team === 0 && hammer === 1) value -= 30 + result.points * 10;
    if (result.team === 1 && result.points >= 2) value += 26;
    if (result.team === 0 && result.points >= 2) value -= 26;
  } else if (lateEnd) {
    // Shape the finish: hammer hunts two, no-hammer caps the end at one.
    if (hammer === 1) {
      if (result.team === 1 && result.points >= 2) value += 30;
      if (result.team === 1 && result.points === 1) value -= 8;
      if (result.team === 0) value -= 18;
    } else {
      if (result.team === 0 && result.points >= 2) value -= 34;
      if (result.team === 1) value += 16;
    }
  }

  for (const s of stones) {
    if (s.removed) continue;
    const d = distToButton(s);
    const sign = s.team === 1 ? 1 : -1;
    if (d <= SHEET.houseR + STONE_R) value += sign * (26 - d * 0.16);
    else if (s.x > SHEET.hogX && s.x < SHEET.teeX - SHEET.houseR) {
      // A guard only matters if it sits in front of the house.
      value += sign * Math.max(0, 9 - Math.abs(s.y - SHEET.centreY) * 0.07);
    }
  }
  if (sim.delivered.removed) value -= 14;
  return value;
}

// Decide Ember's next shot. Returns {angle, speed, spin, label} where angle
// is radians from the +x axis, thrown from the hack.
export function planAiShot(stones, ctx) {
  const level = DIFFICULTIES[ctx.difficulty] || DIFFICULTIES.pro;
  const drafts = draftShots(stones, ctx);

  // Weigh each draft plus small line/weight variations of it, simulated
  // with the same physics the player throws against.
  const perDraft = Math.max(2, Math.round(level.candidates / drafts.length));
  let best = null;
  for (const draft of drafts) {
    for (let i = 0; i < perDraft; i++) {
      const cand =
        i === 0
          ? draft
          : {
              ...draft,
              angle: draft.angle + gauss() * 0.0045,
              speed: draft.speed * (1 + gauss() * 0.02),
            };
      const value = evaluate(
        simulateThrow(stones, 1, cand.angle, cand.speed, cand.spin, {
          throwNumber: ctx.throwNumber ?? 99,
        }),
        ctx,
      );
      if (!best || value > best.value) best = { ...cand, value };
    }
  }

  // Execution error: the skip calls it right, the thrower is human.
  return {
    angle: best.angle + gauss() * 0.006 * level.error,
    speed: best.speed * (1 + gauss() * 0.028 * level.error),
    spin: best.spin,
    label: best.label,
  };
}
