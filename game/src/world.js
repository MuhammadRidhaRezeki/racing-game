// world.js — the race itself: car physics, the AI field, lap counting,
// boost pads, particles and the title → countdown → race → results flow.

import {
  RACE_LAPS,
  FIELD_SIZE,
  AI_CARS,
  BOOST_PADS,
  TRACK_HALF_WIDTH,
} from './config.js';
import { nearestSample, sampleAt } from './track.js';
import { makeRandom } from './random.js';

const CAR_RADIUS = 15;
const CAR_HALF_LENGTH = 20;

/** Build one car (player or AI) on the grid. */
function makeCar(def, isPlayer, gridSlot, track) {
  // Grid slots a full car-length apart, staggered across the track.
  const progress = 0.985 - gridSlot * 0.009;
  const lateral = (gridSlot % 2 === 0 ? -1 : 1) * 22;
  const start = sampleAt(track, progress);
  const x = start.x + -Math.sin(start.angle) * lateral;
  const y = start.y + Math.cos(start.angle) * lateral;
  return {
    def,
    name: isPlayer ? 'You' : def.name,
    isPlayer,
    color: def.color,
    dark: def.dark,
    number: def.number,
    x,
    y,
    heading: start.angle,
    vx: 0,
    vy: 0,
    speed: 0,
    sample: Math.floor(progress * track.count) % track.count,
    crossings: 0,
    lapTimes: [],
    bestLap: null,
    lapStart: 0,
    finished: false,
    finishTime: null,
    position: gridSlot + 1,
    // Each AI holds its own line through corners; without one they all pile
    // onto the centreline and into each other.
    homeLane: isPlayer ? 0 : (gridSlot % 2 === 0 ? -1 : 1) * (12 + gridSlot * 4),
    lane: isPlayer ? 0 : (gridSlot % 2 === 0 ? -1 : 1) * (12 + gridSlot * 4),
    offTrack: false,
    boosting: false,
    boostTimer: 0,
    padCooldown: 0,
    drifting: false,
    scrape: false,
    steer: 0,
    throttle: 0,
    totalProgress: 0,
  };
}

/** Create a fresh race. playerDef is one of PLAYER_CARS. */
export function createRace(track, playerDef, seed) {
  const rng = makeRandom(seed);
  const race = {
    track,
    state: 'title', // title | countdown | racing | finished
    paused: false,
    time: 0,
    countdown: 0,
    countdownStep: -1,
    cars: [],
    particles: [],
    boostPads: BOOST_PADS.map((p) => ({
      progress: p,
      sample: Math.floor(p * track.count),
      pulse: 0,
    })),
    results: null,
    playerBest: null,
    selectedCar: 0,
    playerScraped: false,
    rng,
    reset(nextDef) {
      const def = nextDef || playerDef;
      race.cars = [];
      // Grid: player last (P6), AI ahead — fighting through the field is the fun.
      const defs = [...AI_CARS.map((d) => ({ def: d, player: false }))];
      defs.push({ def, player: true });
      // Shuffle the AI grid order with the seeded stream.
      for (let i = defs.length - 2; i > 0; i--) {
        const j = Math.floor(rng.next() * (i + 1));
        [defs[i], defs[j]] = [defs[j], defs[i]];
      }
      defs.forEach((entry, slot) => {
        race.cars.push(makeCar(entry.def, entry.player, slot, track));
      });
      race.particles = [];
      race.time = 0;
      race.results = null;
      race.playerBest = null;
      race.countdownStep = -1;
      race.boostPads.forEach((pad) => {
        pad.pulse = 0;
      });
    },
    startCountdown() {
      race.reset();
      race.state = 'countdown';
      race.countdown = 3.2;
      race.countdownStep = -1;
    },
    finishRace() {
      race.state = 'finished';
      // Standings at the moment the player crosses the line: finished cars
      // by time, the rest by how far around the lap they are.
      const order = [...race.cars].sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.totalProgress - a.totalProgress;
      });
      order.forEach((car, i) => {
        car.position = i + 1;
      });
      race.results = order.map((car) => ({
        name: car.name,
        color: car.color,
        number: car.number,
        isPlayer: car.isPlayer,
        position: car.position,
        bestLap: car.bestLap,
        total: car.finished ? car.finishTime : null,
        gap: car.finished ? null : car.totalProgress,
      }));
      race.playerBest = race.cars.find((c) => c.isPlayer).bestLap;
    },
  };
  race.reset();
  return race;
}

/** One physics step for one car. input is { throttle, steer, brake } in -1..1. */
function stepCar(race, car, dt, input) {
  const track = race.track;
  const def = car.def;
  const dirX = Math.cos(car.heading);
  const dirY = Math.sin(car.heading);
  const perpX = -dirY;
  const perpY = dirX;
  let forward = car.vx * dirX + car.vy * dirY;
  let lateral = car.vx * perpX + car.vy * perpY;

  // Throttle / brake / reverse.
  if (input.throttle > 0) {
    const falloff = 1 - Math.max(0, forward / def.topSpeed) * 0.55;
    forward += def.accel * input.throttle * Math.max(0.25, falloff) * dt;
  } else if (input.throttle < 0) {
    if (forward > 8) forward -= 560 * dt;
    else forward = Math.max(-95, forward - 200 * dt);
  }
  // Drag and rolling resistance.
  forward -= forward * 0.14 * dt;
  if (Math.abs(forward) < 2 && input.throttle === 0) forward = 0;

  // Boost pads: a shove past top speed, then it bleeds off.
  if (car.boostTimer > 0) {
    car.boostTimer -= dt;
    forward += 300 * dt;
    car.boosting = true;
  } else {
    car.boosting = false;
  }
  const topCap = car.boosting ? def.topSpeed * 1.28 : def.topSpeed;
  if (forward > topCap) forward = Math.max(topCap, forward - 320 * dt);
  if (forward < -95) forward = -95;

  // Steering: sharper when slow, lazier at speed; none when stopped.
  const speedFactor = Math.min(1, Math.abs(forward) / 130);
  const steerAuthority = 3.0 * (1 - Math.min(0.5, Math.abs(forward) / def.topSpeed) * 0.55);
  const steerDir = forward >= 0 ? 1 : -1;
  car.heading += input.steer * steerAuthority * speedFactor * steerDir * dt;
  car.steer = input.steer;

  // Lateral grip: the handbrake lets the tail step out into a drift.
  const grip = car.offTrack ? def.grip * 0.55 : def.grip;
  const gripNow = input.brake ? grip * 0.22 : grip;
  lateral *= Math.exp(-gripNow * dt);
  car.drifting = input.brake && Math.abs(forward) > 120 && Math.abs(lateral) > 40;

  // Rebuild velocity from forward + lateral on the new heading.
  const nDirX = Math.cos(car.heading);
  const nDirY = Math.sin(car.heading);
  const nPerpX = -nDirY;
  const nPerpY = nDirX;
  car.vx = forward * nDirX + lateral * nPerpX;
  car.vy = forward * nDirY + lateral * nPerpY;
  car.speed = Math.hypot(car.vx, car.vy);
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Where am I on the track? (hint = last sample, so this is cheap)
  const near = nearestSample(track, car.x, car.y, car.sample);
  const prevSample = car.sample;
  car.sample = near.index;
  car.offTrack = near.dist > track.halfWidth + 6;
  if (car.offTrack && car.speed > 60) {
    // Grass scrubs speed hard.
    car.vx *= 1 - 0.9 * dt;
    car.vy *= 1 - 0.9 * dt;
  }

  // Wall scrape: push the car back inside the asphalt and bleed speed.
  const limit = track.halfWidth + CAR_HALF_LENGTH * 0.7;
  car.scrape = false;
  if (near.dist > limit) {
    const s = track.samples[near.index];
    const over = near.dist - limit;
    const nx = (car.x - s.x) / near.dist;
    const ny = (car.y - s.y) / near.dist;
    car.x -= nx * over;
    car.y -= ny * over;
    const intoWall = car.vx * nx + car.vy * ny;
    if (intoWall > 0) {
      car.vx -= nx * intoWall * 1.4;
      car.vy -= ny * intoWall * 1.4;
      car.scrape = true;
      if (car.isPlayer) race.playerScraped = true;
    }
  }

  // Lap counting: a forward wrap past sample 0 is a crossing.
  const count = track.count;
  const delta = (near.index - prevSample + count) % count;
  if (prevSample > count * 0.85 && near.index < count * 0.15 && delta < count / 2) {
    car.crossings += 1;
    const now = race.time;
    if (car.crossings >= 2) {
      const lapTime = now - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    }
    car.lapStart = now;
    if (car.crossings >= RACE_LAPS + 1 && !car.finished) {
      car.finished = true;
      car.finishTime = now;
      if (car.isPlayer) race.finishRace();
    }
  }
  car.totalProgress = car.crossings * count + near.index;

  // Boost pads.
  car.padCooldown = Math.max(0, car.padCooldown - dt);
  if (car.padCooldown === 0) {
    for (const pad of race.boostPads) {
      let d = Math.abs(near.index - pad.sample);
      d = Math.min(d, count - d);
      if (d < 3 && Math.abs(near.lateral) < track.halfWidth) {
        car.boostTimer = 1.1;
        car.padCooldown = 2.5;
        pad.pulse = 1;
        spawnBoost(race, car);
        break;
      }
    }
  }

  // Particles: drift smoke, off-track dust, wall sparks.
  if (car.drifting || (car.offTrack && car.speed > 120)) {
    spawnSmoke(race, car);
  }
  if (car.scrape && Math.random() < 0.6) {
    spawnSparks(race, car);
  }
}

function spawnSmoke(race, car) {
  if (race.particles.length > 420) return;
  const backX = car.x - Math.cos(car.heading) * 18;
  const backY = car.y - Math.sin(car.heading) * 18;
  race.particles.push({
    kind: 'smoke',
    x: backX + (Math.random() - 0.5) * 14,
    y: backY + (Math.random() - 0.5) * 14,
    vx: (Math.random() - 0.5) * 30,
    vy: (Math.random() - 0.5) * 30,
    life: 1.1,
    max: 1.1,
    size: 9 + Math.random() * 8,
  });
}

function spawnSparks(race, car) {
  if (race.particles.length > 420) return;
  race.particles.push({
    kind: 'spark',
    x: car.x + (Math.random() - 0.5) * 24,
    y: car.y + (Math.random() - 0.5) * 24,
    vx: (Math.random() - 0.5) * 220,
    vy: (Math.random() - 0.5) * 220,
    life: 0.35,
    max: 0.35,
    size: 2 + Math.random() * 2,
  });
}

function spawnBoost(race, car) {
  for (let i = 0; i < 14; i++) {
    race.particles.push({
      kind: 'boost',
      x: car.x - Math.cos(car.heading) * 20 + (Math.random() - 0.5) * 16,
      y: car.y - Math.sin(car.heading) * 20 + (Math.random() - 0.5) * 16,
      vx: -Math.cos(car.heading) * 160 + (Math.random() - 0.5) * 60,
      vy: -Math.sin(car.heading) * 160 + (Math.random() - 0.5) * 60,
      life: 0.5,
      max: 0.5,
      size: 3 + Math.random() * 4,
    });
  }
}

/** Confetti over the finish line when the player wins the race. */
export function spawnConfetti(race) {
  const line = sampleAt(race.track, 0);
  for (let i = 0; i < 90; i++) {
    race.particles.push({
      kind: 'confetti',
      x: line.x + (Math.random() - 0.5) * 320,
      y: line.y + (Math.random() - 0.5) * 120,
      vx: (Math.random() - 0.5) * 90,
      vy: 40 + Math.random() * 90,
      life: 1.6 + Math.random(),
      max: 2.6,
      size: 3 + Math.random() * 3,
      color: ['#ff7a1a', '#ffd21a', '#22c8ff', '#e83a4f', '#39d98a'][i % 5],
    });
  }
}

/** AI input for one car: chase a point ahead on the centreline, brake for corners. */
function aiInput(race, car, dt) {
  const track = race.track;
  const count = track.count;
  const lookahead = Math.floor(6 + car.speed * 0.045);
  const targetIdx = (car.sample + lookahead) % count;
  const target = track.samples[targetIdx];
  // Corner speed from the sharpest bend in the next stretch.
  let maxCurve = 0.0004;
  for (let o = 4; o < 34; o += 2) {
    const c = track.samples[(car.sample + o) % count].curve;
    if (c > maxCurve) maxCurve = c;
  }
  // Corner speed from lateral grip: slow enough to actually make the turn.
  let targetSpeed = Math.sqrt(380 / maxCurve);
  targetSpeed = Math.min(targetSpeed, car.def.topSpeed);
  // Rubber band: keep the field close to the player.
  const player = race.cars.find((c) => c.isPlayer);
  if (player && !car.isPlayer) {
    const gap = player.totalProgress - car.totalProgress;
    if (gap > 60) targetSpeed *= 1.07;
    else if (gap < -120) targetSpeed *= 0.94;
  }
  // Move off your line when a slower car is right ahead; otherwise drift
  // back to your own line instead of piling onto the centreline.
  const ahead = race.cars.find((other) => {
    if (other === car) return false;
    const aheadBy = (other.sample - car.sample + count) % count;
    return aheadBy > 0 && aheadBy < 30 && Math.abs(other.totalProgress - car.totalProgress) < 60;
  });
  if (ahead) car.lane = (car.lane >= 0 ? -1 : 1) * 22;
  else car.lane += (car.homeLane - car.lane) * 0.02;

  const aimX = target.x + -Math.sin(target.angle) * car.lane;
  const aimY = target.y + Math.cos(target.angle) * car.lane;
  const want = Math.atan2(aimY - car.y, aimX - car.x);
  let diff = want - car.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  let throttle = 1;
  if (car.speed > targetSpeed * 1.06) throttle = car.speed > targetSpeed * 1.18 ? -0.9 : 0;
  return { throttle, steer, brake: false };
}

/** Car-car bumps: soft circles that push apart and trade a little speed. */
function collideCars(race) {
  const cars = race.cars;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR_RADIUS * 2 + 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const impulse = -rel * 0.4;
          a.vx -= nx * impulse;
          a.vy -= ny * impulse;
          b.vx += nx * impulse;
          b.vy += ny * impulse;
        }
      }
    }
  }
}

/** Advance the race one frame. input is the keyboard/mouse state. */
export function updateRace(race, dt, input, audio) {
  // Pause toggles any time the race is live.
  if ((race.state === 'racing' || race.state === 'countdown') && input.tapped('pause')) {
    race.paused = !race.paused;
  }
  if (race.paused) return;
  if (race.state === 'title') return;
  if (race.state === 'finished') {
    updateParticles(race, dt);
    return;
  }

  if (race.state === 'countdown') {
    const prev = race.countdown;
    race.countdown -= dt;
    const step = Math.ceil(race.countdown);
    if (step !== race.countdownStep && race.countdown > 0.2) {
      race.countdownStep = step;
      if (audio) audio.countBeep(false);
    }
    if (prev > 0.2 && race.countdown <= 0.2) {
      if (audio) audio.countBeep(true);
    }
    if (race.countdown <= 0) {
      race.state = 'racing';
      race.time = 0;
      for (const car of race.cars) car.lapStart = 0;
    }
    return;
  }

  // Racing.
  race.time += dt;
  const player = race.cars.find((c) => c.isPlayer);
  const playerInput = {
    throttle: input.action('up') ? 1 : input.action('down') ? -1 : 0,
    steer: (input.action('left') ? -1 : 0) + (input.action('right') ? 1 : 0),
    brake: input.action('brake'),
  };
  for (const car of race.cars) {
    if (car.finished) continue;
    const ctl = car.isPlayer ? playerInput : aiInput(race, car, dt);
    stepCar(race, car, dt, ctl);
  }
  collideCars(race);
  updateParticles(race, dt);
  // Positions, live: finished cars first by time, then by progress.
  const order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  order.forEach((car, i) => {
    car.position = i + 1;
  });
  // Audio follows the player.
  if (audio && player) {
    audio.engine(Math.min(1, player.speed / player.def.topSpeed), true);
    audio.skid(player.drifting ? 1 : player.offTrack && player.speed > 120 ? 0.5 : 0);
  }
  if (race.playerScraped) {
    race.playerScraped = false;
    if (audio) audio.bump();
  }
  // Restart key, any time while racing.
  if (input.tapped('restart')) race.startCountdown();
}

function updateParticles(race, dt) {
  for (const p of race.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.6 * dt;
    p.vy *= 1 - 1.6 * dt;
  }
  race.particles = race.particles.filter((p) => p.life > 0);
  for (const pad of race.boostPads) pad.pulse = Math.max(0, pad.pulse - dt * 1.4);
}

/** Format seconds as M:SS.mmm for lap times. */
export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** The player's lap number on screen: 1..RACE_LAPS while racing. */
export function displayLap(car) {
  if (car.finished) return RACE_LAPS;
  return Math.min(RACE_LAPS, Math.max(1, car.crossings));
}
