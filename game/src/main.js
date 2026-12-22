// Turbo Tumble GP entry point: wires input, audio, the race simulation and
// the renderer into a requestAnimationFrame loop, plus the toolbar buttons.
// `?shot=grid|race|items|finish` freezes a staged race state so screenshots
// are real renders of this exact code, reproducible on demand.

import { buildTrack } from './track.js';
import { createRace, updateRace, startCountdown, useItem, say } from './race.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { render } from './render.js';
import { RACE } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const track = buildTrack(7);
const input = createInput(canvas);
const audio = createAudio();
let state = createRace(track, 11);

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  document.body.classList.add('shot');
  stageShot(shot);
}

function stageShot(name) {
  const len = track.length;
  const byName = (n) => state.karts.find((k) => k.name === n);
  if (name === 'grid') {
    state.phase = 'grid';
    state.time = 1.2;
    return;
  }
  state.phase = 'racing';
  if (name === 'race') {
    // Lap 2, chasing the pack toward an item-box row on the ridge bend.
    state.time = 41.6;
    const base = len + 52 * 200 * 4 - 7200;
    place(state.player, base, -0.18, RACE.maxSpeed * 0.94);
    state.player.item = 'pepper';
    state.player.itemCount = 1;
    place(byName('Zara'), base + 5200, 0.3, RACE.maxSpeed * 0.95);
    place(byName('Milo'), base + 3600, -0.45, RACE.maxSpeed * 0.93);
    place(byName('Nova'), base + 2100, 0.55, RACE.maxSpeed * 0.92);
    place(byName('Bram'), base + 900, -0.6, RACE.maxSpeed * 0.9);
    place(byName('Kiki'), base - 1600, 0.4, RACE.maxSpeed * 0.9);
    place(byName('Otto'), base - 3200, -0.3, RACE.maxSpeed * 0.88);
    place(byName('Pip'), base - 5200, 0.15, RACE.maxSpeed * 0.86);
    for (const kart of state.karts) { kart.lap = 2; kart.lapStart = 21.5; }
    state.player.bestLap = 39.8;
    say(state, 'Lap 2 of 3 — Zara is getting away!', '#ffffff', 99);
  } else if (name === 'items') {
    // Final lap chaos: boost lit, a comet chasing Nova, a peel in the road,
    // item boxes ahead and the whole pack in frame.
    state.time = 96.2;
    const base = len * 2 + 52 * 200 * 2 - 6800;
    place(state.player, base, 0.22, RACE.boostSpeed * 0.96);
    state.player.boost = 1.4;
    state.player.item = 'triple';
    state.player.itemCount = 2;
    state.player.drifting = true;
    state.player.driftCharge = 0.8;
    state.player.steerVis = 0.7;
    place(byName('Nova'), base + 4300, 0.1, RACE.maxSpeed * 0.93);
    place(byName('Zara'), base + 6100, -0.35, RACE.maxSpeed * 0.95);
    place(byName('Milo'), base + 2400, -0.62, RACE.maxSpeed * 0.91);
    place(byName('Bram'), base + 1300, 0.68, RACE.maxSpeed * 0.89);
    place(byName('Kiki'), base - 900, -0.5, RACE.maxSpeed * 0.9);
    byName('Kiki').shield = true;
    place(byName('Otto'), base - 2600, 0.35, RACE.maxSpeed * 0.87);
    place(byName('Pip'), base - 4400, -0.15, RACE.maxSpeed * 0.85);
    for (const kart of state.karts) { kart.lap = 3; kart.lapStart = 79.4; }
    state.player.bestLap = 38.9;
    state.peels.push({ distance: base + 3300, offset: -0.25, owner: byName('Milo'), age: 3 });
    state.comets.push({ distance: base + 2900, offset: 0.15, target: byName('Nova'), owner: state.player });
    say(state, 'Final lap! Comet away — chasing Nova!', '#cdb4ff', 99);
  } else if (name === 'finish') {
    state.phase = 'finished';
    state.time = 118.4;
    const line = len * RACE.laps;
    place(state.player, line + 2600, 0, RACE.maxSpeed * 0.7);
    state.player.finished = true;
    state.player.finishTime = 118.4;
    state.player.bestLap = 38.6;
    const results = [
      ['Zara', 119.6], ['Milo', 121.2], ['Nova', null], ['Bram', null],
      ['Kiki', null], ['Otto', null], ['Pip', null],
    ];
    results.forEach(([kartName, finishTime], i) => {
      const kart = byName(kartName);
      place(kart, line - 1800 - i * 5200, (i % 2 ? 0.4 : -0.4), RACE.maxSpeed * 0.85);
      kart.lap = 3;
      if (finishTime) {
        kart.finished = true;
        kart.finishTime = finishTime;
        kart.distance = line + 1500 - i * 500;
      }
    });
    state.player.lap = 3;
  }
  // Settle places for the staged frame.
  const ordered = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.distance - a.distance;
  });
  ordered.forEach((kart, i) => { kart.place = i + 1; });
}

function place(kart, distance, offset, speed) {
  kart.distance = distance;
  kart.offset = offset;
  kart.speed = speed;
}

function restart() {
  state = createRace(track, 11 + Math.floor(Math.random() * 1000));
  startCountdown(state);
}

function pressStart() {
  audio.unlock();
  if (state.phase === 'grid') startCountdown(state);
  else if (state.phase === 'finished') restart();
}

const SOUND_FOR_EVENT = {
  beep: () => audio.countdown(false),
  go: () => audio.countdown(true),
  pickup: () => audio.pickup(),
  itemReady: () => audio.itemReady(),
  boost: () => audio.boost(),
  spin: () => audio.spin(),
  bump: () => audio.bump(),
  shieldPop: () => audio.shieldPop(),
  lap: () => audio.lap(),
  finish: () => audio.finish(),
};

document.getElementById('btn-start').addEventListener('click', pressStart);
document.getElementById('btn-restart').addEventListener('click', () => { audio.unlock(); restart(); });
document.getElementById('btn-item').addEventListener('click', () => {
  audio.unlock();
  const events = [];
  if (!useItem(state, state.player, events)) pressStart();
  events.forEach((e) => SOUND_FOR_EVENT[e]?.());
});
document.getElementById('btn-pause').addEventListener('click', () => {
  if (state.phase === 'racing' || state.phase === 'countdown') state.paused = !state.paused;
});
document.getElementById('btn-mute').addEventListener('click', (event) => {
  const muted = audio.toggleMute();
  event.currentTarget.textContent = muted ? 'Unmute (M)' : 'Sound (M)';
});

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(1 / 30, (now - lastTimestamp) / 1000);
  lastTimestamp = now;

  if (!shot) {
    if (input.consume('start')) pressStart();
    if (input.consume('restart')) restart();
    if (input.consume('pause') && (state.phase === 'racing' || state.phase === 'countdown')) {
      state.paused = !state.paused;
    }
    if (input.consume('mute')) audio.toggleMute();
    if (input.consume('item')) {
      const events = [];
      useItem(state, state.player, events);
      events.forEach((e) => SOUND_FOR_EVENT[e]?.());
    }
    if (state.phase === 'grid') state.time += dt; // title pulse + flag wave
    const events = updateRace(state, input, dt);
    events.forEach((e) => SOUND_FOR_EVENT[e]?.());
    audio.engine(state.player.speed / RACE.maxSpeed, state.phase === 'racing' && !state.paused);
  }
  render(ctx, state, shot ? 0 : dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for local playtesting and screenshot staging checks.
window.__turbo = { get state() { return state; }, track };
