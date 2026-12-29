// Shared rink geometry and match constants for Last Stone.
export const VIEW = { width: 1280, height: 720 };
export const RINK = {
  left: 56, right: 1224, top: 118, bottom: 602,
  centerY: 360, hackX: 168, houseX: 1046,
  hogX: 872, backX: 1188, teeX: 1046,
  houseRadii: [112, 82, 52, 22],
  stoneRadius: 16,
};
export const TEAMS = [
  { id: 0, name: 'EMBER', short: 'EMB', main: '#e4572e', dark: '#8f2d12', light: '#ffb59d' },
  { id: 1, name: 'GLACIER', short: 'GLA', main: '#1d7fb8', dark: '#0d4a70', light: '#a8dcf5' },
];
export const MATCH = { ends: 4, stonesPerTeam: 8 };
export const PHYSICS = {
  friction: 62,          // px/s^2 of ice deceleration
  sweepFriction: 0.86,   // sweeping roughly halves the drag
  curl: 3.4,            // lateral px/s^2 at full turn, grows as the stone slows
  sweepCurl: 0.32,       // sweeping straightens the line
  restitution: 0.93,
  stopSpeed: 4,
};
export const SHOT = { minSpeed: 174, maxSpeed: 525, maxAim: 0.16 };
export function speedForWeight(weight) {
  return SHOT.minSpeed + (SHOT.maxSpeed - SHOT.minSpeed) * (weight - 1) / 9;
}
export function weightLabel(weight) {
  if (weight < 4.4) return 'guard weight';
  if (weight < 5.5) return 'draw weight';
  if (weight < 6.3) return 'firm draw';
  if (weight < 8.0) return 'hit weight';
  return 'peel weight';
}
