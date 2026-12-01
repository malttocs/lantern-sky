// Tiny synthesized sounds: no audio files, just oscillators, so the game stays offline and the
// whole game is still a handful of static files. The context is created on the first user
// gesture (a browser only lets sound start after one), and every call is safe when sound is
// off or the context cannot start.
export function createSound() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      context = new AC();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + when;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /** A pentatonic ladder, so a combo climbs the scale instead of repeating one note. */
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0];

  return {
    /** Call on the first gesture; a suspended context resumes so the first sound is heard. */
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    collect(combo) {
      const f = PENTA[Math.min(PENTA.length - 1, (combo - 1) % PENTA.length)];
      tone(f, 0.16, 'sine', 0.22);
      tone(f * 2, 0.1, 'sine', 0.08);
    },
    mooncake() {
      tone(783.99, 0.3, 'sine', 0.2);
      tone(1174.66, 0.35, 'sine', 0.14, 0.05);
    },
    hit() {
      tone(140, 0.28, 'sine', 0.3, 0, 55);
    },
    firework() {
      tone(1200, 0.09, 'triangle', 0.12, 0, 320);
    },
    wave() {
      tone(523.25, 0.12, 'sine', 0.16);
      tone(659.25, 0.12, 'sine', 0.16, 0.09);
      tone(783.99, 0.18, 'sine', 0.16, 0.18);
    },
    start() {
      tone(261.63, 0.12, 'sine', 0.16);
      tone(392.0, 0.12, 'sine', 0.16, 0.09);
      tone(523.25, 0.2, 'sine', 0.18, 0.18);
    },
    over() {
      tone(392.0, 0.2, 'sine', 0.18);
      tone(329.63, 0.2, 'sine', 0.18, 0.16);
      tone(261.63, 0.34, 'sine', 0.18, 0.32);
    },
  };
}
