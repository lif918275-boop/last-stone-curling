// Canvas rendering: the sheet from above, stones, brush trail, and scoreboard.
import { MATCH, RINK, TEAMS, VIEW, weightLabel } from './config.js';
import { distToButton, inHouse, scoreEnd } from './physics.js';

let icePattern = null;
function makeIce() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#dceef5'; g.fillRect(0, 0, 512, 512);
  let seed = 1234567;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(150,190,210,0.35)';
    g.fillRect(rand() * 512, rand() * 512, 1.6, 1.6);
  }
  g.strokeStyle = 'rgba(170,205,225,0.35)';
  for (let i = 0; i < 46; i++) {
    g.beginPath();
    const y = rand() * 512;
    g.moveTo(rand() * 200, y); g.lineTo(300 + rand() * 212, y + (rand() - 0.5) * 26);
    g.stroke();
  }
  return c;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function drawSheet(g, state) {
  const grad = g.createLinearGradient(0, RINK.top, 0, RINK.bottom);
  grad.addColorStop(0, '#e8f4f9'); grad.addColorStop(0.5, '#d7ecf4'); grad.addColorStop(1, '#c9e2ee');
  g.fillStyle = '#10283c'; g.fillRect(0, 0, VIEW.width, VIEW.height);
  // Arena boards with original rink-side lettering.
  g.fillStyle = '#16344d'; g.fillRect(0, 92, VIEW.width, 26); g.fillRect(0, 602, VIEW.width, 26);
  g.font = '700 15px system-ui, sans-serif'; g.textAlign = 'center';
  const boards = ['LAST STONE CURLING CLUB', 'SWEEP HARD', 'EMBER vs GLACIER', 'EST. ON THIN ICE', 'HURRY HARD'];
  boards.forEach((text, i) => {
    g.fillStyle = i % 2 ? '#7fb6d4' : '#e8f4f9';
    g.fillText(text, 150 + i * 250, 110);
    g.fillStyle = i % 2 ? '#e8f4f9' : '#7fb6d4';
    g.fillText(boards[(i + 2) % boards.length], 150 + i * 250, 620);
  });
  g.fillStyle = grad;
  roundRect(g, RINK.left, RINK.top, RINK.right - RINK.left, RINK.bottom - RINK.top, 14); g.fill();
  if (!icePattern) icePattern = makeIce();
  g.save();
  roundRect(g, RINK.left, RINK.top, RINK.right - RINK.left, RINK.bottom - RINK.top, 14); g.clip();
  g.globalAlpha = 0.55;
  g.fillStyle = g.createPattern(icePattern, 'repeat');
  g.fillRect(RINK.left, RINK.top, RINK.right - RINK.left, RINK.bottom - RINK.top);
  g.globalAlpha = 1;
  // Centre line and side lines.
  g.strokeStyle = 'rgba(90,140,175,0.55)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(RINK.left, RINK.centerY); g.lineTo(RINK.right, RINK.centerY); g.stroke();
  // Hog lines and back line.
  for (const [x, color, w] of [[RINK.hogX, '#c0392b', 7], [300, '#c0392b', 7], [RINK.backX, '#24507a', 4]]) {
    g.strokeStyle = color; g.lineWidth = w;
    g.beginPath(); g.moveTo(x, RINK.top + 4); g.lineTo(x, RINK.bottom - 4); g.stroke();
  }
  g.fillStyle = 'rgba(36,80,122,0.75)'; g.font = '700 13px system-ui, sans-serif';
  g.fillText('HOG LINE', RINK.hogX, RINK.top + 22);
  g.fillText('BACK LINE', RINK.backX - 6, RINK.bottom - 12);
  // The house: blue, white, red rings around the button.
  const ringColors = ['#2e6fb0', '#f4f9fb', '#c0392b', '#f4f9fb'];
  RINK.houseRadii.forEach((r, i) => {
    g.beginPath(); g.arc(RINK.houseX, RINK.centerY, r, 0, Math.PI * 2);
    g.fillStyle = ringColors[i]; g.fill();
    g.strokeStyle = 'rgba(20,50,80,0.35)'; g.lineWidth = 1.5; g.stroke();
  });
  g.beginPath(); g.arc(RINK.houseX, RINK.centerY, 5, 0, Math.PI * 2);
  g.fillStyle = '#24507a'; g.fill();
  // Tee line through the house.
  g.strokeStyle = 'rgba(36,80,122,0.5)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(RINK.teeX, RINK.centerY - 150); g.lineTo(RINK.teeX, RINK.centerY + 150); g.stroke();
  // Hacks at the delivery end.
  for (const dy of [-26, 26]) {
    g.fillStyle = '#33475c';
    roundRect(g, RINK.hackX - 42, RINK.centerY + dy - 7, 34, 14, 5); g.fill();
  }
  g.fillStyle = 'rgba(36,80,122,0.75)';
  g.fillText('HACK', RINK.hackX - 25, RINK.centerY - 48);
  g.restore();
  g.strokeStyle = '#7fb6d4'; g.lineWidth = 3;
  roundRect(g, RINK.left, RINK.top, RINK.right - RINK.left, RINK.bottom - RINK.top, 14); g.stroke();
}

function drawStone(g, s, counting, time) {
  const team = TEAMS[s.team];
  g.save();
  g.translate(s.x, s.y);
  g.beginPath(); g.ellipse(3, 6, RINK.stoneRadius, RINK.stoneRadius * 0.72, 0, 0, Math.PI * 2);
  g.fillStyle = 'rgba(20,50,80,0.28)'; g.fill();
  const body = g.createRadialGradient(-6, -7, 3, 0, 0, RINK.stoneRadius + 2);
  body.addColorStop(0, '#f2f5f7'); body.addColorStop(0.55, '#b9c4cc'); body.addColorStop(1, '#7e8b94');
  g.beginPath(); g.arc(0, 0, RINK.stoneRadius, 0, Math.PI * 2);
  g.fillStyle = body; g.fill();
  g.strokeStyle = '#5d6a72'; g.lineWidth = 1.6; g.stroke();
  g.beginPath(); g.arc(0, 0, RINK.stoneRadius - 4.5, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(90,105,115,0.6)'; g.lineWidth = 2.4; g.stroke();
  // Coloured handle, rotating with the stone's turn.
  g.rotate(s.spin);
  g.beginPath(); g.arc(0, 0, 9.5, 0, Math.PI * 2);
  g.fillStyle = team.main; g.fill();
  g.strokeStyle = team.dark; g.lineWidth = 1.6; g.stroke();
  g.fillStyle = team.dark;
  roundRect(g, -8, -3.2, 16, 6.4, 3); g.fill();
  g.fillStyle = team.light;
  roundRect(g, -8, -3.2, 16, 2.4, 1.2); g.fill();
  g.restore();
  if (counting) {
    g.beginPath(); g.arc(s.x, s.y, RINK.stoneRadius + 5 + Math.sin(time * 4) * 1.4, 0, Math.PI * 2);
    g.strokeStyle = '#f7c948'; g.lineWidth = 3; g.stroke();
  }
}

function drawTrailAndBrush(g, state) {
  // The polished brush trail left behind a swept stone.
  for (const p of state.brushTrail) {
    const a = Math.max(0, 1 - p.age / 2.6);
    g.beginPath(); g.ellipse(p.x, p.y, 26, 13, p.angle, 0, Math.PI * 2);
    g.fillStyle = `rgba(255,255,255,${0.34 * a})`; g.fill();
    g.strokeStyle = `rgba(140,190,220,${0.5 * a})`; g.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(p.x - Math.cos(p.angle) * 20 - Math.sin(p.angle) * i * 5, p.y - Math.sin(p.angle) * 20 + Math.cos(p.angle) * i * 5);
      g.lineTo(p.x + Math.cos(p.angle) * 20 - Math.sin(p.angle) * i * 5, p.y + Math.sin(p.angle) * 20 + Math.cos(p.angle) * i * 5);
      g.stroke();
    }
  }
  // Ice spray particles.
  for (const p of state.particles) {
    g.globalAlpha = Math.max(0, 1 - p.age / p.life);
    g.fillStyle = p.color;
    g.beginPath(); g.arc(p.x, p.y, p.size, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  // The broom itself, scrubbing ahead of the delivered stone while sweeping.
  const s = state.stones.find((st) => st.id === state.deliveredId && !st.removed);
  if (s && state.sweeping && state.phase === 'sliding') {
    const speed = Math.hypot(s.vx, s.vy) || 1;
    const ux = s.vx / speed, uy = s.vy / speed;
    const wob = Math.sin(state.time * 34) * 15;
    const bx = s.x + ux * 34 - uy * wob, by = s.y + uy * 34 + ux * wob;
    g.save(); g.translate(bx, by); g.rotate(Math.atan2(uy, ux));
    g.strokeStyle = '#8a5a2b'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(6, 0); g.lineTo(64, -34); g.stroke();
    g.fillStyle = TEAMS[s.team].main;
    roundRect(g, -8, -17, 17, 34, 5); g.fill();
    g.strokeStyle = '#f4d35e'; g.lineWidth = 2;
    for (let i = -14; i <= 14; i += 4) { g.beginPath(); g.moveTo(-8, i); g.lineTo(-16, i + 3); g.stroke(); }
    g.restore();
    g.font = '800 17px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.fillText('SWEEP! SWEEP!', s.x, s.y - 42);
  }
}

function drawAim(g, state) {
  if (state.phase !== 'aim' || state.turnTeam !== 0) return;
  const pts = state.previewPath;
  if (pts && pts.length > 1) {
    g.save();
    g.setLineDash([2, 11]); g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) g.lineTo(p.x, p.y);
    g.stroke();
    g.setLineDash([]);
    const end = pts[pts.length - 1];
    g.beginPath(); g.arc(end.x, end.y, RINK.stoneRadius, 0, Math.PI * 2);
    g.strokeStyle = TEAMS[0].main; g.lineWidth = 3; g.stroke();
    g.beginPath(); g.moveTo(end.x - 8, end.y); g.lineTo(end.x + 8, end.y);
    g.moveTo(end.x, end.y - 8); g.lineTo(end.x, end.y + 8); g.stroke();
    g.restore();
  }
  // Broom target marker where the player is aiming.
  const tx = RINK.houseX, ty = RINK.centerY + Math.tan(state.aim) * (RINK.houseX - RINK.hackX);
  g.strokeStyle = '#f7c948'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(tx - 13, ty); g.lineTo(tx + 13, ty);
  g.moveTo(tx, ty - 13); g.lineTo(tx, ty + 13); g.stroke();
}

function drawScoreboard(g, state) {
  g.fillStyle = 'rgba(8,24,40,0.94)';
  roundRect(g, 24, 12, VIEW.width - 48, 72, 14); g.fill();
  g.strokeStyle = '#2c5878'; g.lineWidth = 2; g.stroke();
  g.textAlign = 'left';
  g.font = '900 30px system-ui, sans-serif'; g.fillStyle = '#ffffff';
  g.fillText('LAST STONE', 44, 48);
  g.font = '600 14px system-ui, sans-serif'; g.fillStyle = '#9fc6de';
  g.fillText('a curling duel · 4 ends · 8 stones each', 46, 70);
  // Team panels with score, hammer, and stones remaining.
  TEAMS.forEach((team, i) => {
    const x = 430 + i * 330;
    const active = state.turnTeam === i && state.phase !== 'over';
    g.fillStyle = active ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.05)';
    roundRect(g, x, 20, 312, 56, 10); g.fill();
    g.fillStyle = team.main; g.beginPath(); g.arc(x + 28, 48, 15, 0, Math.PI * 2); g.fill();
    g.fillStyle = team.dark; roundRect(g, x + 19, 44.5, 18, 7, 3); g.fill();
    g.fillStyle = '#ffffff'; g.font = '800 21px system-ui, sans-serif';
    g.fillText(team.name, x + 52, 44);
    g.font = '600 13px system-ui, sans-serif'; g.fillStyle = '#9fc6de';
    g.fillText(i === 0 ? 'you' : `AI · ${['club', 'provincial', 'skip'][state.difficulty]}`, x + 52, 64);
    g.textAlign = 'right';
    g.font = '900 40px system-ui, sans-serif'; g.fillStyle = '#ffffff';
    g.fillText(String(state.scores[i]), x + 238, 62);
    g.textAlign = 'left';
    if (state.hammer === i) {
      g.font = '800 15px system-ui, sans-serif'; g.fillStyle = '#f7c948';
      g.fillText('🔨 HAMMER', x + 246, 40);
    }
    // Stones remaining as little handles.
    for (let n = 0; n < MATCH.stonesPerTeam; n++) {
      g.beginPath(); g.arc(x + 252 + (n % 4) * 15, 56 + Math.floor(n / 4) * 13, 5.5, 0, Math.PI * 2);
      g.fillStyle = n < state.stonesLeft[i] ? team.main : 'rgba(255,255,255,0.18)';
      g.fill();
    }
  });
  g.textAlign = 'right';
  g.font = '900 22px system-ui, sans-serif'; g.fillStyle = '#f7c948';
  g.fillText(`END ${Math.min(state.end, MATCH.ends)}/${MATCH.ends}`, 410, 44);
  const sc = scoreEnd(state.stones);
  g.font = '700 14px system-ui, sans-serif'; g.fillStyle = '#cfe8f5';
  g.fillText(sc.team === -1 ? 'house empty' : `${TEAMS[sc.team].name} +${sc.points}`, 410, 68);
}

function drawControls(g, state) {
  g.fillStyle = 'rgba(8,24,40,0.94)';
  roundRect(g, 24, 632, VIEW.width - 48, 76, 14); g.fill();
  g.strokeStyle = '#2c5878'; g.lineWidth = 2; g.stroke();
  g.textAlign = 'left';
  g.font = '700 16px system-ui, sans-serif'; g.fillStyle = '#ffffff';
  g.fillText(state.message, 44, 660);
  g.font = '500 14px system-ui, sans-serif'; g.fillStyle = '#9fc6de';
  g.fillText(state.subMessage, 44, 686);
  if (state.phase === 'aim' && state.turnTeam === 0) {
    // Weight gauge.
    const x = 760, y = 648, w = 250;
    g.font = '700 13px system-ui, sans-serif'; g.fillStyle = '#cfe8f5';
    g.fillText(`WEIGHT ${state.weight.toFixed(1)} · ${weightLabel(state.weight)}`, x, y - 6);
    const grad = g.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#3fa7d6'); grad.addColorStop(0.55, '#f7c948'); grad.addColorStop(1, '#e4572e');
    g.fillStyle = 'rgba(255,255,255,0.15)'; roundRect(g, x, y, w, 16, 8); g.fill();
    g.fillStyle = grad; roundRect(g, x, y, w * (state.weight - 1) / 9, 16, 8); g.fill();
    for (let n = 1; n <= 10; n++) {
      g.fillStyle = 'rgba(8,24,40,0.7)';
      g.fillRect(x + w * (n - 1) / 9 - 1, y, 2, 16);
    }
    // Curl indicator.
    g.fillStyle = '#cfe8f5'; g.font = '700 13px system-ui, sans-serif';
    g.fillText(state.turn < 0 ? 'CURL ◀ in-turn' : 'CURL out-turn ▶', x, y + 42);
    // Throw button.
    const bx = 1046, by = 642;
    g.fillStyle = TEAMS[0].main; roundRect(g, bx, by, 190, 52, 12); g.fill();
    g.fillStyle = '#ffffff'; g.font = '900 22px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText('THROW ⏎', bx + 95, by + 34);
    g.textAlign = 'left';
  } else if (state.phase === 'sliding') {
    g.font = '800 18px system-ui, sans-serif'; g.fillStyle = '#f7c948'; g.textAlign = 'right';
    g.fillText(state.turnTeam === 0 ? 'HOLD SPACE / MOUSE TO SWEEP' : 'GLACIER IS SWEEPING…', 1236, 676);
    g.textAlign = 'left';
  }
}

function drawOverlay(g, state) {
  if (state.phase === 'title') {
    g.fillStyle = 'rgba(6,18,32,0.72)'; g.fillRect(0, 0, VIEW.width, VIEW.height);
    g.textAlign = 'center';
    g.font = '900 84px system-ui, sans-serif'; g.fillStyle = '#ffffff';
    g.fillText('LAST STONE', 640, 250);
    g.font = '600 24px system-ui, sans-serif'; g.fillStyle = '#f7c948';
    g.fillText('Four ends. Eight stones. The hammer decides.', 640, 296);
    g.font = '500 20px system-ui, sans-serif'; g.fillStyle = '#cfe8f5';
    const lines = [
      'Aim with the mouse or ← → · weight with W / S or the wheel',
      'Curl with Q / E · throw with Space · hold Space to sweep',
      'Closest stone counts. Guards are protected early. Mind the hog line!',
      'Difficulty: 1 club · 2 provincial · 3 skip',
    ];
    lines.forEach((line, i) => g.fillText(line, 640, 356 + i * 34));
    g.fillStyle = TEAMS[0].main; roundRect(g, 490, 512, 300, 62, 14); g.fill();
    g.fillStyle = '#ffffff'; g.font = '900 28px system-ui, sans-serif';
    g.fillText('STEP ON THE ICE', 640, 552);
  }
  if (state.phase === 'endSummary' || state.phase === 'over') {
    g.fillStyle = 'rgba(6,18,32,0.66)'; g.fillRect(0, 0, VIEW.width, VIEW.height);
    g.fillStyle = 'rgba(10,32,54,0.97)';
    roundRect(g, 340, 168, 600, 384, 20); g.fill();
    g.strokeStyle = '#f7c948'; g.lineWidth = 3; g.stroke();
    g.textAlign = 'center';
    g.font = '900 44px system-ui, sans-serif'; g.fillStyle = '#ffffff';
    g.fillText(state.phase === 'over' ? state.finalTitle : `END ${state.end} COMPLETE`, 640, 238);
    g.font = '600 22px system-ui, sans-serif'; g.fillStyle = '#f7c948';
    g.fillText(state.summaryLine, 640, 282);
    // Per-end score table.
    g.font = '700 19px system-ui, sans-serif';
    const cols = MATCH.ends;
    const x0 = 640 - (cols + 1) * 52;
    g.fillStyle = '#9fc6de'; g.fillText('END', x0, 336);
    for (let e = 0; e < cols; e++) g.fillText(String(e + 1), x0 + (e + 1) * 104, 336);
    TEAMS.forEach((team, i) => {
      const y = 382 + i * 46;
      g.fillStyle = team.main; g.beginPath(); g.arc(x0 - 58, y - 7, 12, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.fillText(team.name, x0, y);
      for (let e = 0; e < cols; e++) {
        const v = state.endScores[e] ? state.endScores[e][i] : null;
        g.fillStyle = v ? '#f7c948' : '#cfe8f5';
        g.fillText(v === null ? '–' : String(v), x0 + (e + 1) * 104, y);
      }
    });
    g.font = '900 30px system-ui, sans-serif'; g.fillStyle = '#ffffff';
    g.fillText(`${TEAMS[0].name} ${state.scores[0]} — ${state.scores[1]} ${TEAMS[1].name}`, 640, 486);
    g.font = '600 18px system-ui, sans-serif'; g.fillStyle = '#9fc6de';
    g.fillText(state.phase === 'over' ? 'Press R or click for a rematch' : 'Click or press Space for the next end', 640, 524);
  }
  if (state.paused) {
    g.fillStyle = 'rgba(6,18,32,0.6)'; g.fillRect(0, 0, VIEW.width, VIEW.height);
    g.textAlign = 'center'; g.font = '900 54px system-ui, sans-serif'; g.fillStyle = '#ffffff';
    g.fillText('PAUSED', 640, 370);
  }
}

export function drawGame(g, state) {
  drawSheet(g, state);
  drawAim(g, state);
  drawTrailAndBrush(g, state);
  const counting = new Set(scoreEnd(state.stones).counting.map((s) => s.id));
  const sorted = [...state.stones].filter((s) => !s.removed)
    .sort((a, b) => distToButton(b) - distToButton(a));
  for (const s of sorted) drawStone(g, s, counting.has(s.id) && inHouse(s), state.time);
  // Stone in hand at the hack while aiming.
  if (state.phase === 'aim') {
    drawStone(g, { x: RINK.hackX, y: RINK.centerY, team: state.turnTeam, spin: state.turn * 0.6 }, false, state.time);
  }
  drawScoreboard(g, state);
  drawControls(g, state);
  drawOverlay(g, state);
}
