// Stone physics: ice friction, curl from handle rotation, elastic stone
// collisions, boards, and the free-guard / hog-line housekeeping that decides
// whether a stone stays in play.

import { SHEET, STONE_R, FRICTION, CURL } from './config.js';

let nextId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 0, // -1 out-turn, +1 in-turn (curls toward +y for +1)
    angle: Math.random() * Math.PI * 2,
    moving: false,
    removed: false,
    touched: false,
    trail: [],
  };
}

export function speedOf(s) {
  return Math.hypot(s.vx, s.vy);
}

export function anyMoving(stones) {
  return stones.some((s) => !s.removed && speedOf(s) > 4);
}

// Advance every stone by dt seconds. `sweeping` is true while the player
// brushes in front of the delivered stone: less friction, straighter line.
// Returns collision events [{x, y, strength}] for sound and spray.
export function stepPhysics(stones, dt, delivered, sweeping) {
  const events = [];
  const sub = 4;
  const h = dt / sub;
  for (let k = 0; k < sub; k++) {
    for (const s of stones) {
      if (s.removed) continue;
      const sp = speedOf(s);
      if (sp <= 0) continue;

      const isDelivered = delivered && s.id === delivered.id;
      const brush = isDelivered && sweeping && sp > 30;

      // Curl: lateral acceleration perpendicular to travel, strongest at
      // release and fading as the stone slows, like real handle rotation.
      if (s.spin !== 0 && sp > 20) {
        const fade = Math.min(1, sp / 420);
        const lat = s.spin * CURL * fade * (brush ? 0.55 : 1);
        s.vx += (-s.vy / sp) * lat * h;
        s.vy += (s.vx / sp) * lat * h;
      }

      // Friction opposes motion.
      const decel = FRICTION * (brush ? 0.8 : 1);
      const nsp = Math.max(0, speedOf(s) - decel * h);
      if (nsp === 0) {
        s.vx = 0;
        s.vy = 0;
      } else {
        const cur = speedOf(s);
        s.vx *= nsp / cur;
        s.vy *= nsp / cur;
      }

      s.x += s.vx * h;
      s.y += s.vy * h;
      s.angle += s.spin * h * 1.6;

      // Side boards: a soft bounce keeps play readable on a TV-sized sheet.
      if (s.y < SHEET.top + STONE_R) {
        s.y = SHEET.top + STONE_R;
        s.vy = Math.abs(s.vy) * 0.45;
      } else if (s.y > SHEET.bottom - STONE_R) {
        s.y = SHEET.bottom - STONE_R;
        s.vy = -Math.abs(s.vy) * 0.45;
      }
      if (s.x < SHEET.left + STONE_R) {
        s.x = SHEET.left + STONE_R;
        s.vx = Math.abs(s.vx) * 0.45;
      }
    }

    // Stone-on-stone: equal masses, near-elastic, with a whisper of
    // tangential friction so hits feel like granite, not billiards.
    for (let i = 0; i < stones.length; i++) {
      const a = stones[i];
      if (a.removed) continue;
      for (let j = i + 1; j < stones.length; j++) {
        const b = stones[j];
        if (b.removed) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const min = STONE_R * 2;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const overlap = (min - d) / 2;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const along = rvx * nx + rvy * ny;
        if (along < 0) {
          const restitution = 0.94;
          const impulse = (-(1 + restitution) * along) / 2;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;
          a.touched = true;
          b.touched = true;
          if (-along > 40) {
            events.push({
              x: (a.x + b.x) / 2,
              y: (a.y + b.y) / 2,
              strength: Math.min(1, -along / 520),
            });
          }
        }
      }
    }
  }

  for (const s of stones) {
    if (!s.removed && speedOf(s) <= 4) {
      s.vx = 0;
      s.vy = 0;
      s.moving = false;
    } else if (!s.removed) {
      s.moving = true;
    }
  }
  return events;
}

// After everything stops: stones that never crossed the hog line untouched,
// or that slid past the back line, leave play.
export function retireStones(stones, delivered) {
  const retired = [];
  for (const s of stones) {
    if (s.removed) continue;
    const pastBack = s.x - STONE_R > SHEET.backX;
    const shortOfHog =
      delivered && s.id === delivered.id && !s.touched && s.x + STONE_R < SHEET.hogX;
    if (pastBack || shortOfHog) {
      s.removed = true;
      retired.push(s);
    }
  }
  return retired;
}

export function distToButton(s) {
  return Math.hypot(s.x - SHEET.teeX, s.y - SHEET.centreY);
}

// Stones counting toward the score: in the house (touching the 12-foot ring)
// and closer than the opponent's best.
export function scoreEnd(stones) {
  const live = stones.filter(
    (s) => !s.removed && distToButton(s) <= SHEET.houseR + STONE_R,
  );
  if (live.length === 0) return { team: -1, points: 0, counting: [] };
  const sorted = [...live].sort((a, b) => distToButton(a) - distToButton(b));
  const winner = sorted[0].team;
  const counting = [];
  for (const s of sorted) {
    if (s.team !== winner) break;
    counting.push(s.id);
  }
  return { team: winner, points: counting.length, counting };
}

// Speed that stops a stone after travelling `distance` on this ice.
export function speedForDistance(distance, sweepFactor = 1) {
  return Math.sqrt(2 * FRICTION * sweepFactor * Math.max(0, distance));
}

// Simulate a throw on a clone of the sheet without touching the real stones.
// Powers the aim preview (path, first contact, resting spot) and lets the AI
// weigh candidate shots before committing to one.
export function simulateThrow(stones, team, angle, speed, spin, opts = {}) {
  const sim = stones
    .filter((s) => !s.removed)
    .map((s) => ({ ...s, vx: 0, vy: 0, moving: false, touched: false, trail: [] }));
  const snapshot = snapshotStones(sim);
  const delivered = makeStone(team, SHEET.hackX, SHEET.centreY);
  delivered.vx = Math.cos(angle) * speed;
  delivered.vy = Math.sin(angle) * speed;
  delivered.spin = spin;
  delivered.moving = true;
  sim.push(delivered);

  const path = [{ x: delivered.x, y: delivered.y }];
  let contact = null;
  const dt = 1 / 60;
  for (let step = 0; step < 60 * 14; step++) {
    const events = stepPhysics(sim, dt, delivered, false);
    if (!contact && events.length) contact = { x: events[0].x, y: events[0].y };
    if (step % 3 === 0) path.push({ x: delivered.x, y: delivered.y });
    if (!anyMoving(sim)) break;
  }
  path.push({ x: delivered.x, y: delivered.y });
  retireStones(sim, delivered);
  // The guard rules apply in simulation too, so the aim guide warns before
  // a foul throw and the AI never plans one.
  const violation = applyGuardRules(
    sim, delivered, snapshot, opts.throwNumber ?? 99,
  );
  return { path, contact, delivered, stones: sim, result: scoreEnd(sim), violation };
}

// ---- World Curling rules: free guard zone, no-tick, hammer --------------

// The free guard zone: between the hog line and the tee line at the playing
// end, excluding the house. A stone touching the house is a potential
// counter, not a guard, so it is not protected.
export function isInFreeGuardZone(s) {
  return (
    !s.removed &&
    s.x > SHEET.hogX &&
    s.x < SHEET.teeX &&
    distToButton(s) > SHEET.houseR + STONE_R
  );
}

export function touchesCentreLine(s) {
  return Math.abs(s.y - SHEET.centreY) <= STONE_R;
}

// Positions of every live stone before a delivery, so a guard-rule
// violation can put the sheet back exactly as it was.
export function snapshotStones(stones) {
  return stones
    .filter((s) => !s.removed)
    .map((s) => ({ id: s.id, team: s.team, x: s.x, y: s.y }));
}

// Five-stone rule (World Curling R6/R7): on deliveries 1-5 of an end, the
// delivered stone may not cause an opposition free-guard-zone stone to be
// removed from play, directly or through another stone. A centre-line
// guard also has no-tick protection: it may not be moved off the centre
// line or out of the zone while staying in play. Remedy in both cases
// (the non-offending team would choose restore): the delivered stone is
// removed and every displaced stone goes back to its pre-throw spot.
// Call after retireStones. throwNumber counts both teams' stones, 1-based.
// Returns { type: 'fgz' | 'no-tick', stoneId } or null.
export function applyGuardRules(stones, delivered, snapshot, throwNumber) {
  if (!delivered || throwNumber > 5 || !snapshot) return null;
  let violation = null;
  for (const before of snapshot) {
    if (before.team === delivered.team) continue;
    const wasGuard =
      before.x > SHEET.hogX &&
      before.x < SHEET.teeX &&
      Math.hypot(before.x - SHEET.teeX, before.y - SHEET.centreY) >
        SHEET.houseR + STONE_R;
    if (!wasGuard) continue;
    const now = stones.find((s) => s.id === before.id);
    if (!now || now.removed) {
      violation = { type: 'fgz', stoneId: before.id };
      break;
    }
    const wasCentre = Math.abs(before.y - SHEET.centreY) <= STONE_R;
    if (
      wasCentre &&
      (!touchesCentreLine(now) || !isInFreeGuardZone(now))
    ) {
      violation = { type: 'no-tick', stoneId: before.id };
      break;
    }
  }
  if (!violation) return null;
  // Restore the sheet: displaced stones back, delivered stone removed.
  for (const before of snapshot) {
    const s = stones.find((x) => x.id === before.id);
    if (s) {
      s.x = before.x;
      s.y = before.y;
      s.vx = 0;
      s.vy = 0;
      s.removed = false;
      s.moving = false;
    }
  }
  delivered.removed = true;
  delivered.vx = 0;
  delivered.vy = 0;
  delivered.moving = false;
  return violation;
}

// The hammer moves only when the team holding it scores. A steal (scoring
// without the hammer) and a blank end both leave it where it was — which
// is why a hammer team that can only take one will often blank instead.
export function hammerAfterEnd(hammer, scoringTeam) {
  return scoringTeam === hammer ? 1 - hammer : hammer;
}

// What an end meant, in skip's language.
export function classifyEnd(result, hammerBefore) {
  if (result.team === -1) return 'blank';
  if (result.team !== hammerBefore) return 'steal';
  if (result.points === 1) return 'forced';
  if (result.points === 2) return 'deuce';
  return 'big';
}

// After an end: play on, go to an extra end (tied at the scheduled length;
// extra ends repeat until someone scores), or finish.
export function matchStateAfterEnd(end, totalEnds, score) {
  if (end < totalEnds) return 'continue';
  if (score[0] === score[1]) return 'extra';
  return 'over';
}
