// Synthesised sound: engine hum, rain hiss, skid, countdown beeps, finish jingle.
// Everything is WebAudio oscillators and noise — no audio files, no network.
export function createAudio() {
  let ctx = null, engineOsc = null, engineOsc2 = null, engineGain = null;
  let rainSrc = null, rainGain = null, started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      // Engine: two detuned saws through a lowpass.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 28;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 700;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filt);
      engineOsc2.connect(filt);
      filt.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      // Rain: looped white noise through a highpass, quiet.
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      rainSrc = ctx.createBufferSource();
      rainSrc.buffer = buf;
      rainSrc.loop = true;
      const rainFilt = ctx.createBiquadFilter();
      rainFilt.type = 'highpass';
      rainFilt.frequency.value = 1200;
      rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainFilt);
      rainFilt.connect(rainGain);
      rainGain.connect(ctx.destination);
      rainSrc.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function resume() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  return {
    unlock() { resume(); },
    setEngine(speed01, racing) {
      if (!started || !ctx) return;
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(racing ? 0.05 + speed01 * 0.05 : 0, t, 0.1);
      engineOsc.frequency.setTargetAtTime(52 + speed01 * 165, t, 0.08);
      engineOsc2.frequency.setTargetAtTime(26 + speed01 * 82, t, 0.08);
      rainGain.gain.setTargetAtTime(racing ? 0.028 : 0.012, t, 0.4);
    },
    beep(final) {
      if (!ensure()) return;
      resume();
      const t = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = final ? 880 : 440;
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (final ? 0.5 : 0.18));
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + (final ? 0.5 : 0.2));
    },
    skid(on) {
      if (!started || !ctx) return;
      // Skid is folded into the rain noise by lifting its gain briefly.
      rainGain.gain.setTargetAtTime(on ? 0.05 : 0.028, ctx.currentTime, 0.05);
    },
    jingle() {
      if (!ensure()) return;
      resume();
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => {
        const t = ctx.currentTime + i * 0.13;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.14, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        o.connect(g); g.connect(ctx.destination);
        o.start(t); o.stop(t + 0.32);
      });
    },
  };
}
