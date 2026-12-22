// Tiny WebAudio synth: engine hum tied to speed, countdown beeps, item and
// hit effects, and a finish jingle. No audio files, nothing to download.
// Browsers require a user gesture first, so the context starts lazily.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    return true;
  }

  function blip(freq, seconds, type = 'square', volume = 0.12, slideTo = null) {
    if (muted || !ensure()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  return {
    unlock() { if (!muted) ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    // speedRatio 0..1.3 (boost pushes past 1); silent when not racing.
    engine(speedRatio, racing) {
      if (!ctx || muted) return;
      const target = racing ? 0.028 + Math.min(speedRatio, 1.3) * 0.035 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165, ctx.currentTime, 0.05);
    },
    countdown(final) { blip(final ? 880 : 440, final ? 0.45 : 0.18, 'square', 0.14); },
    pickup() { blip(660, 0.12, 'triangle', 0.16, 1320); },
    itemReady() { blip(990, 0.1, 'triangle', 0.12); setTimeout(() => blip(1320, 0.14, 'triangle', 0.12), 90); },
    boost() { blip(300, 0.4, 'sawtooth', 0.1, 900); },
    spin() { blip(700, 0.5, 'square', 0.12, 140); },
    bump() { blip(120, 0.15, 'triangle', 0.18, 60); },
    shieldPop() { blip(520, 0.25, 'sine', 0.16, 180); },
    lap() { blip(784, 0.14, 'triangle', 0.14); setTimeout(() => blip(1046, 0.2, 'triangle', 0.14), 120); },
    finish() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.32, 'triangle', 0.16), i * 150));
    },
  };
}
