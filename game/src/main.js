// Last Stone: match flow, input, sweeping, and the render loop.
import { MATCH, RINK, SHOT, TEAMS, VIEW, speedForWeight } from './config.js';
import { anyMoving, cloneStones, inGuardZone, makeStone, scoreEnd, simulateShot, stepStones, stoneSpeed } from './physics.js';
import { aiCallout, chooseAiShot } from './ai.js';
import { RinkAudio } from './audio.js';
import { drawGame } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = new RinkAudio();
let seed = 987654321;
const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

const state = {
  phase: 'title', time: 0, paused: false, difficulty: 1,
  end: 1, scores: [0, 0], endScores: [], hammer: 0, turnTeam: 1,
  stones: [], stonesLeft: [MATCH.stonesPerTeam, MATCH.stonesPerTeam],
  aim: 0, weight: 5, turn: -1, previewPath: [],
  deliveredId: -1, sweeping: false, sweepHeld: false, brushTrail: [], particles: [],
  message: 'Welcome to the club.', subMessage: '', summaryLine: '', finalTitle: '',
  aiTimer: 0, aiPlan: null, snapshot: null, thrownThisEnd: 0, lastSweepSound: 0,
};
const keys = new Set();
let mouse = { x: 640, y: 360, down: false };

function setMessage(message, sub = '') {
  state.message = message; state.subMessage = sub;
  statusEl.textContent = message;
}
function stonesThrown() { return MATCH.stonesPerTeam * 2 - state.stonesLeft[0] - state.stonesLeft[1]; }

function startMatch() {
  state.end = 1; state.scores = [0, 0]; state.endScores = [];
  state.hammer = rng() > 0.5 ? 0 : 1;
  startEnd();
  setMessage(state.hammer === 0 ? 'You hold the hammer in end 1.' : 'Glacier holds the hammer in end 1.',
    'The team without hammer throws first. Last stone wins ends.');
}
function startEnd() {
  state.stones = []; state.brushTrail = []; state.particles = [];
  state.stonesLeft = [MATCH.stonesPerTeam, MATCH.stonesPerTeam];
  state.thrownThisEnd = 0;
  state.turnTeam = 1 - state.hammer;
  state.phase = 'aim'; state.aiTimer = 0; state.aiPlan = null;
  beginTurn();
}
function beginTurn() {
  state.aim = 0; state.weight = 5; state.turn = -1; state.sweeping = false;
  updatePreview();
  if (state.turnTeam === 0) {
    const left = state.stonesLeft[0];
    setMessage(`Your stone — ${left} left${state.hammer === 0 && left === 1 ? ' · THE HAMMER' : ''}`,
      'Aim with mouse/←→ · weight W/S/wheel · curl Q/E · Space to throw, hold to sweep.');
  } else {
    state.aiTimer = 1.15;
    state.aiPlan = chooseAiShot(state.stones, 1, state.stonesLeft[1], state.hammer === 1, state.difficulty, rng);
    setMessage(aiCallout(state.aiPlan.kind, rng), 'Glacier is in the hack…');
  }
}
function updatePreview() {
  if (state.phase !== 'aim' || state.turnTeam !== 0) { state.previewPath = []; return; }
  const result = simulateShot(state.stones, 0, state.aim, speedForWeight(state.weight), state.turn, 0);
  state.previewPath = result.path;
}
function throwStone(team, angle, speed, turn) {
  state.snapshot = cloneStones(state.stones);
  const stone = makeStone(team, RINK.hackX, RINK.centerY);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.turn = turn; stone.delivered = true;
  state.stones.push(stone);
  state.deliveredId = stone.id;
  state.stonesLeft[team]--;
  state.thrownThisEnd++;
  state.phase = 'sliding';
  state.previewPath = [];
  audio.ensure();
  setMessage(team === 0 ? 'Away she goes…' : 'Glacier delivers…',
    team === 0 ? 'Hold Space or the mouse to sweep: farther and straighter.' : '');
}
function finishShot() {
  const delivered = state.stones.find((s) => s.id === state.deliveredId);
  // Hog-line rule.
  if (delivered && !delivered.removed && !delivered.touched && delivered.x < RINK.hogX) {
    delivered.removed = true;
    setMessage('Hogged! The stone never crossed the hog line.', 'It is removed from play.');
    audio.chime(false);
  }
  // Free-guard-zone rule: early guards may not be removed by the opponent.
  if (state.thrownThisEnd <= 4 && state.snapshot) {
    const before = new Map(state.snapshot.map((s) => [s.id, s]));
    const violated = state.stones.some((s) => {
      const old = before.get(s.id);
      return old && s.team !== (delivered ? delivered.team : -1) && inGuardZone(old) && (s.removed || !inGuardZone(s));
    });
    if (violated) {
      state.stones = state.snapshot;
      setMessage('Free guard zone! That guard was protected.', 'Stones are restored; the thrown stone is removed.');
      audio.chime(false);
    }
  }
  state.deliveredId = -1; state.sweeping = false;
  audio.setSlide(0);
  if (state.stonesLeft[0] === 0 && state.stonesLeft[1] === 0) { finishEnd(); return; }
  state.turnTeam = 1 - state.turnTeam;
  state.phase = 'aim';
  beginTurn();
  const sc = scoreEnd(state.stones);
  if (sc.team !== -1 && state.turnTeam === 0) {
    state.subMessage = `${TEAMS[sc.team].name} counting ${sc.points}. ` + state.subMessage;
  }
}
function finishEnd() {
  const sc = scoreEnd(state.stones);
  const row = [0, 0];
  if (sc.team !== -1) {
    row[sc.team] = sc.points;
    state.scores[sc.team] += sc.points;
    state.hammer = 1 - sc.team;
    state.summaryLine = `${TEAMS[sc.team].name} scores ${sc.points} · hammer to ${TEAMS[state.hammer].name}`;
    audio.chime(sc.team === 0);
  } else {
    state.summaryLine = `Blank end · ${TEAMS[state.hammer].name} keeps the hammer`;
    audio.chime(false);
  }
  state.endScores[state.end - 1] = row;
  if (state.end >= MATCH.ends) {
    state.phase = 'over';
    if (state.scores[0] === state.scores[1]) {
      state.finalTitle = 'TIED — EXTRA END!';
      state.summaryLine = 'Dead level. One extra end decides it.';
      state.end = MATCH.ends; // replay the last end as the decider
      state.endScores.length = MATCH.ends - 1;
      state.phase = 'endSummary';
    } else {
      state.finalTitle = state.scores[0] > state.scores[1] ? '🏆 EMBER WINS!' : 'GLACIER WINS';
    }
  } else {
    state.phase = 'endSummary';
  }
  setMessage(state.summaryLine, '');
}
function nextEnd() {
  state.end++;
  startEnd();
  setMessage(`End ${state.end} — ${TEAMS[state.hammer].name} holds the hammer.`,
    `${TEAMS[state.turnTeam].name} throws first.`);
}

// --- deterministic showcase positions for screenshots (?shot=...) ---
function showcase(kind) {
  seed = 424242;
  state.scores = [3, 2]; state.end = 3; state.hammer = 0;
  state.endScores = [[2, 0], [0, 2], null, null];
  const placed = [
    [0, RINK.houseX - 18, RINK.centerY + 14], [1, RINK.houseX + 26, RINK.centerY - 30],
    [0, RINK.houseX - 58, RINK.centerY - 52], [1, RINK.houseX - 70, RINK.centerY + 58],
    [0, RINK.houseX - 205, RINK.centerY - 6], [1, RINK.houseX - 178, RINK.centerY + 66],
    [0, RINK.houseX + 62, RINK.centerY + 40], [1, RINK.houseX - 96, RINK.centerY - 8],
  ];
  state.stones = placed.map(([team, x, y]) => { const s = makeStone(team, x, y); s.spin = x * 0.01; return s; });
  state.stonesLeft = [4, 4]; state.thrownThisEnd = 8;
  // A visible brush trail sweeping toward the house.
  state.brushTrail = [];
  for (let i = 0; i < 26; i++) {
    state.brushTrail.push({ x: 560 + i * 13, y: RINK.centerY + 66 - i * 2.4, angle: -0.18, age: i * 0.07 });
  }
  if (kind === 'cover' || kind === 'aim') {
    state.phase = 'aim'; state.turnTeam = 0; state.aim = -0.028; state.weight = 5.4; state.turn = -1;
    setMessage('Your stone — 4 left · hammer in hand', 'Draw around the guard and sit on the button.');
    updatePreview();
  } else if (kind === 'sweep') {
    state.phase = 'sliding'; state.turnTeam = 0; state.sweeping = true;
    const s = makeStone(0, 896, RINK.centerY + 4);
    s.vx = 150; s.vy = -12; s.turn = -1; s.delivered = true;
    state.stones.push(s); state.deliveredId = s.id; state.stonesLeft = [3, 4];
    setMessage('Away she goes…', 'Hold Space or the mouse to sweep: farther and straighter.');
  } else if (kind === 'score') {
    state.phase = 'endSummary'; state.end = 3;
    state.endScores = [[2, 0], [0, 2], [1, 0], null];
    state.scores = [3, 2];
    state.summaryLine = 'EMBER scores 1 · hammer to GLACIER';
    setMessage(state.summaryLine, '');
  }
}

// --- input ---
function toGame(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / VIEW.width, rect.height / VIEW.height);
  const ox = (rect.width - VIEW.width * scale) / 2, oy = (rect.height - VIEW.height * scale) / 2;
  return { x: (clientX - rect.left - ox) / scale, y: (clientY - rect.top - oy) / scale };
}
canvas.addEventListener('pointermove', (e) => {
  mouse = { ...toGame(e.clientX, e.clientY), down: mouse.down };
  if (state.phase === 'aim' && state.turnTeam === 0 && mouse.x > RINK.hackX + 60) {
    state.aim = Math.max(-SHOT.maxAim, Math.min(SHOT.maxAim,
      Math.atan2(mouse.y - RINK.centerY, mouse.x - RINK.hackX)));
    updatePreview();
  }
});
canvas.addEventListener('pointerdown', (e) => {
  audio.ensure();
  mouse = { ...toGame(e.clientX, e.clientY), down: true };
  if (state.phase === 'title') { startMatch(); return; }
  if (state.phase === 'endSummary') { nextEnd(); return; }
  if (state.phase === 'over') { startMatch(); return; }
  if (state.phase === 'aim' && state.turnTeam === 0) {
    if (mouse.x > 1046 && mouse.y > 642) throwStone(0, state.aim, speedForWeight(state.weight), state.turn);
  }
});
window.addEventListener('pointerup', () => { mouse.down = false; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (state.phase === 'aim' && state.turnTeam === 0) {
    state.weight = Math.max(1, Math.min(10, state.weight - Math.sign(e.deltaY) * 0.25));
    updatePreview();
  }
}, { passive: false });
window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  keys.add(key);
  audio.ensure();
  if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) e.preventDefault();
  if (key === 'p') state.paused = !state.paused;
  if (key === 'm') { audio.muted = !audio.muted; setMessage(audio.muted ? 'Sound off.' : 'Sound on.', state.subMessage); }
  if (key === 'r' && state.phase !== 'title') startMatch();
  if (['1', '2', '3'].includes(key)) {
    state.difficulty = Number(key) - 1;
    setMessage(`Glacier difficulty: ${['club', 'provincial', 'skip'][state.difficulty]}.`, state.subMessage);
  }
  if (state.phase === 'title' && (key === ' ' || key === 'enter')) startMatch();
  else if (state.phase === 'endSummary' && (key === ' ' || key === 'enter')) nextEnd();
  else if (state.phase === 'over' && (key === ' ' || key === 'enter')) startMatch();
  else if (state.phase === 'aim' && state.turnTeam === 0) {
    if (key === 'q') { state.turn = -1; updatePreview(); }
    if (key === 'e') { state.turn = 1; updatePreview(); }
    if (key === ' ' || key === 'enter') throwStone(0, state.aim, speedForWeight(state.weight), state.turn);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function pollKeys(dt) {
  if (state.phase !== 'aim' || state.turnTeam !== 0) return;
  let changed = false;
  if (keys.has('arrowleft') || keys.has('a')) { state.aim = Math.max(-SHOT.maxAim, state.aim - 0.045 * dt); changed = true; }
  if (keys.has('arrowright') || keys.has('d')) { state.aim = Math.min(SHOT.maxAim, state.aim + 0.045 * dt); changed = true; }
  if (keys.has('w') || keys.has('arrowup')) { state.weight = Math.min(10, state.weight + 2.4 * dt); changed = true; }
  if (keys.has('s') || keys.has('arrowdown')) { state.weight = Math.max(1, state.weight - 2.4 * dt); changed = true; }
  if (changed) updatePreview();
}

function spawnSpray(x, y, n, color, spread = 90) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      x, y, vx: (rng() - 0.5) * spread, vy: (rng() - 0.5) * spread - 20,
      age: 0, life: 0.4 + rng() * 0.5, size: 1 + rng() * 2.4, color,
    });
  }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.floor(canvas.clientWidth * dpr), h = Math.floor(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  if (!state.paused) {
    state.time += dt;
    pollKeys(dt);
    for (const p of state.brushTrail) p.age += dt;
    state.brushTrail = state.brushTrail.filter((p) => p.age < 2.6);
    for (const p of state.particles) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt; }
    state.particles = state.particles.filter((p) => p.age < p.life);

    if (state.phase === 'aim' && state.turnTeam === 1 && state.aiPlan) {
      state.aiTimer -= dt;
      if (state.aiTimer <= 0) {
        const plan = state.aiPlan; state.aiPlan = null;
        throwStone(1, plan.angle, plan.speed, plan.turn);
        state.aiSweep = plan.sweepWhenShort;
      }
    }
    if (state.phase === 'sliding') {
      const delivered = state.stones.find((s) => s.id === state.deliveredId);
      const wantSweep = state.turnTeam === 0
        ? (keys.has(' ') || mouse.down)
        : (state.aiSweep && delivered && stoneSpeed(delivered) < 190 && delivered.x < RINK.houseX - 60);
      state.sweeping = Boolean(wantSweep && delivered && stoneSpeed(delivered) > 30);
      const events = stepStones(state.stones, dt, state.sweeping ? 1 : 0, state.deliveredId);
      for (const ev of events) {
        if (ev.impact > 24) { audio.clack(ev.impact); spawnSpray(ev.x, ev.y, Math.min(16, ev.impact / 14), '#ffffff'); }
      }
      if (delivered && !delivered.removed) {
        const speed = stoneSpeed(delivered);
        audio.setSlide(speed / 2600);
        if (state.sweeping) {
          const ux = delivered.vx / (speed || 1), uy = delivered.vy / (speed || 1);
          state.brushTrail.push({ x: delivered.x + ux * 30, y: delivered.y + uy * 30, angle: Math.atan2(uy, ux), age: 0 });
          if (state.brushTrail.length > 240) state.brushTrail.shift();
          spawnSpray(delivered.x + ux * 30, delivered.y + uy * 30, 2, '#eaf6fb', 60);
          if (state.time - state.lastSweepSound > 0.24) { audio.sweep(); state.lastSweepSound = state.time; }
        }
      }
      if (!anyMoving(state.stones)) finishShot();
    }
  }
  const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0a1622'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - VIEW.width * scale) / 2, (canvas.height - VIEW.height * scale) / 2);
  drawGame(ctx, state);
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) showcase(shot);
requestAnimationFrame(frame);
