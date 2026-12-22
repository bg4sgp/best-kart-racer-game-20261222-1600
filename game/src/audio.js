// Procedural WebAudio: engine hum that follows speed, item jingles, and a small
// bass-and-arp loop. Everything is synthesised; the game ships no audio files.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let musicTimer = 0;
  let step = 0;
  const audio = { muted: false, started: false };

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = audio.muted ? 0 : 0.55;
    master.connect(ctx.destination);
    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    engineOsc.connect(filter).connect(engineGain).connect(master);
    engineOsc.start();
    audio.started = true;
    return true;
  }

  function tone(freq, dur, type = "square", vol = 0.16, slideTo = null, delay = 0) {
    if (!ensure()) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol = 0.2, freq = 1200, delay = 0) {
    if (!ensure()) return;
    const t = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    source.connect(filter).connect(gain).connect(master);
    source.start(t);
  }

  audio.unlock = () => { if (ensure() && ctx.state === "suspended") ctx.resume(); };
  audio.toggleMute = () => {
    audio.muted = !audio.muted;
    if (master) master.gain.value = audio.muted ? 0 : 0.55;
    return audio.muted;
  };

  // Called every frame while racing; speed01 is 0..1.15 of top speed.
  audio.engine = (speed01, boosting) => {
    if (!ctx || !engineOsc) return;
    const target = 55 + speed01 * 165 + (boosting ? 35 : 0);
    engineOsc.frequency.setTargetAtTime(target, ctx.currentTime, 0.06);
    engineGain.gain.setTargetAtTime(0.028 + speed01 * 0.05, ctx.currentTime, 0.1);
  };
  audio.engineOff = () => {
    if (ctx && engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
  };

  audio.beep = (final) => tone(final ? 880 : 440, final ? 0.5 : 0.22, "square", 0.18);
  audio.pickup = () => { tone(660, 0.12, "square", 0.14); tone(990, 0.16, "square", 0.14, null, 0.09); };
  audio.boost = () => { noise(0.55, 0.22, 700); tone(220, 0.5, "sawtooth", 0.1, 660); };
  audio.driftReady = (tier) => tone(tier >= 2 ? 1180 : 880, 0.14, "triangle", 0.16);
  audio.spin = () => { tone(700, 0.6, "square", 0.15, 140); noise(0.4, 0.16, 500); };
  audio.pop = () => { noise(0.18, 0.2, 1800); tone(520, 0.2, "sine", 0.14, 180); };
  audio.comet = () => tone(300, 0.7, "sawtooth", 0.1, 1400);
  audio.bump = () => { noise(0.12, 0.18, 300); tone(110, 0.14, "sine", 0.2, 60); };
  audio.lap = () => { tone(784, 0.16, "square", 0.14); tone(1046, 0.24, "square", 0.14, null, 0.14); };
  audio.fanfare = () => {
    [523, 659, 784, 1046, 784, 1046].forEach((freq, i) => tone(freq, 0.32, "square", 0.15, null, i * 0.16));
  };
  audio.click = () => tone(740, 0.07, "triangle", 0.12);

  // A two-bar loop in A minor: bass on the beat, a bright arp over the top.
  const BASS = [110, 0, 110, 0, 130.8, 0, 110, 0, 98, 0, 98, 0, 146.8, 0, 164.8, 0];
  const ARP = [440, 523, 659, 523, 440, 523, 659, 784, 392, 494, 587, 494, 587, 659, 784, 659];
  audio.music = (dt, playing) => {
    if (!ctx || !playing) return;
    musicTimer -= dt;
    if (musicTimer > 0) return;
    musicTimer = 0.155;
    const i = step % 16;
    const lift = Math.floor(step / 64) % 2 === 1 ? 1.189 : 1; // alternate bars lift a minor third
    if (BASS[i]) tone(BASS[i] * lift, 0.16, "triangle", 0.16);
    tone(ARP[i] * lift, 0.12, "square", 0.045);
    if (i % 4 === 2) noise(0.05, 0.05, 6000);
    step++;
  };

  return audio;
}
