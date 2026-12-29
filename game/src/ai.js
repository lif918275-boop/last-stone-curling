// The Glacier skip: plans draws, guards, freezes and take-outs by simulation.
import { RINK, speedForWeight } from './config.js';
import { distToButton, evaluate, inHouse, scoreEnd, simulateShot } from './physics.js';

function angleTo(x, y) { return Math.atan2(y - RINK.centerY, x - RINK.hackX); }

// Candidate shot ideas for the current position, as aim points and weights.
function shotIdeas(stones, team, stonesLeft, hammer) {
  const ideas = [];
  const sc = scoreEnd(stones);
  const opp = stones.filter((s) => !s.removed && s.team !== team && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  const mine = stones.filter((s) => !s.removed && s.team === team && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  // Draws: to the button, and tucked behind cover on either side.
  ideas.push({ kind: 'draw', x: RINK.houseX, y: RINK.centerY, weight: 5.0 });
  ideas.push({ kind: 'draw', x: RINK.houseX - 34, y: RINK.centerY - 44, weight: 4.8 });
  ideas.push({ kind: 'draw', x: RINK.houseX - 34, y: RINK.centerY + 44, weight: 4.8 });
  ideas.push({ kind: 'draw', x: RINK.houseX + 30, y: RINK.centerY, weight: 5.3 });
  // Guards while the end is young or while protecting a count.
  if (stonesLeft >= 5 || (sc.team === team && sc.points > 0)) {
    ideas.push({ kind: 'guard', x: RINK.houseX - 205, y: RINK.centerY, weight: 3.9 });
    ideas.push({ kind: 'guard', x: RINK.houseX - 185, y: RINK.centerY - 52, weight: 4.0 });
    ideas.push({ kind: 'guard', x: RINK.houseX - 185, y: RINK.centerY + 52, weight: 4.0 });
  }
  // Take-outs and freezes on the opponent's best stones.
  for (const target of opp.slice(0, 3)) {
    ideas.push({ kind: 'takeout', x: target.x, y: target.y, weight: 7.6 });
    ideas.push({ kind: 'takeout', x: target.x, y: target.y, weight: 8.8 });
    ideas.push({ kind: 'freeze', x: target.x - 36, y: target.y, weight: 4.9 });
  }
  // With hammer and the last stone, only the count matters: draw for the win.
  if (hammer && stonesLeft === 1 && sc.team !== team) {
    ideas.length = 0;
    ideas.push({ kind: 'draw', x: RINK.houseX, y: RINK.centerY, weight: 5.0 });
    if (opp.length) ideas.push({ kind: 'takeout', x: opp[0].x, y: opp[0].y, weight: 7.4 });
  }
  if (!mine.length && !opp.length && stonesLeft === 8) {
    ideas.push({ kind: 'guard', x: RINK.houseX - 215, y: RINK.centerY, weight: 3.8 });
  }
  return ideas;
}

// Pick a shot by trying small variations of every idea and keeping the best
// resulting position. Difficulty adds execution noise, never cheating.
export function chooseAiShot(stones, team, stonesLeft, hammer, difficulty, rng) {
  const noise = [0.012, 0.006, 0.0025][difficulty] ?? 0.006;
  const spread = [0.55, 0.3, 0.14][difficulty] ?? 0.3;
  let best = null;
  for (const idea of shotIdeas(stones, team, stonesLeft, hammer)) {
    for (const dWeight of [-0.35, 0, 0.35]) {
      for (const turn of [-1, 1]) {
        // Aim off by the expected curl so the stone bends onto the target.
        const aimY = idea.y - turn * 26;
        const angle = angleTo(idea.x, aimY);
        const speed = speedForWeight(Math.max(1, Math.min(10, idea.weight + dWeight)));
        const result = simulateShot(stones, team, angle, speed, turn, 0.35);
        let value = evaluate(result.stones, team);
        if (idea.kind === 'guard' && (result.shot.removed || inHouse(result.shot))) value -= 1.6;
        if (idea.kind === 'draw' && result.shot.removed) value -= 2;
        if (!best || value > best.value) best = { value, angle, speed, turn, kind: idea.kind, weight: idea.weight + dWeight };
      }
    }
  }
  best.angle += (rng() - 0.5) * 2 * noise;
  best.speed *= 1 + (rng() - 0.5) * 0.02 * (spread / 0.3);
  best.sweepWhenShort = difficulty > 0;
  return best;
}

export function aiCallout(kind, rng) {
  const lines = {
    draw: ['Glacier calls the draw.', 'Glacier wants it on the button.', 'A quiet draw from Glacier.'],
    guard: ['Glacier puts up a guard.', 'Glacier guards the house.'],
    takeout: ['Glacier calls the take-out!', 'Glacier is going for the hit.'],
    freeze: ['Glacier freezes onto shot stone.'],
  };
  const list = lines[kind] || lines.draw;
  return list[Math.floor(rng() * list.length)];
}
