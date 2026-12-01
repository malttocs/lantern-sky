// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. A night
// sky over a Chinese town: a gradient sky, twinkling stars, a big moon, three layers of rooftops
// with lit windows, and a glowing paper lantern. Text that holds a number is rebuilt only when
// the number changes, so a frame allocates nothing.
import { CROW, FIELD, FIREWORK, FONT, LANTERN, LIVES, PALETTE } from './config.js';
import { burstRadius, KIND_CROW, KIND_FIREFLY, KIND_FIREWORK, KIND_MOONCAKE, PHASE_BURST, PHASE_ROCKET } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The panel's width; its height grows with its lines: room for the title, the lines and the prompt. */
const PANEL = { width: 640, top: 150, line: 34, bottom: 70 };
const LIFE_W = 16;
const LIFE_H = 20;
const LIFE_GAP = 10;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

/** A tiny deterministic hash: the same building index always gets the same height and windows. */
function hash(n) {
  let h = (n * 2654435761) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const waveLabel = cachedLabel('Wave ');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const comboLabel = cachedLabel('Combo x');

  // Stars: fixed positions, so the sky is the same every frame and every screenshot.
  const stars = [];
  for (let i = 0; i < 110; i += 1) {
    stars.push({ x: hash(i * 3 + 1) * FIELD.width, y: hash(i * 3 + 2) * 560, r: 0.6 + hash(i * 3 + 3) * 1.4, phase: hash(i * 7 + 5) * Math.PI * 2 });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawSky(elapsed) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.55, PALETTE.skyMid);
    gradient.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stars, twinkling on their own phase.
    for (const star of stars) {
      context.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * 1.5 + star.phase));
      context.fillStyle = PALETTE.star;
      context.beginPath();
      context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    // The moon, top right, with a soft glow and a few darker patches.
    const mx = 1076;
    const my = 128;
    const mr = 62;
    const glow = context.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 2.4);
    glow.addColorStop(0, 'rgba(245, 233, 200, 0.28)');
    glow.addColorStop(1, 'rgba(245, 233, 200, 0)');
    context.fillStyle = glow;
    context.fillRect(mx - mr * 2.4, my - mr * 2.4, mr * 4.8, mr * 4.8);
    context.fillStyle = PALETTE.moon;
    context.beginPath();
    context.arc(mx, my, mr, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(190, 175, 140, 0.35)';
    context.beginPath();
    context.arc(mx - 20, my - 12, 12, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(mx + 16, my + 18, 9, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(mx + 24, my - 26, 7, 0, Math.PI * 2);
    context.fill();
  }

  function drawRoofs(elapsed) {
    // Three layers of rooftops, drifting slowly at different speeds. Buildings are a repeating
    // pattern off a deterministic hash of their world index, so the skyline scrolls seamlessly
    // and is identical on every run.
    const layers = [
      { speed: 5, color: PALETTE.roofFar, minH: 14, maxH: 34, bw: 110, windows: false },
      { speed: 10, color: PALETTE.roofMid, minH: 26, maxH: 56, bw: 130, windows: true },
      { speed: 18, color: PALETTE.roofNear, minH: 42, maxH: 80, bw: 150, windows: true },
    ];
    for (const layer of layers) {
      const worldX = elapsed * layer.speed;
      const first = Math.floor(worldX / layer.bw) - 1;
      const count = Math.ceil(FIELD.width / layer.bw) + 2;
      for (let k = first; k < first + count; k += 1) {
        const h = layer.minH + hash(k * 13 + layer.bw) * (layer.maxH - layer.minH);
        const x = k * layer.bw - worldX;
        const w = layer.bw * (0.72 + hash(k * 29 + layer.bw) * 0.2);
        const top = FIELD.height - h;
        context.fillStyle = layer.color;
        context.fillRect(x, top, w, h);
        // A little upturned roof cap on the nearer layers.
        if (layer.windows) context.fillRect(x - 4, top - 6, w + 8, 6);
        if (layer.windows && hash(k * 41 + layer.bw) < 0.55) {
          context.fillStyle = PALETTE.window;
          const wy = top + 12 + hash(k * 53 + layer.bw) * Math.max(4, h - 26);
          context.fillRect(x + w * 0.3, wy, 7, 9);
          context.fillRect(x + w * 0.6, wy + 2, 7, 9);
        }
      }
    }
  }

  function drawLantern(state, elapsed) {
    const p = state.player;
    const cx = p.x + p.width / 2;
    const cy = p.y + p.height / 2;
    // Glow.
    const glow = context.createRadialGradient(cx, cy, 6, cx, cy, 95);
    glow.addColorStop(0, 'rgba(255, 157, 46, 0.30)');
    glow.addColorStop(1, 'rgba(255, 157, 46, 0)');
    context.fillStyle = glow;
    context.fillRect(cx - 95, cy - 95, 190, 190);
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (p.invulnerable !== 0 && Math.floor(p.invulnerable * 10) % 2 === 0) return;
    context.save();
    context.translate(cx, cy);
    context.rotate(Math.max(-0.18, Math.min(0.18, p.vy / 1600)));
    // Body: a paper lantern, bulging at the middle.
    context.fillStyle = PALETTE.lantern;
    context.beginPath();
    context.ellipse(0, 0, 23, 27, 0, 0, Math.PI * 2);
    context.fill();
    // Ribs.
    context.strokeStyle = PALETTE.lanternDeep;
    context.lineWidth = 1.5;
    for (const off of [-13, 0, 13]) {
      context.beginPath();
      context.moveTo(off * 0.7, -26);
      context.quadraticCurveTo(off, 0, off * 0.7, 26);
      context.stroke();
    }
    // A lighter stripe where the light catches it, and the flame inside.
    context.fillStyle = 'rgba(255, 210, 122, 0.5)';
    context.beginPath();
    context.ellipse(-8, -4, 5, 22, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.lanternHot;
    context.beginPath();
    context.ellipse(0, 2, 5 + Math.sin(elapsed * 13) * 1, 8 + Math.sin(elapsed * 17) * 1.5, 0, 0, Math.PI * 2);
    context.fill();
    // Caps, and a tassel swaying below.
    context.fillStyle = PALETTE.lanternRed;
    context.fillRect(-9, -31, 18, 5);
    context.fillRect(-7, 26, 14, 4);
    const sway = Math.sin(elapsed * 3) * 5;
    context.strokeStyle = PALETTE.lanternRed;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, 30);
    context.lineTo(sway, 46);
    context.stroke();
    context.fillRect(sway - 2, 46, 4, 7);
    context.restore();
  }

  function drawFirefly(item, elapsed) {
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2;
    const pulse = 0.7 + 0.3 * Math.sin(elapsed * 6 + item.bob);
    const glow = context.createRadialGradient(cx, cy, 1, cx, cy, 14 * pulse);
    glow.addColorStop(0, 'rgba(255, 217, 77, 0.85)');
    glow.addColorStop(1, 'rgba(255, 217, 77, 0)');
    context.fillStyle = glow;
    context.fillRect(cx - 16, cy - 16, 32, 32);
    context.fillStyle = PALETTE.firefly;
    context.beginPath();
    context.arc(cx, cy, 3.5, 0, Math.PI * 2);
    context.fill();
  }

  function drawMooncake(item) {
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2;
    const r = item.width / 2;
    context.fillStyle = PALETTE.mooncake;
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.mooncakeDark;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(cx, cy, r - 3, 0, Math.PI * 2);
    context.stroke();
    // A little five-petal flower in the middle.
    context.fillStyle = PALETTE.mooncakeDark;
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      context.beginPath();
      context.arc(cx + Math.cos(a) * 4.5, cy + Math.sin(a) * 4.5, 2.2, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = PALETTE.lanternHot;
    context.beginPath();
    context.arc(cx, cy, 2, 0, Math.PI * 2);
    context.fill();
  }

  function drawRocket(item) {
    const cx = item.x;
    const cy = item.y;
    const trail = context.createLinearGradient(cx, cy, cx, cy + 34);
    trail.addColorStop(0, 'rgba(255, 220, 130, 0.9)');
    trail.addColorStop(1, 'rgba(255, 220, 130, 0)');
    context.strokeStyle = trail;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(cx, cy);
    context.lineTo(cx, cy + 34);
    context.stroke();
    context.fillStyle = '#fff3c4';
    context.beginPath();
    context.arc(cx, cy, 3.5, 0, Math.PI * 2);
    context.fill();
  }

  function drawBurst(item) {
    const cx = item.x;
    const cy = item.y;
    const r = burstRadius(item.age, item.maxR);
    const fade = Math.max(0, 1 - item.age / FIREWORK.burstLife);
    const colors = [PALETTE.fireworkGold, PALETTE.fireworkCyan, PALETTE.firework];
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2 + item.bob;
      const len = r * (0.55 + 0.45 * ((i * 7) % 10) / 10);
      context.globalAlpha = fade;
      context.strokeStyle = colors[i % 3];
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(cx + Math.cos(a) * len * 0.55, cy + Math.sin(a) * len * 0.55);
      context.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      context.stroke();
    }
    context.globalAlpha = fade * 0.55;
    context.strokeStyle = PALETTE.fireworkGold;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.stroke();
    context.globalAlpha = 1;
  }

  function drawCrow(item, elapsed) {
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2;
    const dir = item.vx >= 0 ? 1 : -1;
    const flap = Math.sin(elapsed * 10 + item.bob) * 0.75;
    context.fillStyle = PALETTE.crow;
    context.save();
    context.translate(cx, cy);
    context.scale(dir, 1);
    // Wings, flapping.
    context.beginPath();
    context.moveTo(-6, -2);
    context.quadraticCurveTo(-16, -18 - flap * 14, -26, -14 - flap * 18);
    context.quadraticCurveTo(-14, -4, -6, -2);
    context.fill();
    context.beginPath();
    context.moveTo(4, -2);
    context.quadraticCurveTo(14, -16 - flap * 12, 24, -10 - flap * 16);
    context.quadraticCurveTo(12, -2, 4, -2);
    context.fill();
    // Body, head and beak, tail.
    context.beginPath();
    context.ellipse(0, 0, 26, 10, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(24, -4, 8, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(30, -6);
    context.lineTo(40, -3);
    context.lineTo(30, -1);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(-24, -2);
    context.lineTo(-38, -8);
    context.lineTo(-38, 2);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawItems(state, elapsed) {
    for (let index = 0; index < state.items.length; index += 1) {
      const item = state.items[index];
      if (!item.active) continue;
      if (item.kind === KIND_FIREFLY) drawFirefly(item, elapsed);
      else if (item.kind === KIND_MOONCAKE) drawMooncake(item);
      else if (item.kind === KIND_FIREWORK) {
        if (item.phase === PHASE_ROCKET) drawRocket(item);
        else drawBurst(item);
      } else if (item.kind === KIND_CROW) drawCrow(item, elapsed);
    }
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    text(scoreLabel(state.score), 24, 20, 28, PALETTE.text, 'left');
    text(waveLabel(state.wave), FIELD.width / 2, 20, 28, PALETTE.text, 'center');
    if (state.combo > 1) text(comboLabel(state.combo), 24, 54, 22, PALETTE.accent, 'left');
    const firstLife = FIELD.width - 24 - LIVES * (LIFE_W + LIFE_GAP) + LIFE_GAP;
    text('Lives', firstLife - 12, 20, 28, PALETTE.text, 'right');
    for (let life = 0; life < LIVES; life += 1) {
      const lx = firstLife + life * (LIFE_W + LIFE_GAP);
      const ly = 24;
      if (life < state.lives) {
        context.fillStyle = PALETTE.lantern;
        context.beginPath();
        context.ellipse(lx + LIFE_W / 2, ly + LIFE_H / 2, LIFE_W / 2, LIFE_H / 2, 0, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = PALETTE.lanternRed;
        context.fillRect(lx + LIFE_W / 2 - 4, ly - 3, 8, 3);
      } else {
        context.strokeStyle = PALETTE.muted;
        context.lineWidth = 1.5;
        context.beginPath();
        context.ellipse(lx + LIFE_W / 2, ly + LIFE_H / 2, LIFE_W / 2, LIFE_H / 2, 0, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, PANEL.width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, PANEL.width, height, 16);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.accent, 'center');
  }

  const TITLE_LINES = [
    'Ride the lantern through the night sky.',
    'Collect fireflies (+10) and mooncakes (+25).',
    'Dodge firework bursts and crows — 3 lives.',
    'Hold Space / ↑ / W or hold the mouse to rise.',
    'Steer with ← → / A D or move the mouse. M mutes.',
    '',
  ];
  const PAUSED_LINES = ['The night waits for you.'];
  const OVER_LINES = ['', ''];

  /** Paint one frame: the sky, the town, the traffic, the lantern, then the HUD or a panel. */
  function draw(state, screen, best, elapsed) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(elapsed);
    drawRoofs(elapsed);
    drawItems(state, elapsed);
    drawLantern(state, elapsed);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = bestLabel(best);
      drawPanel('Lantern Sky', TITLE_LINES, 'Press Space or click to start');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      drawPanel('Game over', OVER_LINES, 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
