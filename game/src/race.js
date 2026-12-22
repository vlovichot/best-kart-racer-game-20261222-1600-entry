// Race state and simulation: player physics, rival karts, items and laps.
import {
  CENTRIFUGAL, ITEMS, MAX_SPEED, OFFROAD_MAX, RACERS, SEG_LEN, START_Z, TOTAL_LAPS,
} from './config.js';
import { buildTrack, segmentAt } from './track.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const approach = (v, target, rate, dt) =>
  v < target ? Math.min(target, v + rate * dt) : Math.max(target, v - rate * dt);

export function formatTime(seconds) {
  if (!isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function setMessage(state, text, sub = '', ttl = 2.2) {
  state.message = { text, sub, ttl };
}

export function createRace(trackDef, difficulty) {
  const track = buildTrack(trackDef);
  // Grid order, front to back; the player starts fourth, in the thick of it.
  const gridOrder = [1, 2, 3, 0, 4, 5, 6, 7];
  const slots = new Map();
  gridOrder.forEach((racerIdx, slot) => {
    slots.set(racerIdx, {
      dist: -(slot * 620 + 700),
      x: [-0.5, 0.05, -0.35, 0.5, -0.5, 0.05, -0.35, 0.5][slot],
    });
  });
  const playerSlot = slots.get(0);
  const state = {
    track,
    difficulty,
    phase: 'grid', // grid | countdown | racing | paused | finished
    countdown: 3.4,
    lastCount: 4,
    raceTime: 0,
    player: {
      racer: RACERS[0], dist: playerSlot.dist, x: playerSlot.x, speed: 0,
      steerVisual: 0, spin: 0, spinAngle: 0, offroad: false, inCut: false,
    },
    rivals: RACERS.slice(1).map((racer, i) => ({
      racer,
      dist: slots.get(i + 1).dist,
      x: slots.get(i + 1).x,
      speed: 0,
      spin: 0,
      wobble: 0,
      phase: i * 1.7,
      finishTime: null,
    })),
    position: 4,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    coins: 0,
    item: null,
    roulette: 0,
    rouletteShown: 'comet',
    boost: 0,
    shield: 0,
    magnet: 0,
    drift: { active: false, dir: 0, charge: 0 },
    message: null,
    particles: [],
    effects: [],
    events: [],
    shake: 0,
    skyOffset: 0,
    cutAnnouncedLap: 0,
    zapWarning: 0,
    aiZapTimer: difficulty.zapEvery * 0.8,
    bumpCooldown: 0,
    standings: null,
    finishPlace: null,
  };
  updatePosition(state);
  return state;
}

export function playerSegment(state) {
  return segmentAt(state.track, START_Z + state.player.dist);
}

function updatePosition(state) {
  const ahead = state.rivals.filter(r => r.dist > state.player.dist).length;
  state.position = ahead + 1;
}

function spawnParticles(state, kind, count) {
  const colors = {
    dust: ['#d9a066', '#c98a4e', '#e8bc82'],
    spark: ['#ffd23e', '#ff9a3d', '#fff3b0'],
    boost: ['#37e0c8', '#ffb02e', '#ff7847'],
    coin: ['#ffd23e', '#fff3b0'],
    confetti: ['#e63b3b', '#ffd23e', '#12b5a5', '#7c4dff', '#ff5fa2'],
  }[kind] || ['#ffffff'];
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: 480 + (Math.random() - 0.5) * 130,
      y: 472 + (Math.random() - 0.5) * 18,
      vx: (Math.random() - 0.5) * (kind === 'confetti' ? 520 : 260),
      vy: kind === 'confetti' ? -(180 + Math.random() * 320) : (Math.random() - 0.7) * 160,
      life: 0.45 + Math.random() * (kind === 'confetti' ? 1.6 : 0.55),
      maxLife: 1,
      size: 2.5 + Math.random() * 4.5,
      color: colors[Math.floor(Math.random() * colors.length)],
      grav: kind === 'confetti' ? 420 : 130,
    });
  }
  if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
}

function grantItem(state) {
  // Comeback weighting: the further back you are, the stronger the draw.
  const back = state.position >= 6;
  const front = state.position <= 2;
  const table = back
    ? ['comet', 'comet', 'static', 'static', 'magnet', 'bubble']
    : front
      ? ['bubble', 'bubble', 'magnet', 'magnet', 'comet', 'static']
      : ['comet', 'static', 'bubble', 'magnet', 'comet', 'static'];
  state.item = table[Math.floor(Math.random() * table.length)];
  setMessage(state, ITEMS[state.item].label + '!', ITEMS[state.item].hint, 1.8);
  state.events.push('itemReady');
}

function useItem(state) {
  const p = state.player;
  if (!state.item || state.roulette > 0 || p.spin > 0) return;
  const item = state.item;
  if (item === 'comet') {
    state.boost = Math.max(state.boost, 2.2);
    setMessage(state, 'COMET BOOST!', '', 1.2);
    state.events.push('boost');
    spawnParticles(state, 'boost', 26);
  } else if (item === 'bubble') {
    state.shield = 12;
    setMessage(state, 'Bubble up!', 'It will block one zap', 1.4);
    state.events.push('shieldUp');
  } else if (item === 'magnet') {
    state.magnet = 8;
    setMessage(state, 'Coin magnet on!', '', 1.4);
    state.events.push('shieldUp');
  } else if (item === 'static') {
    const targets = state.rivals
      .filter(r => r.dist > p.dist && r.dist - p.dist < 9800)
      .sort((a, b) => a.dist - b.dist);
    if (targets.length === 0) {
      setMessage(state, 'No kart in zap range', 'Get closer, then zap', 1.4);
      return; // keep the item
    }
    const target = targets[0];
    target.spin = 1.25;
    state.effects.push({ type: 'lightning', rival: target, ttl: 0.55 });
    setMessage(state, `Zapped ${target.racer.name}!`, 'They spin exactly once', 1.6);
    state.events.push('zap');
  }
  state.item = null;
}

function checkPickups(state) {
  const p = state.player;
  const seg = playerSegment(state);
  const next = state.track.segments[(seg.index + 1) % state.track.segments.length];
  for (const s of [seg, next]) {
    for (const sprite of s.sprites) {
      if (sprite.taken) continue;
      const dx = Math.abs(p.x - sprite.offset);
      if (sprite.type === 'crate' && dx < 0.44 && !state.item && state.roulette <= 0) {
        sprite.taken = true;
        sprite.respawnAt = state.raceTime + 9;
        state.roulette = 0.9;
        state.events.push('pickup');
      } else if (sprite.type === 'coin' && dx < 0.4) {
        sprite.taken = true;
        state.coins = Math.min(30, state.coins + 1);
        state.events.push('coin');
        spawnParticles(state, 'coin', 5);
      } else if (sprite.type === 'pad' && dx < 0.48 && state.boost < 0.9) {
        sprite.taken = true;
        sprite.respawnAt = state.raceTime + 5;
        state.boost = Math.max(state.boost, 1.15);
        setMessage(state, 'Boost pad!', '', 0.9);
        state.events.push('boost');
        spawnParticles(state, 'boost', 18);
      }
    }
  }
  // Magnet sweep: coins just ahead fly to the kart.
  if (state.magnet > 0) {
    const from = seg.index;
    for (let i = 0; i < 22; i++) {
      const s = state.track.segments[(from + i) % state.track.segments.length];
      for (const sprite of s.sprites) {
        if (sprite.type === 'coin' && !sprite.taken && Math.abs(p.x - sprite.offset) < 1.7) {
          sprite.taken = true;
          state.coins = Math.min(30, state.coins + 1);
          state.events.push('coin');
        }
      }
    }
  }
  // Crates and pads come back for the next kart (or the next lap).
  for (const s of state.track.segments) {
    for (const sprite of s.sprites) {
      if (sprite.taken && sprite.respawnAt !== undefined && state.raceTime >= sprite.respawnAt) {
        sprite.taken = false;
        sprite.respawnAt = undefined;
      }
    }
  }
}

function resetCoins(state) {
  for (const s of state.track.segments)
    for (const sprite of s.sprites)
      if (sprite.type === 'coin') sprite.taken = false;
}

function updateRivals(state, dt, racing) {
  const raceDist = state.track.length * TOTAL_LAPS;
  for (const r of state.rivals) {
    let target = 0;
    if (racing) {
      target = MAX_SPEED * r.racer.skill * state.difficulty.rivalPace;
      const seg = segmentAt(state.track, START_Z + r.dist);
      const bend = Math.abs(seg.curve);
      if (bend > 3.4) target *= 0.84;
      else if (bend > 2.2) target *= 0.92;
      const gap = r.dist - state.player.dist;
      if (gap > 28000) target *= 0.93;       // leaders ease off a touch
      else if (gap < -28000) target *= 1.05; // stragglers find pace
      if (r.spin > 0) {
        target *= 0.28;
        r.spin -= dt;
      }
      target = Math.min(target, MAX_SPEED * 1.01);
    }
    r.speed = approach(r.speed, target, racing ? 1500 : 4000, dt);
    r.dist += r.speed * dt;
    if (r.finishTime === null && r.dist >= raceDist && racing)
      r.finishTime = state.raceTime;
    // Lane wandering, with a polite swerve around the player.
    let desired = Math.sin(r.dist / 9500 + r.phase) * 0.55;
    const dz = r.dist - state.player.dist;
    if (Math.abs(dz) < 1100 && Math.abs(r.x - state.player.x) < 0.55)
      desired = clamp(state.player.x + (r.x >= state.player.x ? 0.75 : -0.75), -0.85, 0.85);
    r.x = approach(r.x, desired, 0.65, dt);
    r.wobble = Math.max(0, r.wobble - dt * 2.2);
  }
}

function finishRace(state) {
  const raceDist = state.track.length * TOTAL_LAPS;
  const rows = [
    { racer: RACERS[0], time: state.raceTime, you: true },
    ...state.rivals.map(r => ({
      racer: r.racer,
      time: r.finishTime !== null
        ? r.finishTime
        : state.raceTime + Math.max(0, raceDist - r.dist) / Math.max(2400, r.speed),
      you: false,
    })),
  ].sort((a, b) => a.time - b.time);
  state.standings = rows;
  state.finishPlace = rows.findIndex(r => r.you) + 1;
  state.phase = 'finished';
  state.events.push('fanfare');
  spawnParticles(state, 'confetti', 130);
}

export function updateRace(state, input, dt) {
  const p = state.player;
  if (state.message) {
    state.message.ttl -= dt;
    if (state.message.ttl <= 0) state.message = null;
  }
  for (const particle of state.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += particle.grav * dt;
  }
  state.particles = state.particles.filter(pt => pt.life > 0);
  for (const effect of state.effects) effect.ttl -= dt;
  state.effects = state.effects.filter(e => e.ttl > 0);
  state.shake = Math.max(0, state.shake - dt * 3);

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const count = Math.ceil(state.countdown);
    if (count !== state.lastCount && count >= 0) {
      state.lastCount = count;
      state.events.push(count === 0 ? 'go' : 'count');
    }
    if (state.countdown <= 0) {
      state.phase = 'racing';
      state.raceTime = 0;
      state.lapStart = 0;
      if (input.gas) {
        state.boost = 0.85;
        setMessage(state, 'GO! Rocket start!', '', 1.6);
        spawnParticles(state, 'boost', 22);
      } else {
        setMessage(state, 'GO!', '', 1.2);
      }
    }
    updateRivals(state, dt, false);
    return;
  }
  if (state.phase !== 'racing') {
    if (state.phase === 'finished') {
      p.speed = approach(p.speed, 0, 2600, dt);
      p.dist += p.speed * dt;
      updateRivals(state, dt, true);
    }
    return;
  }

  state.raceTime += dt;
  const seg = playerSegment(state);
  const speedPercent = p.speed / MAX_SPEED;
  state.skyOffset += seg.curve * speedPercent * dt * 0.55;

  // --- steering, drift and spin ---
  const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  p.steerVisual = approach(p.steerVisual, steer, 7, dt);
  if (p.spin > 0) {
    p.spin -= dt;
    p.spinAngle += dt * 640;
    if (p.spin <= 0) p.spinAngle = 0;
    state.drift.active = false;
    state.drift.charge = 0;
  } else {
    const wantDrift = input.drift && steer !== 0 && p.speed > MAX_SPEED * 0.42;
    if (wantDrift) {
      if (!state.drift.active) { state.drift.active = true; state.drift.dir = steer; state.drift.charge = 0; }
      state.drift.charge += dt;
      if (Math.random() < 0.75) spawnParticles(state, 'spark', 2);
    } else if (state.drift.active) {
      const charge = state.drift.charge;
      state.drift.active = false;
      state.drift.charge = 0;
      if (charge > 1.35) {
        state.boost = Math.max(state.boost, 1.5);
        setMessage(state, 'Turbo drift!', '', 1.1);
        state.events.push('boost');
        spawnParticles(state, 'boost', 24);
      } else if (charge > 0.55) {
        state.boost = Math.max(state.boost, 0.75);
        setMessage(state, 'Drift boost!', '', 1.0);
        state.events.push('boost');
        spawnParticles(state, 'boost', 14);
      }
    }
    const steerRate = 2.35 * (state.drift.active ? 1.4 : 1);
    p.x += steer * steerRate * dt * clamp(speedPercent * 1.6, 0, 1);
    p.x -= seg.curve * CENTRIFUGAL * speedPercent * dt * 1.18;
  }
  p.x = clamp(p.x, -2.55, 2.55);

  // --- speed ---
  const coinBonus = 1 + Math.min(state.coins, 20) * 0.0035;
  let cap = MAX_SPEED * coinBonus;
  if (state.boost > 0) {
    state.boost -= dt;
    cap = MAX_SPEED * 1.42;
    if (Math.random() < 0.8) spawnParticles(state, 'boost', 2);
  }
  p.inCut = seg.cut && Math.sign(p.x) === state.track.cutSide &&
    Math.abs(p.x) > 1.02 && Math.abs(p.x) < 2.42;
  p.offroad = Math.abs(p.x) > 1.02 && !p.inCut;
  if (p.inCut && state.cutAnnouncedLap !== state.lap) {
    state.cutAnnouncedLap = state.lap;
    setMessage(state, 'Canyon Cut!', 'The brave line is the short line', 1.6);
    state.events.push('lap');
  }
  if (p.offroad) {
    cap = Math.min(cap, OFFROAD_MAX);
    state.shake = Math.min(1, state.shake + dt * 4);
    if (p.speed > OFFROAD_MAX && Math.random() < 0.7) spawnParticles(state, 'dust', 2);
  }
  if (p.spin > 0) {
    p.speed = approach(p.speed, 1100, 5200, dt);
  } else if (input.gas) {
    p.speed = approach(p.speed, cap, state.boost > 0 ? 4600 : 2650, dt);
  } else if (input.brake) {
    p.speed = approach(p.speed, 0, 5600, dt);
  } else {
    p.speed = approach(p.speed, 0, 1250, dt);
  }
  if (p.speed > cap) p.speed = approach(p.speed, cap, p.offroad ? 3400 : 900, dt);

  // --- advance, laps and the finish ---
  const prevDist = p.dist;
  const progressRate = p.inCut ? 1.27 : 1; // the cut really is shorter
  p.dist += p.speed * dt * progressRate;
  const lapLen = state.track.length;
  for (let k = 1; k <= TOTAL_LAPS; k++) {
    if (prevDist < k * lapLen && p.dist >= k * lapLen) {
      const lapTime = state.raceTime - state.lapStart;
      state.lapTimes.push(lapTime);
      if (state.bestLap === null || lapTime < state.bestLap) state.bestLap = lapTime;
      state.lapStart = state.raceTime;
      if (k === TOTAL_LAPS) {
        finishRace(state);
      } else {
        state.lap = k + 1;
        resetCoins(state);
        setMessage(state,
          k === TOTAL_LAPS - 1 ? 'FINAL LAP!' : `Lap ${k + 1} of ${TOTAL_LAPS}`,
          `Last lap ${formatTime(lapTime)}`, 2.4);
        state.events.push('lap');
      }
    }
  }
  state.lap = clamp(Math.floor(Math.max(0, p.dist) / lapLen) + 1, 1, TOTAL_LAPS);

  // --- items, timers, pickups ---
  if (input.itemPressed) useItem(state);
  if (state.roulette > 0) {
    state.roulette -= dt;
    const keys = Object.keys(ITEMS);
    state.rouletteShown = keys[Math.floor(state.raceTime * 11) % keys.length];
    if (state.roulette <= 0) grantItem(state);
  }
  if (state.shield > 0) state.shield -= dt;
  if (state.magnet > 0) state.magnet -= dt;
  checkPickups(state);

  // --- rivals, bumps and incoming zaps ---
  updateRivals(state, dt, true);
  state.bumpCooldown -= dt;
  for (const r of state.rivals) {
    const dz = r.dist - p.dist;
    if (Math.abs(dz) < 620 && Math.abs(r.x - p.x) < 0.42 && state.bumpCooldown <= 0) {
      state.bumpCooldown = 0.55;
      p.speed *= 0.9;
      p.x += (p.x >= r.x ? 0.16 : -0.16);
      r.wobble = 1;
      state.shake = Math.min(1, state.shake + 0.55);
      setMessage(state, `Bumped ${r.racer.name}!`, '', 0.9);
      state.events.push('bump');
      spawnParticles(state, 'dust', 8);
    }
  }
  if (state.zapWarning > 0) {
    state.zapWarning -= dt;
    if (state.zapWarning <= 0 && p.spin <= 0) {
      if (state.shield > 0) {
        state.shield = 0;
        setMessage(state, 'Bubble blocked the zap!', '', 1.6);
        state.events.push('shieldPop');
      } else {
        p.spin = 1.15;
        p.spinAngle = 0;
        state.coins = Math.max(0, state.coins - 2);
        setMessage(state, 'Zapped! You spin once', 'A bubble would have blocked that', 1.8);
        state.events.push('spin');
      }
    }
  } else {
    state.aiZapTimer -= dt;
    if (state.aiZapTimer <= 0) {
      state.aiZapTimer = state.difficulty.zapEvery * (0.75 + Math.random() * 0.6);
      const hunter = state.rivals.find(r => p.dist - r.dist > 900 && p.dist - r.dist < 7500);
      if (hunter && state.position <= 5 && p.spin <= 0) {
        state.zapWarning = 0.85;
        setMessage(state, `Static incoming from ${hunter.racer.name}!`, 'Bubble up, or take the spin', 1.1);
        state.events.push('zapWarn');
      }
    }
  }
  updatePosition(state);
}

export { SEG_LEN };
