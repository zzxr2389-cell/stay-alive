import { useHud } from "@/game/store";

export type AudioBus = {
  ensure: () => void;
  setDanger: (v: number) => void;
  foot: () => void;
  hit: () => void;
  chime: () => void;
  creak: () => void;
  whisper: () => void;
  stinger: () => void;
  sync: () => void;
  dispose: () => void;
};

export function getAudio() {
  shared ??= createAudio();
  return shared;
}

let shared: AudioBus | null = null;
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let filter: BiquadFilterNode | null = null;
  let danger = 0;
  let stepBuf: AudioBuffer | null = null;
  let oscA: OscillatorNode | null = null;
  let oscB: OscillatorNode | null = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === "suspended") void ctx.resume();
      applyVolume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 240;
    filter.connect(master);
    oscA = ctx.createOscillator();
    oscB = ctx.createOscillator();
    oscA.type = "sine";
    oscB.type = "triangle";
    oscA.frequency.value = 52;
    oscB.frequency.value = 78;
    const gA = ctx.createGain();
    const gB = ctx.createGain();
    gA.gain.value = 0.045;
    gB.gain.value = 0.02;
    oscA.connect(gA);
    oscB.connect(gB);
    gA.connect(filter);
    gB.connect(filter);
    oscA.start();
    oscB.start();
    const len = Math.floor(ctx.sampleRate * 0.09);
    stepBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = stepBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    applyVolume();
  }

  function applyVolume() {
    if (!master || !ctx) return;
    master.gain.value = useHud.getState().volume * 0.9;
  }

  function blip(freq: number, dur: number, type: OscillatorType, gain: number) {
    if (!ctx || !master) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(master);
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  }

  return {
    ensure,
    setDanger(v: number) {
      danger = v;
      if (!filter || !ctx) return;
      filter.frequency.value = 180 + v * 900;
      if (oscA) oscA.frequency.value = 48 + v * 20;
    },
    foot() {
      if (!ctx || !master || !stepBuf) return;
      const src = ctx.createBufferSource();
      src.buffer = stepBuf;
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 420;
      g.gain.value = 0.18;
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start();
    },
    hit() {
      blip(90, 0.28, "sawtooth", 0.22);
      blip(140, 0.18, "square", 0.06);
    },
    chime() {
      blip(520, 0.4, "sine", 0.08);
      blip(780, 0.5, "sine", 0.05);
    },
    creak() {
      blip(180, 0.45, "triangle", 0.07);
      blip(90, 0.55, "sawtooth", 0.04);
    },
    whisper() {
      if (!ctx || !master || !stepBuf) return;
      const src = ctx.createBufferSource();
      src.buffer = stepBuf;
      src.playbackRate.value = 0.35;
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 1400;
      g.gain.value = 0.12 + danger * 0.08;
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start();
    },
    stinger() {
      blip(70, 0.8, "sawtooth", 0.2);
      blip(40, 1.1, "sine", 0.16);
    },
    sync() {
      applyVolume();
    },
    dispose() {
      oscA?.stop();
      oscB?.stop();
      void ctx?.close();
      ctx = null;
    },
  };
}
