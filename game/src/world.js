// The game's rules and state, with no drawing and no browser in it: the paper lantern, the
// night sky's traffic (fireflies, mooncakes, fireworks and crows), spawning, collisions, score,
// combo, lives and wave. step() advances one fixed step and returns what happened as bit flags,
// so the caller can react without the world knowing about screens or sound. Nothing here
// allocates after createWorld returns.
import { COMBO, CROW, FIELD, FIREFLY, FIREWORK, LANTERN, LIVES, MOONCAKE, POOL_SIZE, WAVE, WIND } from './config.js';

export const KIND_FIREFLY = 0;
export const KIND_MOONCAKE = 1;
export const KIND_FIREWORK = 2;
export const KIND_CROW = 3;

export const PHASE_ROCKET = 0;
export const PHASE_BURST = 1;

export const EVENT_HIT = 1;
export const EVENT_COLLECT = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE = 8;
export const EVENT_MOONCAKE = 16;
export const EVENT_BURST = 32;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/** A burst's danger radius at `age` seconds after it burst, out of its own full radius. */
export function burstRadius(age, maxR = FIREWORK.burstMaxRadius) {
  return maxR * Math.min(1, age / FIREWORK.burstGrow);
}

/** The sideways wind at `elapsed` seconds into wave `wave`: a slow gust that grows with the wave. */
export function windAt(elapsed, wave) {
  return Math.sin((elapsed * Math.PI * 2) / WIND.gustPeriod) * Math.min(WIND.max, WIND.base + WIND.perWave * (wave - 1));
}

export function createWorld(random) {
  const player = { x: 0, y: 300, width: LANTERN.width, height: LANTERN.height, vy: 0, invulnerable: 0 };
  const items = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    items.push({ active: false, kind: KIND_FIREFLY, x: 0, y: 0, width: 0, height: 0, speed: 0, vx: 0, phase: PHASE_ROCKET, age: 0, maxR: 0, burstY: 0, baseY: 0, bob: 0 });
  }
  const state = { player, items, score: 0, lives: LIVES, wave: 1, elapsed: 0, combo: 1, comboTimer: 0, wind: 0, fireflyTimer: 0, mooncakeTimer: 0, fireworkTimer: 0, crowTimer: 0 };

  function reset() {
    player.x = (FIELD.width - player.width) / 2;
    player.y = 300;
    player.vy = 0;
    player.invulnerable = 0;
    for (const item of items) item.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.elapsed = 0;
    state.combo = 1;
    state.comboTimer = 0;
    state.wind = 0;
    state.fireflyTimer = 0.4;
    state.mooncakeTimer = 3.0;
    state.fireworkTimer = 1.6;
    state.crowTimer = 2.5;
  }

  function freeItem() {
    for (let index = 0; index < items.length; index += 1) if (!items[index].active) return items[index];
    return null;
  }

  function spawnFirefly() {
    const item = freeItem();
    if (item === null) return;
    const fromLeft = random() < 0.5;
    item.active = true;
    item.kind = KIND_FIREFLY;
    item.width = FIREFLY.size;
    item.height = FIREFLY.size;
    item.speed = FIREFLY.speed + FIREFLY.speedPerWave * (state.wave - 1);
    item.vx = fromLeft ? item.speed : -item.speed;
    item.x = fromLeft ? -item.width : FIELD.width;
    item.baseY = 140 + random() * 420;
    item.y = item.baseY;
    item.bob = random() * Math.PI * 2;
  }

  function spawnMooncake() {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_MOONCAKE;
    item.width = MOONCAKE.size;
    item.height = MOONCAKE.size;
    item.speed = MOONCAKE.speed;
    item.vx = 0;
    item.x = 80 + random() * (FIELD.width - 160);
    item.y = FIELD.roofY - 10;
    item.baseY = item.y;
    item.bob = random() * Math.PI * 2;
  }

  function spawnFirework() {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_FIREWORK;
    item.width = 8;
    item.height = 8;
    item.speed = FIREWORK.rocketSpeed + FIREWORK.rocketSpeedPerWave * (state.wave - 1);
    item.vx = 0;
    item.phase = PHASE_ROCKET;
    item.age = 0;
    item.maxR = FIREWORK.burstMaxRadius * (0.85 + random() * 0.3);
    item.x = 60 + random() * (FIELD.width - 120);
    item.y = FIELD.roofY;
    item.burstY = 180 + random() * 240;
    item.bob = random() * Math.PI * 2;
  }

  function spawnCrow() {
    const item = freeItem();
    if (item === null) return;
    const fromLeft = random() < 0.5;
    item.active = true;
    item.kind = KIND_CROW;
    item.width = CROW.width;
    item.height = CROW.height;
    item.speed = CROW.speed + CROW.speedPerWave * (state.wave - 1);
    item.vx = fromLeft ? item.speed : -item.speed;
    item.x = fromLeft ? -item.width : FIELD.width;
    item.baseY = 140 + random() * 400;
    item.y = item.baseY;
    item.bob = random() * Math.PI * 2;
  }

  function fireflyInterval() {
    return Math.max(FIREFLY.minInterval, FIREFLY.interval * FIREFLY.intervalScale ** (state.wave - 1));
  }

  function fireworkInterval() {
    return Math.max(FIREWORK.minInterval, FIREWORK.interval * FIREWORK.intervalScale ** (state.wave - 1));
  }

  function crowInterval() {
    return Math.max(CROW.minInterval, CROW.interval * CROW.intervalScale ** (state.wave - 1));
  }

  /**
   * One fixed step. `control` is { steer: -1 | 0 | 1, boost: boolean }. With `harmless` set (the
   * title screen's backdrop) things fly but nothing touches the lantern and nothing scores.
   */
  function step(dt, control, harmless) {
    let events = 0;
    state.elapsed += dt;
    const wave = Math.min(WAVE.max, 1 + Math.floor(state.elapsed / WAVE.seconds));
    if (wave !== state.wave) {
      state.wave = wave;
      if (!harmless) events |= EVENT_WAVE;
    }
    state.wind = windAt(state.elapsed, state.wave);

    if (harmless) {
      // Hover off to the left of the title panel, bobbing, so the lantern is seen, not hidden.
      player.x = 170;
      player.y = 300 + Math.sin(state.elapsed * 1.1) * 26;
      player.vy = 0;
    } else {
      player.vy += LANTERN.gravity * dt;
      if (control.boost) player.vy -= LANTERN.thrust * dt;
      player.vy = Math.max(-LANTERN.maxRise, Math.min(LANTERN.maxFall, player.vy));
      player.y += player.vy * dt;
      player.x += (control.steer * LANTERN.speed + state.wind) * dt;
      player.x = Math.min(FIELD.width - player.width, Math.max(0, player.x));
      if (player.y < FIELD.topY) {
        player.y = FIELD.topY;
        if (player.vy < 0) player.vy = 0;
      }
      if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
      if (state.comboTimer > 0) {
        state.comboTimer = Math.max(0, state.comboTimer - dt);
        if (state.comboTimer === 0) state.combo = 1;
      }
      // The rooftops are the floor: touching them costs a life, and the lantern bounces back up.
      if (player.y + player.height > FIELD.roofY) {
        player.y = FIELD.roofY - player.height;
        player.vy = -220;
        if (player.invulnerable === 0) {
          state.lives -= 1;
          player.invulnerable = LANTERN.invulnerable;
          state.combo = 1;
          state.comboTimer = 0;
          events |= EVENT_HIT;
          if (state.lives === 0) {
            events |= EVENT_OVER;
            return events;
          }
        }
      }
    }

    state.fireflyTimer -= dt;
    if (state.fireflyTimer <= 0) {
      spawnFirefly();
      state.fireflyTimer += fireflyInterval() + random() * FIREFLY.intervalJitter;
    }
    state.mooncakeTimer -= dt;
    if (state.mooncakeTimer <= 0) {
      spawnMooncake();
      state.mooncakeTimer += MOONCAKE.interval + random() * MOONCAKE.intervalJitter;
    }
    state.fireworkTimer -= dt;
    if (state.fireworkTimer <= 0) {
      spawnFirework();
      state.fireworkTimer += fireworkInterval() + random() * FIREWORK.intervalJitter;
    }
    state.crowTimer -= dt;
    if (state.crowTimer <= 0) {
      spawnCrow();
      state.crowTimer += crowInterval() + random() * CROW.intervalJitter;
    }

    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (!item.active) continue;
      if (item.kind === KIND_FIREFLY) {
        item.x += item.vx * dt;
        item.y = item.baseY + Math.sin(state.elapsed * 2.2 + item.bob) * 10;
        if (item.x < -40 || item.x > FIELD.width + 40) item.active = false;
      } else if (item.kind === KIND_MOONCAKE) {
        item.y -= item.speed * dt;
        item.x += Math.sin(state.elapsed * 1.4 + item.bob) * 14 * dt;
        if (item.y < FIELD.topY - 40) item.active = false;
      } else if (item.kind === KIND_FIREWORK) {
        if (item.phase === PHASE_ROCKET) {
          item.y -= item.speed * dt;
          if (item.y <= item.burstY) {
            item.phase = PHASE_BURST;
            item.age = 0;
            if (!harmless) events |= EVENT_BURST;
          }
        } else {
          item.age += dt;
          if (item.age > FIREWORK.burstLife) {
            item.active = false;
            if (!harmless) state.score += FIREWORK.dodgePoints;
          }
        }
      } else {
        item.x += item.vx * dt;
        item.y = item.baseY + Math.sin(state.elapsed * 9 + item.bob) * 5;
        if (item.x < -90 || item.x > FIELD.width + 90) item.active = false;
      }
      if (harmless || !item.active) continue;
      if (item.kind === KIND_FIREFLY || item.kind === KIND_MOONCAKE) {
        if (!overlaps(item, player)) continue;
        item.active = false;
        const base = item.kind === KIND_MOONCAKE ? MOONCAKE.points : FIREFLY.points;
        if (state.comboTimer > 0) state.combo = Math.min(COMBO.max, state.combo + 1);
        else state.combo = 1;
        state.comboTimer = COMBO.window;
        state.score += base * state.combo;
        events |= EVENT_COLLECT;
        if (item.kind === KIND_MOONCAKE) events |= EVENT_MOONCAKE;
      } else if (item.kind === KIND_CROW) {
        if (player.invulnerable !== 0 || !overlaps(item, player)) continue;
        state.lives -= 1;
        player.invulnerable = LANTERN.invulnerable;
        state.combo = 1;
        state.comboTimer = 0;
        events |= EVENT_HIT;
        if (state.lives === 0) {
          events |= EVENT_OVER;
          break;
        }
      } else if (item.kind === KIND_FIREWORK && item.phase === PHASE_BURST) {
        if (player.invulnerable !== 0) continue;
        const radius = burstRadius(item.age, item.maxR);
        const dx = player.x + player.width / 2 - item.x;
        const dy = player.y + player.height / 2 - item.y;
        const reach = radius + LANTERN.width * 0.42;
        if (dx * dx + dy * dy >= reach * reach) continue;
        state.lives -= 1;
        player.invulnerable = LANTERN.invulnerable;
        state.combo = 1;
        state.comboTimer = 0;
        events |= EVENT_HIT;
        if (state.lives === 0) {
          events |= EVENT_OVER;
          break;
        }
      }
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
