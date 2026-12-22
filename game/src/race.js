// Race simulation: grid, countdown with a rocket-start window, player kart
// physics (drift mini-turbo, off-road drag, curve push), seven AI rivals with
// mild rubber-banding, item boxes with position-weighted roulette, dropped
// peels, homing comets, lap timing and the finish. Rendering reads this
// state; audio reacts to the event names update() returns.

import { RACERS, RACE, ROAD, ITEMS, ITEM_KEYS, clamp, makeRng } from './config.js';
import { segmentAt } from './track.js';

function makeKart(racer, slot) {
  const row = Math.floor(slot / 2);
  return {
    ...racer,
    slot,
    distance: -(900 + row * 1500), // behind the start line, two abreast
    offset: (slot % 2 === 0 ? -0.45 : 0.45) + (row % 2 === 0 ? -0.04 : 0.17),
    speed: 0,
    place: slot + 1,
    lap: 1,
    finished: false,
    finishTime: null,
    spin: 0,
    boost: 0,
    shield: false,
    item: null,
    itemCount: 0,
    roulette: 0,
    rouletteIcon: null,
    useItemIn: 0,
    drifting: false,
    driftCharge: 0,
    driftDir: 0,
    steerVis: 0,
    bogged: 0,
    bumpCooldown: 0,
    wobble: slot * 1.7,
    targetOffset: slot % 2 === 0 ? -0.42 : 0.42,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
  };
}

export function createRace(track, seed = 11) {
  const karts = RACERS.map((racer, i) => makeKart(racer, i));
  return {
    track,
    rng: makeRng(seed),
    phase: 'grid', // grid -> countdown -> racing -> finished
    time: 0,
    countdown: RACE.countdownSeconds,
    countdownBeep: 4,
    rocketArmed: false,
    karts,
    player: karts.find((k) => k.player),
    peels: [],
    comets: [],
    boxCooldown: new Map(), // segment index -> time the row respawns
    messages: [],
    shake: 0,
    paused: false,
  };
}

export function say(state, text, color = '#ffd166', seconds = 2.2) {
  state.messages.push({ text, color, until: state.time + seconds });
  if (state.messages.length > 3) state.messages.shift();
}

export function startCountdown(state) {
  if (state.phase !== 'grid') return;
  state.phase = 'countdown';
  state.countdown = RACE.countdownSeconds;
  state.countdownBeep = 4;
}

function rankKarts(state) {
  const ordered = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.distance - a.distance;
  });
  ordered.forEach((kart, i) => { kart.place = i + 1; });
  return ordered;
}

export function standings(state) {
  return rankKarts(state);
}

function grantItem(state, kart) {
  const band = kart.place <= 2 ? 0 : kart.place <= 5 ? 1 : 2;
  let total = 0;
  for (const key of ITEM_KEYS) total += ITEMS[key].weights[band];
  let roll = state.rng() * total;
  let chosen = 'pepper';
  for (const key of ITEM_KEYS) {
    roll -= ITEMS[key].weights[band];
    if (roll <= 0) { chosen = key; break; }
  }
  kart.item = chosen;
  kart.itemCount = chosen === 'triple' ? 3 : 1;
  kart.useItemIn = 2 + state.rng() * 4;
  return chosen;
}

function hitKart(state, kart, events) {
  if (kart.finished || kart.spin > 0) return;
  if (kart.shield) {
    kart.shield = false;
    events.push(kart.player ? 'shieldPop' : 'bump');
    if (kart.player) say(state, 'Bubble Shield saved you!', '#9be7ff');
    return;
  }
  kart.spin = 1.35;
  kart.speed *= 0.22;
  kart.boost = 0;
  events.push('spin');
  if (kart.player) {
    state.shake = Math.max(state.shake, 0.45);
    say(state, 'Spun out!', '#ff8fa3');
  }
}

export function useItem(state, kart, events) {
  if (!kart.item || kart.spin > 0 || state.phase !== 'racing') return false;
  const item = kart.item;
  if (item === 'pepper' || item === 'triple') {
    kart.boost = Math.max(kart.boost, 1.9);
    kart.itemCount -= 1;
    if (kart.itemCount <= 0) kart.item = null;
    events.push('boost');
    if (kart.player) say(state, 'Turbo Pepper!', '#ffb347', 1.2);
  } else if (item === 'shield') {
    kart.shield = true;
    kart.item = null;
    events.push('pickup');
    if (kart.player) say(state, 'Bubble Shield up', '#9be7ff', 1.4);
  } else if (item === 'peel') {
    state.peels.push({
      distance: kart.distance - 750,
      offset: kart.offset,
      owner: kart,
      age: 0,
    });
    kart.item = null;
    events.push('pickup');
    if (kart.player) say(state, 'Peel dropped', '#ffe66d', 1.2);
  } else if (item === 'comet') {
    const ahead = state.karts
      .filter((k) => k !== kart && !k.finished && k.distance > kart.distance + 300)
      .sort((a, b) => a.distance - b.distance)[0];
    kart.item = null;
    if (ahead) {
      state.comets.push({
        distance: kart.distance + 600,
        offset: kart.offset,
        target: ahead,
        owner: kart,
      });
      events.push('boost');
      if (kart.player) say(state, `Comet away — chasing ${ahead.name}!`, '#cdb4ff', 1.6);
    } else {
      kart.boost = Math.max(kart.boost, 1.2);
      events.push('boost');
    }
  }
  return true;
}

function checkItemBoxes(state, kart, prevDistance, events) {
  if (kart.item || kart.roulette > 0 || kart.finished) return;
  const segLen = ROAD.segmentLength;
  const from = Math.floor(prevDistance / segLen);
  const to = Math.floor(kart.distance / segLen);
  for (let s = from + 1; s <= to; s++) {
    const seg = segmentAt(state.track, s * segLen);
    if (!seg.itemRow) continue;
    if ((state.boxCooldown.get(seg.index) ?? 0) > state.time) continue;
    const grabbed = seg.itemRow.some((off) => Math.abs(off - kart.offset) < 0.34);
    if (!grabbed) continue;
    state.boxCooldown.set(seg.index, state.time + 9);
    if (kart.player) {
      kart.roulette = 0.95;
      events.push('pickup');
    } else if (state.rng() < 0.55) {
      // Rivals fumble some boxes, so the player is not out-boosted all race.
      grantItem(state, kart);
    }
    return;
  }
}

function checkPeels(state, kart) {
  for (let i = state.peels.length - 1; i >= 0; i--) {
    const peel = state.peels[i];
    if (peel.owner === kart && peel.age < 2.5) continue;
    if (Math.abs(peel.distance - kart.distance) < 260 && Math.abs(peel.offset - kart.offset) < 0.3) {
      state.peels.splice(i, 1);
      return true;
    }
  }
  return false;
}

function updatePlayer(state, input, dt, events) {
  const kart = state.player;
  const seg = segmentAt(state.track, kart.distance);
  const speedRatio = kart.speed / RACE.maxSpeed;
  const steer = input.steerAxis();
  kart.steerVis += (steer - kart.steerVis) * Math.min(1, dt * 10);

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.speed = Math.max(0, kart.speed - RACE.braking * 0.55 * dt);
  } else {
    // Drift: hold Shift while steering at speed to charge a mini-turbo.
    const wantDrift = input.state.drift && steer !== 0 && kart.speed > RACE.maxSpeed * 0.42;
    if (wantDrift) {
      if (!kart.drifting) { kart.drifting = true; kart.driftDir = Math.sign(steer); kart.driftCharge = 0; }
      kart.driftCharge += dt;
    } else if (kart.drifting) {
      kart.drifting = false;
      if (kart.driftCharge >= RACE.driftChargeSeconds) {
        kart.boost = Math.max(kart.boost, 1.7);
        events.push('boost');
        say(state, 'Drift turbo — big one!', '#7bf1a8', 1.3);
      } else if (kart.driftCharge >= 0.45) {
        kart.boost = Math.max(kart.boost, 0.85);
        events.push('boost');
        say(state, 'Mini-turbo!', '#7bf1a8', 1.1);
      }
      kart.driftCharge = 0;
    }

    const steerPower = RACE.steerRate * (kart.drifting ? 1.45 : 1) * Math.min(1, speedRatio * 1.6);
    kart.offset += steer * steerPower * dt;
    // Curves push the kart to the outside; the racing line fights back.
    kart.offset -= seg.curve * speedRatio * RACE.centrifugal * dt;

    const topSpeed = kart.boost > 0 ? RACE.boostSpeed : RACE.maxSpeed;
    if (input.state.up) {
      kart.speed += RACE.acceleration * (kart.boost > 0 ? 1.7 : 1) * dt;
    } else if (input.state.down) {
      kart.speed -= RACE.braking * dt;
    } else {
      kart.speed -= RACE.naturalDecel * dt;
    }
    if (kart.bogged > 0) {
      kart.bogged -= dt;
      kart.speed = Math.min(kart.speed, RACE.maxSpeed * 0.42);
    }
    if (Math.abs(kart.offset) > 1.04 && kart.speed > RACE.offroadLimit) {
      kart.speed -= RACE.offroadDecel * dt;
      state.shake = Math.max(state.shake, 0.16);
    }
    kart.speed = clamp(kart.speed, 0, topSpeed);
    if (kart.boost <= 0 && kart.speed > RACE.maxSpeed) {
      kart.speed = Math.max(RACE.maxSpeed, kart.speed - 1400 * dt);
    }
  }
  kart.offset = clamp(kart.offset, -2.35, 2.35);
}

function updateAi(state, kart, dt, events) {
  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.speed = Math.max(0, kart.speed - RACE.braking * 0.55 * dt);
    return;
  }
  const ahead = segmentAt(state.track, kart.distance + 2600);
  const curveSlow = 1 - Math.min(0.24, Math.abs(ahead.curve) * 0.032);
  // Mild rubber-banding keeps the pack honest without teleporting anyone.
  const gap = kart.distance - state.player.distance;
  const rubber = clamp(1 - gap / 140000, 0.978, 1.028);
  const top = (kart.boost > 0 ? RACE.boostSpeed : RACE.maxSpeed * kart.skill) * curveSlow * rubber;
  const accel = kart.speed < top ? RACE.acceleration * 0.84 : -RACE.braking * 0.6;
  kart.speed = clamp(kart.speed + accel * dt, 0, RACE.boostSpeed);
  if (kart.boost <= 0 && kart.speed > top) kart.speed = Math.max(top, kart.speed - 900 * dt);

  // Racing line: lean into the coming curve, wobble a little, dodge peels
  // and slower karts ahead.
  kart.wobble += dt * (0.7 + kart.skill * 0.4);
  let target = clamp(-ahead.curve * 0.085 + Math.sin(kart.wobble) * 0.22, -0.78, 0.78);
  for (const peel of state.peels) {
    const dz = peel.distance - kart.distance;
    if (dz > 0 && dz < 2400 && Math.abs(peel.offset - kart.offset) < 0.45) {
      target = clamp(peel.offset + (kart.offset >= peel.offset ? 0.85 : -0.85), -0.85, 0.85);
    }
  }
  for (const other of state.karts) {
    if (other === kart) continue;
    const dz = other.distance - kart.distance;
    if (dz > 0 && dz < 1300 && Math.abs(other.offset - kart.offset) < 0.4 && other.speed < kart.speed) {
      target = clamp(other.offset + (kart.offset >= other.offset ? 0.8 : -0.8), -0.88, 0.88);
    }
  }
  kart.targetOffset = target;
  const lateral = clamp(target - kart.offset, -1, 1);
  kart.offset += lateral * dt * (0.85 + kart.skill * 0.5);
  kart.steerVis = clamp(lateral * 1.6, -1, 1);

  if (kart.item) {
    kart.useItemIn -= dt;
    if (kart.useItemIn <= 0) useItem(state, kart, events);
  }
}

function updateKartCommon(state, kart, dt, events) {
  const prevDistance = kart.distance;
  const prevLap = kart.lap;
  kart.distance += kart.speed * dt;
  kart.boost = Math.max(0, kart.boost - dt);
  kart.bumpCooldown = Math.max(0, kart.bumpCooldown - dt);

  const lapFloat = kart.distance / state.track.length;
  kart.lap = clamp(Math.floor(lapFloat) + 1, 1, RACE.laps);
  if (kart.lap > prevLap && !kart.finished) {
    const lapTime = state.time - kart.lapStart;
    kart.lapTimes.push(lapTime);
    kart.bestLap = kart.bestLap === null ? lapTime : Math.min(kart.bestLap, lapTime);
    kart.lapStart = state.time;
    if (kart.player) {
      events.push('lap');
      say(state, kart.lap >= RACE.laps ? 'Final lap!' : `Lap ${kart.lap} of ${RACE.laps}`, '#ffffff', 1.8);
    }
  }

  if (!kart.finished && kart.distance >= RACE.laps * state.track.length) {
    kart.finished = true;
    kart.finishTime = state.time;
    const lapTime = state.time - kart.lapStart;
    kart.lapTimes.push(lapTime);
    kart.bestLap = kart.bestLap === null ? lapTime : Math.min(kart.bestLap, lapTime);
    if (kart.player) {
      state.phase = 'finished';
      events.push('finish');
    }
  }

  checkItemBoxes(state, kart, prevDistance, events);
  if (checkPeels(state, kart)) hitKart(state, kart, events);

  if (kart.roulette > 0) {
    kart.roulette -= dt;
    const idx = Math.floor(state.time * 14) % ITEM_KEYS.length;
    kart.rouletteIcon = ITEMS[ITEM_KEYS[idx]].icon;
    if (kart.roulette <= 0) {
      const item = grantItem(state, kart);
      kart.rouletteIcon = null;
      events.push('itemReady');
      say(state, `${ITEMS[item].icon} ${ITEMS[item].label} — Space to use`, '#ffffff', 1.8);
    }
  }
}

function bumpKarts(state, events) {
  const karts = state.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dz = a.distance - b.distance;
      if (Math.abs(dz) > 620) continue;
      const dx = a.offset - b.offset;
      if (Math.abs(dx) > 0.34) continue;
      const push = (0.34 - Math.abs(dx)) * 0.5 * (dx >= 0 ? 1 : -1);
      a.offset = clamp(a.offset + push, -2.35, 2.35);
      b.offset = clamp(b.offset - push, -2.35, 2.35);
      const behind = dz < 0 ? a : b;
      const ahead = dz < 0 ? b : a;
      if (behind.speed > ahead.speed) {
        behind.speed = Math.max(ahead.speed * 0.97, behind.speed - 120);
        if ((behind.player || ahead.player) && behind.bumpCooldown <= 0) {
          events.push('bump');
          state.shake = Math.max(state.shake, 0.22);
          behind.bumpCooldown = 0.6;
        }
      }
    }
  }
}

export function updateRace(state, input, dt) {
  const events = [];
  if (state.paused) return events;
  state.time += dt;
  state.shake = Math.max(0, state.shake - dt * 1.6);
  state.messages = state.messages.filter((m) => m.until > state.time);

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const beep = Math.ceil(state.countdown);
    if (beep !== state.countdownBeep && beep >= 0) {
      state.countdownBeep = beep;
      events.push(beep === 0 ? 'go' : 'beep');
    }
    // Rocket start: press the throttle in the last beat, not before it.
    if (input.state.up && state.countdown < 0.45 && state.countdown > 0) state.rocketArmed = true;
    if (input.state.up && state.countdown > 1.6) state.player.bogged = 1.6;
    if (state.countdown <= 0) {
      state.phase = 'racing';
      state.time = 0;
      for (const kart of state.karts) kart.lapStart = 0;
      if (state.rocketArmed) {
        state.player.boost = 1.25;
        state.player.bogged = 0;
        say(state, 'Rocket start!', '#7bf1a8', 1.6);
        events.push('boost');
      } else if (state.player.bogged > 0) {
        say(state, 'Wheelspin! Too eager on the throttle', '#ff8fa3', 1.8);
      } else {
        say(state, 'GO!', '#7bf1a8', 1.2);
      }
    }
    rankKarts(state);
    return events;
  }

  if (state.phase !== 'racing') return events;

  updatePlayer(state, input, dt, events);
  for (const kart of state.karts) {
    if (!kart.player) updateAi(state, kart, dt, events);
  }
  for (const kart of state.karts) updateKartCommon(state, kart, dt, events);
  bumpKarts(state, events);

  for (const peel of state.peels) peel.age += dt;
  state.peels = state.peels.filter((p) => p.age < 45);

  for (let i = state.comets.length - 1; i >= 0; i--) {
    const comet = state.comets[i];
    comet.distance += (RACE.boostSpeed + 2600) * dt;
    comet.offset += clamp(comet.target.offset - comet.offset, -1, 1) * dt * 2.2;
    if (comet.distance >= comet.target.distance - 240) {
      hitKart(state, comet.target, events);
      if (comet.owner.player) say(state, `Comet tagged ${comet.target.name}!`, '#cdb4ff', 1.6);
      state.comets.splice(i, 1);
    } else if (comet.target.finished) {
      state.comets.splice(i, 1);
    }
  }

  rankKarts(state);
  return events;
}
