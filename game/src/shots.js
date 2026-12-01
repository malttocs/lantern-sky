// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward from a
// fresh world for a fixed number of steps, steered by a simple autopilot (look ahead each way the
// lantern could move, keep clear of crows and firework bursts, chase the lowest collectible when
// that is safe, and hold altitude by boosting), so the frame is what a short game really looks
// like and the same seed always gives the same frame.
import { CROW, FIELD, FIREWORK, LANTERN, STEP, WAVE } from './config.js';
import { burstRadius, EVENT_OVER, KIND_CROW, KIND_FIREFLY, KIND_FIREWORK, KIND_MOONCAKE, PHASE_BURST, PHASE_ROCKET, windAt } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 600;
/**
 * How far ahead, in seconds, the autopilot checks each way it could move: the play scene's pilot
 * looks well ahead and keeps all its lives; the end scene's looks only a moment ahead, so it is
 * caught out once the sky gets busy, as a hurried player is.
 */
const HORIZON_PLAY = 0.7;
const HORIZON_END = 0.25;
const SAMPLE = 1 / 30;
const DIRECTIONS = [0, -1, 1];
/** Extra room, each side, it keeps between the lantern and a hazard. */
const MARGIN = 12;

/** The altitude the lantern wants to hold: the lowest collectible's height, kept off the roofs. */
function altitudeTarget(state) {
  let best = null;
  for (let index = 0; index < state.items.length; index += 1) {
    const item = state.items[index];
    if (!item.active) continue;
    if (item.kind !== KIND_FIREFLY && item.kind !== KIND_MOONCAKE) continue;
    if (best === null || item.y > best.y) best = item;
  }
  if (best === null) return 320;
  return Math.min(520, Math.max(180, best.y));
}

/** Whether the lantern should be boosting at this height and fall speed. */
function boostWanted(state, y, vy) {
  if (y + LANTERN.height > FIELD.roofY - 40) return true;
  if (y > altitudeTarget(state) + 20) return true;
  if (vy > 120 && y > 420) return true;
  return false;
}

/** Seconds until steering in `direction` (-1, 0, 1) runs the lantern into something; Infinity when it never does. */
function timeToHit(state, direction, horizon) {
  const player = state.player;
  let x = player.x;
  let y = player.y;
  let vy = player.vy;
  let elapsed = state.elapsed;
  let grace = player.invulnerable;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    elapsed += SAMPLE;
    grace = Math.max(0, grace - SAMPLE);
    const wave = Math.min(WAVE.max, 1 + Math.floor(elapsed / WAVE.seconds));
    const boost = boostWanted(state, y, vy);
    vy += LANTERN.gravity * SAMPLE;
    if (boost) vy -= LANTERN.thrust * SAMPLE;
    vy = Math.max(-LANTERN.maxRise, Math.min(LANTERN.maxFall, vy));
    y += vy * SAMPLE;
    x += (direction * LANTERN.speed + windAt(elapsed, wave)) * SAMPLE;
    x = Math.min(FIELD.width - LANTERN.width, Math.max(0, x));
    if (y < FIELD.topY) {
      y = FIELD.topY;
      if (vy < 0) vy = 0;
    }
    if (y + LANTERN.height > FIELD.roofY) {
      if (grace === 0) return t;
      y = FIELD.roofY - LANTERN.height;
      vy = -220;
    }
    if (grace > 0) continue;
    for (let index = 0; index < state.items.length; index += 1) {
      const item = state.items[index];
      if (!item.active) continue;
      if (item.kind === KIND_CROW) {
        const cx = item.x + item.vx * t;
        const cy = item.baseY + Math.sin(elapsed * 9 + item.bob) * 5;
        if (cx < x + LANTERN.width + MARGIN && cx + CROW.width > x - MARGIN && cy < y + LANTERN.height && cy + CROW.height > y) return t;
      } else if (item.kind === KIND_FIREWORK) {
        let by;
        let age;
        if (item.phase === PHASE_ROCKET) {
          const burstIn = (item.y - item.burstY) / item.speed;
          if (t < burstIn) continue;
          by = item.burstY;
          age = t - burstIn;
        } else {
          by = item.y;
          age = item.age + t;
        }
        if (age > FIREWORK.burstLife) continue;
        const r = burstRadius(age, item.maxR);
        const dx = x + LANTERN.width / 2 - item.x;
        const dy = y + LANTERN.height / 2 - by;
        const reach = r + LANTERN.width * 0.42 + MARGIN;
        if (dx * dx + dy * dy < reach * reach) return t;
      }
    }
  }
  return Infinity;
}

/** Of the safe ways to move, the one toward the lowest collectible (or the centre); else the one that is hit last. */
function autopilot(state, horizon) {
  const player = state.player;
  let target = null;
  for (let index = 0; index < state.items.length; index += 1) {
    const item = state.items[index];
    if (!item.active) continue;
    if (item.kind !== KIND_FIREFLY && item.kind !== KIND_MOONCAKE) continue;
    if (target === null || item.y > target.y) target = item;
  }
  const centre = player.x + LANTERN.width / 2;
  const tx = target === null ? FIELD.width / 2 : target.x + target.width / 2;
  const wanted = tx > centre + 8 ? 1 : tx < centre - 8 ? -1 : 0;
  let best = wanted;
  let bestTime = timeToHit(state, wanted, horizon);
  for (let index = 0; index < DIRECTIONS.length && bestTime !== Infinity; index += 1) {
    const time = timeToHit(state, DIRECTIONS[index], horizon);
    if (time > bestTime) {
      bestTime = time;
      best = DIRECTIONS[index];
    }
  }
  return { steer: best, boost: boostWanted(state, player.y, player.vy) };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { steer: 0, boost: false }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const horizon = name === 'end' ? HORIZON_END : HORIZON_PLAY;
  for (let index = 0; index < limit / STEP; index += 1) {
    if (world.step(STEP, autopilot(world.state, horizon), false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
