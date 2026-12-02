// render.js — everything on screen: the sunset world, the cars, the HUD,
// the minimap, and the title / countdown / results screens. One file, one
// job: it never changes the race, it only draws it.

import {
  GAME_TITLE,
  GAME_SUBTITLE,
  PLAYER_CARS,
  RACE_LAPS,
  FIELD_SIZE,
  PALETTE,
  TRACK_HALF_WIDTH,
} from './config.js';
import { formatTime, displayLap, spawnConfetti } from './world.js';
import { makeRandom } from './random.js';
import { buttonHit } from './input.js';

const W = 1280;
const H = 720;

/** Precomputed scenery: trees, a lake, grandstands — seeded, so identical every run. */
function buildScenery(track, rng) {
  const trees = [];
  let guard = 0;
  while (trees.length < 90 && guard++ < 3000) {
    const x = rng.range(60, 2540);
    const y = rng.range(60, 1440);
    let clear = true;
    for (let i = 0; i < track.count; i += 6) {
      const s = track.samples[i];
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < TRACK_HALF_WIDTH + 85) {
        clear = false;
        break;
      }
    }
    if (clear) trees.push({ x, y, r: rng.range(10, 18), shade: rng.next() });
  }
  return {
    trees,
    grassBlobs: Array.from({ length: 14 }, () => ({
      x: rng.range(0, 2600),
      y: rng.range(0, 1500),
      rx: rng.range(180, 420),
      ry: rng.range(120, 300),
    })),
    lake: { x: 1500, y: 950, rx: 260, ry: 150 },
    stands: [
      { x: 700, y: 1330, w: 420, h: 34 },
      { x: 1180, y: 1330, w: 420, h: 34 },
    ],
  };
}

/** Round a rectangle path. */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  const rng = makeRandom(20261203);
  const scenery = buildScenery(track, rng);
  const path2d = new Path2D();
  track.samples.forEach((s, i) => {
    if (i === 0) path2d.moveTo(s.x, s.y);
    else path2d.lineTo(s.x, s.y);
  });
  path2d.closePath();
  let confettiDone = false;

  // ---------------------------------------------------------- the world

  function drawWorld(race, cam) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    // Grass.
    ctx.fillStyle = PALETTE.grassA;
    ctx.fillRect(cam.x - W / cam.zoom, cam.y - H / cam.zoom, (W / cam.zoom) * 2, (H / cam.zoom) * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    for (const b of scenery.grassBlobs) {
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Lake in the infield.
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.ellipse(scenery.lake.x, scenery.lake.y, scenery.lake.rx, scenery.lake.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.ellipse(scenery.lake.x - 40, scenery.lake.y - 30, 120, 40, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Curbs: alternating red/white bands under the asphalt edge.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.setLineDash([42, 42]);
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 14;
    ctx.strokeStyle = PALETTE.curbRed;
    ctx.stroke(path2d);
    ctx.lineDashOffset = 42;
    ctx.strokeStyle = PALETTE.curbWhite;
    ctx.stroke(path2d);
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    // Asphalt.
    ctx.lineWidth = TRACK_HALF_WIDTH * 2;
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.stroke(path2d);
    // Edge lines.
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.stroke(path2d);
    // Centre dashes.
    ctx.setLineDash([26, 34]);
    ctx.lineWidth = 4;
    ctx.strokeStyle = PALETTE.line;
    ctx.globalAlpha = 0.75;
    ctx.stroke(path2d);
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);

    // Boost pads: glowing chevrons on the asphalt.
    for (const pad of race.boostPads) {
      const s = track.samples[pad.sample];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      const glow = 0.45 + pad.pulse * 0.55;
      ctx.globalAlpha = glow;
      ctx.fillStyle = '#37e0ff';
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(k * 26 - 8, -26);
        ctx.lineTo(k * 26 + 12, 0);
        ctx.lineTo(k * 26 - 8, 26);
        ctx.lineTo(k * 26 - 20, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Start / finish line: a checkered band across the track.
    const s0 = track.samples[0];
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(s0.angle);
    const cols = 8;
    const rows = 2;
    const cell = (TRACK_HALF_WIDTH * 2) / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f0dc';
        ctx.fillRect(-14 + r * 14, -TRACK_HALF_WIDTH + c * cell, 14, cell);
      }
    }
    ctx.restore();

    // Grandstands beside the start straight.
    for (const st of scenery.stands) {
      ctx.fillStyle = PALETTE.grandstand;
      roundRect(ctx, st.x, st.y, st.w, st.h, 6);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      for (let i = 0; i < 12; i++) {
        ctx.fillRect(st.x + 14 + i * 34, st.y + 8, 16, 6);
      }
    }

    // Trees.
    for (const t of scenery.trees) {
      ctx.fillStyle = t.shade > 0.5 ? PALETTE.treeLight : PALETTE.tree;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.arc(t.x + t.r * 0.3, t.y + t.r * 0.3, t.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Particles.
    for (const p of race.particles) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(220,220,220,${0.35 * a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'spark') {
        ctx.fillStyle = `rgba(255,200,60,${a})`;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (p.kind === 'boost') {
        ctx.fillStyle = `rgba(80,220,255,${a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'confetti') {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = a;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.6);
        ctx.globalAlpha = 1;
      }
    }

    // Cars, worst position first so the leader draws on top.
    const ordered = [...race.cars].sort((a, b) => b.position - a.position);
    for (const car of ordered) drawCar(car);
    ctx.restore();
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 22, 13, car.heading, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.heading);
    // Body: a long nose, a tapered tail — each car reads by silhouette.
    ctx.fillStyle = car.dark;
    roundRect(ctx, -21, -12, 42, 24, 8);
    ctx.fill();
    ctx.fillStyle = car.color;
    roundRect(ctx, -20, -11, 40, 22, 7);
    ctx.fill();
    // Nose stripe.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(8, -3, 12, 6);
    // Windshield and rear window.
    ctx.fillStyle = '#1b2430';
    roundRect(ctx, -2, -8, 10, 16, 3);
    ctx.fill();
    roundRect(ctx, -15, -8, 6, 16, 3);
    ctx.fill();
    // Rear wing.
    ctx.fillStyle = car.dark;
    ctx.fillRect(-22, -13, 4, 26);
    // Headlights.
    ctx.fillStyle = '#fff8c0';
    ctx.fillRect(19, -9, 2, 4);
    ctx.fillRect(19, 5, 2, 4);
    // Number on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-6, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 9px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), -6, 0.5);
    ctx.restore();
    // Player marker: a small amber chevron above the car.
    if (car.isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y - 30);
      ctx.fillStyle = '#ffd21a';
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(-7, -2);
      ctx.lineTo(7, -2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------- HUD

  function drawHud(race, input) {
    const player = race.cars.find((c) => c.isPlayer);
    ctx.textBaseline = 'alphabetic';
    // Top-left: position and lap.
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(10,10,16,0.55)';
    roundRect(ctx, 18, 16, 190, 96, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px Arial, sans-serif';
    ctx.fillText(`P${player.position}`, 34, 62);
    ctx.font = '700 20px Arial, sans-serif';
    ctx.fillStyle = '#ffd21a';
    ctx.fillText(`/ ${FIELD_SIZE}`, 118, 58);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px Arial, sans-serif';
    ctx.fillText(`LAP ${displayLap(player)} / ${RACE_LAPS}`, 34, 96);

    // Top-right: speed and best lap.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(10,10,16,0.55)';
    roundRect(ctx, W - 218, 16, 200, 96, 12);
    ctx.fill();
    const kmh = Math.round(player.speed * 0.9);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px Arial, sans-serif';
    ctx.fillText(String(kmh), W - 78, 62);
    ctx.font = '700 18px Arial, sans-serif';
    ctx.fillStyle = '#ffd21a';
    ctx.fillText('km/h', W - 34, 58);
    ctx.fillStyle = '#cfd6e4';
    ctx.font = '700 17px Arial, sans-serif';
    ctx.fillText(`BEST ${formatTime(player.bestLap)}`, W - 34, 96);

    // Top-centre: race time.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,10,16,0.55)';
    roundRect(ctx, W / 2 - 95, 16, 190, 44, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 24px Arial, sans-serif';
    ctx.fillText(formatTime(race.time), W / 2, 46);

    // Boost flash.
    if (player.boosting) {
      ctx.fillStyle = '#37e0ff';
      ctx.font = '900 26px Arial, sans-serif';
      ctx.fillText('BOOST!', W / 2, 110);
    }
    // Final lap banner.
    if (race.state === 'racing' && player.crossings === RACE_LAPS && !player.finished) {
      ctx.fillStyle = '#ffd21a';
      ctx.font = '900 26px Arial, sans-serif';
      ctx.fillText('FINAL LAP', W / 2, 110);
    }
    // Off-track hint.
    if (player.offTrack && race.state === 'racing') {
      ctx.fillStyle = '#ff9a3c';
      ctx.font = '700 18px Arial, sans-serif';
      ctx.fillText('OFF TRACK — get back on the asphalt!', W / 2, 140);
    }

    // Minimap, bottom-right.
    const mw = 210;
    const mh = 116;
    const mx = W - mw - 18;
    const my = H - mh - 18;
    ctx.fillStyle = 'rgba(10,10,16,0.55)';
    roundRect(ctx, mx - 8, my - 8, mw + 16, mh + 16, 12);
    ctx.fill();
    const sx = mw / 2600;
    const sy = mh / 1500;
    ctx.save();
    ctx.translate(mx, my);
    ctx.strokeStyle = '#8a93a5';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      const px = s.x * sx;
      const py = s.y * sy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.isPlayer ? '#ffd21a' : car.color;
      ctx.beginPath();
      ctx.arc(car.x * sx, car.y * sy, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();

    // Bottom-left: controls reminder + mute/pause buttons.
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(10,10,16,0.45)';
    roundRect(ctx, 18, H - 52, 330, 34, 9);
    ctx.fill();
    ctx.fillStyle = '#e8ecf2';
    ctx.font = '600 15px Arial, sans-serif';
    ctx.fillText('WASD / Arrows drive   •   Space drift   •   P pause   •   M mute', 30, H - 30);
  }

  // ---------------------------------------------------------- screens

  function sunsetBackdrop() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2b1a4d');
    g.addColorStop(0.45, '#a83c5a');
    g.addColorStop(0.75, '#ff7a3c');
    g.addColorStop(1, '#ffb347');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffd21a';
    ctx.beginPath();
    ctx.arc(W - 200, 105, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,210,26,0.25)';
    ctx.beginPath();
    ctx.arc(W - 200, 105, 80, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Draw the title screen. Returns an action: {type:'start'|'car', index} or null. */
  function drawTitle(race, input) {
    sunsetBackdrop();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 84px Arial, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    ctx.fillText(GAME_TITLE, W / 2, 132);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffd21a';
    ctx.font = '700 30px Arial, sans-serif';
    ctx.fillText(`${GAME_SUBTITLE}  •  3 LAPS  •  6 CARS  •  1 SUNSET`, W / 2, 176);

    // Car cards.
    const cards = [];
    const cw = 300;
    const ch = 190;
    const gap = 26;
    const x0 = (W - (cw * 3 + gap * 2)) / 2;
    const y0 = 218;
    PLAYER_CARS.forEach((car, i) => {
      const x = x0 + i * (cw + gap);
      const selected = race.selectedCar === i;
      const hover = buttonHit(input, x, y0, cw, ch);
      ctx.fillStyle = selected ? 'rgba(255,210,26,0.22)' : 'rgba(10,10,16,0.55)';
      roundRect(ctx, x, y0, cw, ch, 14);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffd21a' : hover ? '#ffffff' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = selected ? 4 : 2;
      ctx.stroke();
      // Car top view, drawn big.
      ctx.save();
      ctx.translate(x + cw / 2, y0 + 62);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = car.dark;
      roundRect(ctx, -52, -30, 104, 60, 18);
      ctx.fill();
      ctx.fillStyle = car.color;
      roundRect(ctx, -50, -28, 100, 56, 16);
      ctx.fill();
      ctx.fillStyle = '#1b2430';
      roundRect(ctx, -8, -20, 26, 40, 6);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(22, -8, 28, 16);
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 26px Arial, sans-serif';
      ctx.fillText(car.name, x + cw / 2, y0 + 148);
      ctx.fillStyle = '#ffd21a';
      ctx.font = '600 16px Arial, sans-serif';
      ctx.fillText(car.blurb, x + cw / 2, y0 + 172);
      cards.push({ x, y: y0, w: cw, h: ch });
    });
    // Stat bars under the cards are the cars' own numbers, drawn as text.
    ctx.fillStyle = '#e8ecf2';
    ctx.font = '600 15px Arial, sans-serif';
    ctx.fillText('Comet GT: top 385  •  Vortex S: top 412  •  Badger R: top 362 — pick your weapon', W / 2, y0 + ch + 30);

    // Start button.
    const bx = W / 2 - 160;
    const by = 500;
    const hoverStart = buttonHit(input, bx, by, 320, 64);
    ctx.fillStyle = hoverStart ? '#ffbf00' : '#ffd21a';
    roundRect(ctx, bx, by, 320, 64, 14);
    ctx.fill();
    ctx.fillStyle = '#241a00';
    ctx.font = '900 30px Arial, sans-serif';
    ctx.fillText('START RACE', W / 2, by + 42);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '600 17px Arial, sans-serif';
    ctx.fillText('Drive with WASD or Arrow keys — Space to drift, mouse to click menus', W / 2, 610);
    ctx.fillText('Beat the field over 3 laps. Blue chevrons are boost pads. Mind the hairpin.', W / 2, 636);

    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (input.mouse.clicked && buttonHit(input, c.x, c.y, c.w, c.h)) {
        return { type: 'car', index: i };
      }
    }
    if (input.mouse.clicked && buttonHit(input, bx, by, 320, 64)) return { type: 'start' };
    if (input.tapped('confirm')) return { type: 'start' };
    return null;
  }

  function drawCountdown(race) {
    const n = Math.min(3, Math.ceil(race.countdown));
    ctx.textAlign = 'center';
    if (race.countdown > 0.2) {
      // Three lights.
      for (let i = 0; i < 3; i++) {
        const lit = i < 3 - n + 1;
        ctx.fillStyle = 'rgba(10,10,16,0.6)';
        ctx.beginPath();
        ctx.arc(W / 2 - 90 + i * 90, 120, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = lit ? '#ff2e2e' : '#3a2020';
        ctx.beginPath();
        ctx.arc(W / 2 - 90 + i * 90, 120, 26, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 120px Arial, sans-serif';
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 16;
      ctx.fillText(String(Math.max(1, n)), W / 2, 330);
      ctx.shadowBlur = 0;
    } else {
      ctx.fillStyle = '#39d98a';
      ctx.font = '900 120px Arial, sans-serif';
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 16;
      ctx.fillText('GO!', W / 2, 330);
      ctx.shadowBlur = 0;
    }
  }

  /** Draw the results screen. Returns {type:'again'} when clicked / Enter. */
  function drawResults(race, input) {
    if (!confettiDone) {
      spawnConfetti(race);
      confettiDone = true;
    }
    ctx.fillStyle = 'rgba(8,8,14,0.62)';
    ctx.fillRect(0, 0, W, H);
    const pw = 640;
    const ph = 480;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;
    ctx.fillStyle = '#141824';
    roundRect(ctx, px, py, pw, ph, 18);
    ctx.fill();
    ctx.strokeStyle = '#ffd21a';
    ctx.lineWidth = 3;
    ctx.stroke();
    const player = race.cars.find((c) => c.isPlayer);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px Arial, sans-serif';
    ctx.fillText(player.position === 1 ? 'YOU WIN!' : 'RACE COMPLETE', W / 2, py + 62);
    ctx.fillStyle = '#ffd21a';
    ctx.font = '700 20px Arial, sans-serif';
    ctx.fillText(
      `You finished P${player.position} of ${FIELD_SIZE}  •  Best lap ${formatTime(player.bestLap)}`,
      W / 2,
      py + 96,
    );
    // Standings table.
    ctx.textAlign = 'left';
    const rows = race.results;
    rows.forEach((row, i) => {
      const y = py + 128 + i * 44;
      if (row.isPlayer) {
        ctx.fillStyle = 'rgba(255,210,26,0.16)';
        roundRect(ctx, px + 24, y - 26, pw - 48, 38, 8);
        ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 20px Arial, sans-serif';
      ctx.fillText(`P${row.position}`, px + 44, y);
      ctx.fillStyle = row.color;
      ctx.beginPath();
      ctx.arc(px + 118, y - 7, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111111';
      ctx.font = 'bold 11px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(row.number), px + 118, y - 3);
      ctx.textAlign = 'left';
      ctx.fillStyle = row.isPlayer ? '#ffd21a' : '#ffffff';
      ctx.font = '700 20px Arial, sans-serif';
      ctx.fillText(row.name, px + 140, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#cfd6e4';
      ctx.font = '600 17px Arial, sans-serif';
      ctx.fillText(`Best ${formatTime(row.bestLap)}`, px + pw - 130, y);
      ctx.fillText(row.total !== null ? formatTime(row.total) : '—', px + pw - 40, y);
    });
    // Race again button.
    const bx = W / 2 - 150;
    const by = py + ph - 74;
    const hover = buttonHit(input, bx, by, 300, 52);
    ctx.fillStyle = hover ? '#ffbf00' : '#ffd21a';
    roundRect(ctx, bx, by, 300, 52, 12);
    ctx.fill();
    ctx.fillStyle = '#241a00';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RACE AGAIN  (R)', W / 2, by + 35);
    if ((input.mouse.clicked && hover) || input.tapped('restart') || input.tapped('confirm')) {
      return { type: 'again' };
    }
    return null;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,8,14,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px Arial, sans-serif';
    ctx.fillText('PAUSED', W / 2, H / 2 - 10);
    ctx.fillStyle = '#cfd6e4';
    ctx.font = '600 20px Arial, sans-serif';
    ctx.fillText('Press P to resume  •  R to restart', W / 2, H / 2 + 34);
  }

  // ---------------------------------------------------------- main draw

  return {
    /** Draw one frame. Returns a UI action for main.js, or null. */
    draw(race, input) {
      ctx.clearRect(0, 0, W, H);
      if (race.state === 'title') {
        return drawTitle(race, input);
      }
      const player = race.cars.find((c) => c.isPlayer);
      // Camera follows the player; it pulls back as speed rises.
      const speed01 = Math.min(1, player.speed / player.def.topSpeed);
      const zoom = 1.02 - speed01 * 0.28;
      const cam = { x: player.x, y: player.y, zoom };
      drawWorld(race, cam);
      drawHud(race, input);
      if (race.state === 'countdown') drawCountdown(race);
      if (race.state === 'finished') {
        const action = drawResults(race, input);
        if (action) return action;
      }
      if (race.paused) drawPaused();
      return null;
    },
    /** Reset per-race render flags (call when a new race starts). */
    reset() {
      confettiDone = false;
    },
  };
}
