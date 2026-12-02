// main.js — the entry point: fixed-timestep loop, wiring input → race →
// render → audio, and the ?shot= scenes the screenshots are taken from.

import { SEED, PLAYER_CARS } from './config.js';
import { buildTrack } from './track.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRace, updateRace } from './world.js';
import { createRenderer } from './render.js';
import { applyShotScene, autopilotInput } from './shots.js';

const canvas = document.getElementById('game');
const track = buildTrack();
const input = createInput(canvas);
const audio = createAudio();
const race = createRace(track, PLAYER_CARS[0], SEED);
const renderer = createRenderer(canvas, track);

// A small handle for the automated playtest: state, not cheats — the
// screenshots and the self-test read the same values the HUD shows.
window.__ember = {
  race,
  track,
  get state() {
    return race.state;
  },
};

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const autodrive = params.get('autodrive') === '1';
if (shot) applyShotScene(race, shot);

// The loop runs on a fixed 1/60 step so the race behaves the same on any
// machine; rendering interpolates nothing — the step is the frame.
let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
function frame(now) {
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;
  acc += elapsed;
  let guard = 0;
  while (acc >= STEP && guard++ < 5) {
    acc -= STEP;
    // Mute toggle and audio unlock work on every screen.
    if (input.tapped('mute')) audio.toggleMute();
    if (input.mouse.clicked || input.tapped('confirm')) audio.unlock();
    // In screenshot scenes the car drives itself; everywhere else the
    // player drives (or the AI, for rivals).
    const effectiveInput = autodrive && race.state === 'racing' ? autopilotInput(race) : input;
    updateRace(race, STEP, effectiveInput, audio);
    const action = renderer.draw(race, input);
    if (action) {
      if (action.type === 'start') {
        audio.unlock();
        race.startCountdown();
        renderer.reset();
      } else if (action.type === 'car') {
        race.selectedCar = action.index;
        race.reset(PLAYER_CARS[action.index]);
      } else if (action.type === 'again') {
        race.startCountdown();
        renderer.reset();
      }
    }
    input.endFrame();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
