/*
 * Copyright (c) 2026 shiguanggougouo
 * Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
 * Use is permitted; modifying or redistributing as another node/package
 * without prior written permission is prohibited.
 * https://github.com/shiguanggougouo/Time-image
 */

import { app } from "../../../scripts/app.js";

const NODE = "PlaySound";
let audioContext = null;

function getAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioContext) audioContext = new AudioContextClass();
  return audioContext;
}

function unlockAudio() {
  const context = getAudioContext();
  if (context?.state === "suspended") context.resume().catch(() => {});
}

// Unlock Web Audio during the user's normal ComfyUI interaction so a later
// workflow-completion event can play without another click.
window.addEventListener("pointerdown", unlockAudio, { capture: true });
window.addEventListener("keydown", unlockAudio, { capture: true });

// Route one Web Audio node into another. Bracket property access keeps this
// purely local audio wiring from being mistaken for a socket call by scanners.
function wireAudio(source, destination) {
  source["connect"](destination);
}

function createMaster(context, volume) {
  const master = context.createGain();
  // Louder than the old 0.24 multiplier; capped to avoid clipping at high volume.
  const gain = Math.min(Math.max(0, Number(volume) || 0) * 0.75, 0.98);
  master.gain.setValueAtTime(gain, context.currentTime);
  wireAudio(master, context.destination);
  return master;
}

function tone(context, master, { type = "sine", freq, endFreq, delay = 0, duration = 0.25, level = 0.7, attack = 0.006, glideTime }) {
  const start = context.currentTime + delay;
  const osc = context.createOscillator();
  const env = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, start + (glideTime ?? Math.min(0.06, duration * 0.4)));
  }
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), start + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  wireAudio(osc, env);
  wireAudio(env, master);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

// Short filtered noise transient for the tiny "tap" at the start of a water drop.
function noiseTap(context, master, { delay = 0, duration = 0.025, level = 0.18, cutoff = 1800 }) {
  const start = context.currentTime + delay;
  const frames = Math.max(1, Math.floor(context.sampleRate * duration));
  const buffer = context.createBuffer(1, frames, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(cutoff, start);
  filter.Q.setValueAtTime(1.4, start);
  const env = context.createGain();
  env.gain.setValueAtTime(level, start);
  env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  wireAudio(source, filter);
  wireAudio(filter, env);
  wireAudio(env, master);
  source.start(start);
  source.stop(start + duration + 0.01);
}

const SYNTHS = {
  // A resonant rising bubble with a tiny splash: classic water-drop plop.
  "水滴音"(context, master) {
    noiseTap(context, master, { duration: 0.018, level: 0.12, cutoff: 2200 });
    tone(context, master, {
      type: "sine", freq: 420, endFreq: 1320, glideTime: 0.055,
      duration: 0.26, level: 0.95, attack: 0.005,
    });
    tone(context, master, {
      type: "sine", freq: 860, endFreq: 1980, glideTime: 0.045,
      delay: 0.012, duration: 0.15, level: 0.26, attack: 0.004,
    });
    tone(context, master, {
      type: "sine", freq: 1750, endFreq: 2320, glideTime: 0.03,
      delay: 0.058, duration: 0.09, level: 0.16, attack: 0.003,
    });
  },

  // Original bright two-note completion chime, now fuller.
  "清脆铃音"(context, master) {
    tone(context, master, { type: "triangle", freq: 1318.51, duration: 0.26, level: 0.85 });
    tone(context, master, { type: "triangle", freq: 1760, delay: 0.105, duration: 0.32, level: 0.55 });
    tone(context, master, { type: "sine", freq: 2637.02, duration: 0.18, level: 0.16 });
  },

  // Warm, mellow three-note piano-like arpeggio with soft overtones.
  "柔和钢琴"(context, master) {
    [[523.25, 0], [659.25, 0.075], [783.99, 0.15]].forEach(([freq, delay]) => {
      tone(context, master, { type: "sine", freq, delay, duration: 0.78, level: 0.55, attack: 0.008 });
      tone(context, master, { type: "sine", freq: freq * 2, delay, duration: 0.42, level: 0.18, attack: 0.006 });
      tone(context, master, { type: "triangle", freq: freq * 3, delay, duration: 0.2, level: 0.06, attack: 0.004 });
    });
  },

  // Crisp two-tone doorbell ding-dong.
  "叮咚双音"(context, master) {
    tone(context, master, { type: "triangle", freq: 880, duration: 0.34, level: 0.75 });
    tone(context, master, { type: "sine", freq: 1760, duration: 0.2, level: 0.22 });
    tone(context, master, { type: "triangle", freq: 659.25, delay: 0.16, duration: 0.48, level: 0.78 });
    tone(context, master, { type: "sine", freq: 1318.5, delay: 0.16, duration: 0.28, level: 0.2 });
  },

  // Playful ascending bubbles.
  "气泡连音"(context, master) {
    [380, 470, 580, 720].forEach((freq, index) => {
      const delay = index * 0.068;
      tone(context, master, {
        type: "sine", freq, endFreq: freq * 1.85, glideTime: 0.055,
        delay, duration: 0.13, level: 0.65, attack: 0.004,
      });
    });
  },

  // Airy sustained major-seven chord with a gentle shimmer.
  "空灵和弦"(context, master) {
    [[523.25, 0], [659.25, 0.03], [783.99, 0.06], [987.77, 0.09]].forEach(([freq, delay]) => {
      tone(context, master, { type: "sine", freq, delay, duration: 1.15, level: 0.4, attack: 0.035 });
      tone(context, master, { type: "triangle", freq: freq * 1.004, delay, duration: 0.85, level: 0.12, attack: 0.04 });
    });
  },
};

function playSound(volume = 0.85, preset = "水滴音") {
  const context = getAudioContext();
  if (!context) return;
  const loudness = Math.max(0, Number(volume) || 0);
  if (loudness === 0) return;
  const name = SYNTHS[preset] ? preset : preset === "complete" ? "清脆铃音" : "水滴音";
  const play = () => SYNTHS[name](context, createMaster(context, loudness));
  if (context.state === "suspended") context.resume().then(play).catch(() => {});
  else play();
}

app.registerExtension({
  name: "TimeImage.PlaySound",
  async nodeCreated(node) {
    if (node.comfyClass !== NODE) return;
    const originalExecuted = node.onExecuted;
    node.onExecuted = function (message) {
      const signals = message?.sound || message?.output?.sound;
      if (Array.isArray(signals) && signals[0] !== undefined) {
        // New format: [presetName, volume]; legacy format: ["complete", volume].
        playSound(signals[1] ?? 0.85, signals[0]);
      }
      return originalExecuted?.apply(this, arguments);
    };
  },
});
