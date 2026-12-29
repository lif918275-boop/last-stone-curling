// Stone physics: sliding, curl, sweeping, collisions, and end scoring.
import { PHYSICS, RINK } from './config.js';

let nextId = 1;
export function makeStone(team, x, y) {
  return { id: nextId++, team, x, y, vx: 0, vy: 0, turn: 0, spin: 0, moving: false, delivered: false, touched: false, removed: false, trail: [] };
}
export function cloneStones(stones) {
  return stones.map((s) => ({ ...s, trail: [] }));
}
export function stoneSpeed(s) { return Math.hypot(s.vx, s.vy); }
export function anyMoving(stones) { return stones.some((s) => !s.removed && stoneSpeed(s) > PHYSICS.stopSpeed); }
export function distToButton(s) { return Math.hypot(s.x - RINK.houseX, s.y - RINK.centerY); }
export function inHouse(s) { return distToButton(s) <= RINK.houseRadii[0] + RINK.stoneRadius; }
export function inGuardZone(s) {
  return s.x > RINK.hogX && s.x < RINK.houseX - RINK.houseRadii[0] && Math.abs(s.y - RINK.centerY) < RINK.houseRadii[0] + 30 && !inHouse(s);
}

// Advance every stone by dt seconds. sweep is 0..1 for the delivered stone.
// Returns collision events [{a, b, impact}] for sound and particles.
export function stepStones(stones, dt, sweep = 0, deliveredId = -1) {
  const events = [];
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let n = 0; n < sub; n++) {
    for (const s of stones) {
      if (s.removed) continue;
      const speed = stoneSpeed(s);
      if (speed <= 0) continue;
      const sweeping = s.id === deliveredId && sweep > 0 && speed > 30;
      const drag = PHYSICS.friction * (sweeping ? 1 - sweep * (1 - PHYSICS.sweepFriction) : 1);
      // Curl: lateral acceleration perpendicular to travel, stronger as the stone slows.
      if (s.turn !== 0 && speed > 12) {
        const slow = Math.min(1.6, 190 / Math.max(speed, 60));
        const lat = s.turn * PHYSICS.curl * slow * (sweeping ? 1 - sweep * (1 - PHYSICS.sweepCurl) : 1);
        s.vx += (-s.vy / speed) * lat * h;
        s.vy += (s.vx / speed) * lat * h;
      }
      const ns = Math.max(0, speed - drag * h);
      if (ns <= PHYSICS.stopSpeed && speed < 26) { s.vx = 0; s.vy = 0; }
      else { s.vx *= ns / speed; s.vy *= ns / speed; }
      s.x += s.vx * h;
      s.y += s.vy * h;
      s.spin += s.turn * h * 0.7;
      // Side boards: a stone that fully leaves the sheet is out of play.
      if (s.y < RINK.top + RINK.stoneRadius * 0.4 || s.y > RINK.bottom - RINK.stoneRadius * 0.4) {
        if (s.y < RINK.top - 6 || s.y > RINK.bottom + 6) { s.removed = true; s.vx = 0; s.vy = 0; }
        else { s.y = Math.max(RINK.top + 8, Math.min(RINK.bottom - 8, s.y)); s.vy *= -0.35; }
      }
      if (s.x > RINK.backX + RINK.stoneRadius) { s.removed = true; s.vx = 0; s.vy = 0; }
      if (s.x < RINK.left + RINK.stoneRadius) { s.x = RINK.left + RINK.stoneRadius; s.vx = Math.abs(s.vx) * 0.3; }
    }
    // Equal-mass elastic collisions with a little energy loss.
    for (let i = 0; i < stones.length; i++) {
      const a = stones[i];
      if (a.removed) continue;
      for (let j = i + 1; j < stones.length; j++) {
        const b = stones[j];
        if (b.removed) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const min = RINK.stoneRadius * 2;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        const push = (min - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const impulse = -(1 + PHYSICS.restitution) * rel / 2;
          a.vx -= impulse * nx; a.vy -= impulse * ny;
          b.vx += impulse * nx; b.vy += impulse * ny;
          a.touched = b.touched = true;
          // A struck stone picks up a whisper of the striker's turn.
          if (Math.abs(impulse) > 30) { b.turn = a.turn * 0.25; a.turn *= 0.55; }
          events.push({ a, b, impact: Math.abs(rel), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
  }
  for (const s of stones) s.moving = !s.removed && stoneSpeed(s) > PHYSICS.stopSpeed;
  return events;
}

// Who is counting right now, and for how many.
export function scoreEnd(stones) {
  const live = stones.filter((s) => !s.removed && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  if (!live.length) return { team: -1, points: 0, counting: [] };
  const team = live[0].team;
  const counting = [];
  for (const s of live) {
    if (s.team !== team) break;
    counting.push(s);
  }
  return { team, points: counting.length, counting };
}

// Position value from one team's point of view, for the AI and the shot preview.
export function evaluate(stones, team) {
  const sc = scoreEnd(stones);
  let value = 0;
  if (sc.team === team) value += 3 + sc.points * 2.2;
  else if (sc.team !== -1) value -= 3 + sc.points * 2.2;
  for (const s of stones) {
    if (s.removed) continue;
    const d = distToButton(s);
    const near = Math.max(0, 1 - d / 260);
    const guard = inGuardZone(s) ? 0.55 : 0;
    const sign = s.team === team ? 1 : -1;
    value += sign * (near * near * 1.6 + guard);
  }
  return value;
}

// Run a whole shot instantly on a clone; used by the AI and the aim preview.
export function simulateShot(stones, team, angle, speed, turn, sweepPlan = 0) {
  const sim = cloneStones(stones);
  const shot = makeStone(team, RINK.hackX, RINK.centerY);
  shot.vx = Math.cos(angle) * speed;
  shot.vy = Math.sin(angle) * speed;
  shot.turn = turn;
  shot.delivered = true;
  sim.push(shot);
  const path = [{ x: shot.x, y: shot.y }];
  let t = 0;
  while (anyMoving(sim) && t < 30) {
    stepStones(sim, 1 / 60, sweepPlan, shot.id);
    t += 1 / 60;
    if (path.length < 400 && Math.hypot(shot.x - path[path.length - 1].x, shot.y - path[path.length - 1].y) > 14) {
      path.push({ x: shot.x, y: shot.y });
    }
  }
  // Hog-line rule: an untouched stone that stops short of the far hog line is removed.
  if (!shot.removed && !shot.touched && shot.x < RINK.hogX) shot.removed = true;
  return { stones: sim, shot, path };
}
