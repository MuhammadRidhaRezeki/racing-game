// shots.js — the screenshot scenes: deterministic race setups the maker
// photographs with a headless browser (?shot=race etc.), plus the autopilot
// that drives the player's car in those scenes. These are real renders of
// the game's own code, not composites — the scene only sets the race up and
// lets it play.

import { PLAYER_CARS, RACE_LAPS } from './config.js';
import { sampleAt } from './track.js';

/** The player's car, chased by the same steering the AI uses. */
export function autopilotInput(race) {
  const track = race.track;
  const player = race.cars.find((c) => c.isPlayer);
  const count = track.count;
  const lookahead = Math.floor(4 + player.speed * 0.03);
  const target = track.samples[(player.sample + lookahead) % count];
  let maxCurve = 0.0004;
  for (let o = 4; o < 34; o += 2) {
    const c = track.samples[(player.sample + o) % count].curve;
    if (c > maxCurve) maxCurve = c;
  }
  const targetSpeed = Math.min(Math.sqrt(380 / maxCurve), player.def.topSpeed);
  // Aim a touch inside the centreline, like a driver taking the racing line.
  const aimX = target.x + -Math.sin(target.angle) * -10;
  const aimY = target.y + Math.cos(target.angle) * -10;
  const want = Math.atan2(aimY - player.y, aimX - player.x);
  let diff = want - player.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const throttle = player.speed > targetSpeed * 1.05 ? 0 : 1;
  // Kick the tail out on sharp corners, like a player would: handbrake in,
  // smoke out, and the screenshot shows a real drift.
  const brake = Math.abs(diff) > 0.45 && player.speed > 190;
  // The same shape the keyboard input has: named actions, not raw numbers,
  // so updateRace drives the autopilot exactly like a player.
  return {
    action(name) {
      if (name === 'up') return throttle > 0;
      if (name === 'down') return throttle < 0;
      if (name === 'left') return steer < -0.05;
      if (name === 'right') return steer > 0.05;
      if (name === 'brake') return brake;
      return false;
    },
    tapped() {
      return false;
    },
    mouse: { x: 0, y: 0, down: false, clicked: false },
  };
}

/**
 * Place the field for a scene. `progress` is where the player sits on the
 * lap (0..1), `crossings` how many times it has crossed the line already.
 */
function placeField(race, progress, crossings, lead = false) {
  const track = race.track;
  const count = track.count;
  // Rivals around the player: one just ahead, the rest just behind, so the
  // screenshots show a real fight instead of an empty road. With `lead` the
  // whole field sits well behind the player, so the player wins the scene.
  const aiOffsets = lead
    ? [-0.03, -0.045, -0.06, -0.075, -0.09]
    : [0.005, -0.004, -0.008, -0.012, -0.016];
  let ai = 0;
  race.cars.forEach((car, i) => {
    const p = car.isPlayer ? progress : progress + aiOffsets[ai++ % aiOffsets.length];
    const s = sampleAt(track, p);
    const lateral = (i % 2 === 0 ? -1 : 1) * 18;
    car.x = s.x + -Math.sin(s.angle) * lateral;
    car.y = s.y + Math.cos(s.angle) * lateral;
    car.heading = s.angle;
    car.vx = Math.cos(s.angle) * 300;
    car.vy = Math.sin(s.angle) * 300;
    car.speed = 300;
    car.sample = Math.floor(((p % 1) + 1) % 1 * count) % count;
    car.crossings = crossings;
    car.lapStart = 0;
    car.finished = false;
    car.finishTime = null;
    car.totalProgress = crossings * count + car.sample;
    // Plausible lap history, a different pace per car — the results table
    // shows a real spread, not one number copied six times.
    const base = car.isPlayer ? 51.9 : 52.3 + ai * 0.38;
    car.lapTimes = crossings >= 2 ? [base + 0.55, base].slice(0, crossings - 1) : [];
    car.bestLap = car.lapTimes.length > 0 ? Math.min(...car.lapTimes) : null;
  });
}

/** Set up one named scene. Called once, before the first frame. */
export function applyShotScene(race, name) {
  if (name === 'title') {
    race.state = 'title';
    race.selectedCar = 0;
    return;
  }
  if (name === 'grid') {
    // Countdown, cars on the grid, checkered line right ahead.
    race.startCountdown();
    race.countdown = 2.4;
    return;
  }
  if (name === 'race') {
    // Lap 2, mid-pack on the main straight, flat out past the start line.
    race.state = 'racing';
    race.time = 61.4;
    placeField(race, 0.03, 1);
    return;
  }
  if (name === 'drift') {
    // Into the first hairpin, player sliding through it with smoke: the
    // car starts yawed outward at speed, so the autopilot has to catch the
    // slide with the handbrake and the tyres smoke.
    race.state = 'racing';
    race.time = 88.7;
    placeField(race, 0.24, 1);
    const player = race.cars.find((c) => c.isPlayer);
    player.heading += 0.6;
    player.vx = Math.cos(player.heading) * 300;
    player.vy = Math.sin(player.heading) * 300;
    player.drifting = true;
    return;
  }
  if (name === 'finish') {
    // Final lap: the player leads onto the main straight, line in sight.
    race.state = 'racing';
    race.time = 148.2;
    placeField(race, 0.96, RACE_LAPS, true);
    return;
  }
}
