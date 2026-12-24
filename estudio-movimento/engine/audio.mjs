import { join } from 'node:path';
import { rename } from 'node:fs/promises';
import { clamp, random } from '../shared/project.mjs';
import { ffmpeg, run } from './process.mjs';

const RATE = 48000;
const TAU = 2 * Math.PI;

async function decode(args) {
  const data = await run(ffmpeg, ['-hide_banner', '-v', 'error', ...args, '-vn', '-ac', '2',
    '-ar', String(RATE), '-f', 'f32le', 'pipe:1']);
  return new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
}

function synth(project, frames) {
  const samples = new Float32Array(frames * 2);
  const { index, marks } = project;
  const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
  const gestures = project.gestures.map((event, i) => ({ ...event, seed: i * 17 + index * 241 }));
  for (const t of marks.slice(1, 4)) gestures.push({ t, seed: 951 + index, transition: true, strength: 0.75 });

  for (const event of gestures) {
    const part = marks.slice(1, 4).filter(mark => event.t >= mark).length;
    const bad = part < (index === 0 ? 1 : index === 6 ? 3 : 2);
    const amp = event.hero ? 0.265 : event.transition ? 0.155 : 0.097 + event.strength * 0.043;
    const start = Math.floor((event.transition ? Math.max(0, event.t - 0.11) : event.t) * RATE);
    const count = Math.min(frames - start, Math.floor((event.hero ? 0.72 : event.transition ? 0.27 : bad ? 0.18 : 0.26) * RATE));
    const pan = (random(event.seed + 4) - 0.5) * 0.72;
    const freq = notes[Math.floor(random(event.seed) * notes.length)];
    let noiseState = ((event.seed + 1) * 1469599) >>> 0;
    let noiseLow = 0;
    for (let i = 0; i < count; i++) {
      const seconds = i / RATE;
      noiseState = (Math.imul(noiseState, 1664525) + 1013904223) >>> 0;
      const noise = noiseState / 2147483648 - 1;
      noiseLow += (noise - noiseLow) * 0.17;
      const attack = Math.min(1, seconds * 375);
      let wave;
      if (event.transition) {
        const env = Math.sin(Math.PI * i / count) ** 1.5;
        wave = (noise - noiseLow) * env * 0.77 + Math.sin(TAU * (195 * seconds + 550 * seconds ** 2)) * env * 0.21;
      } else if (bad) {
        const base = index === 4 ? 440 : 62 + index * 21;
        wave = Math.sin(TAU * (base * seconds + 1.7 * (1 - Math.exp(-seconds * 25)))) * Math.exp(-seconds * 26)
          + (noiseLow * 0.86 + noise * 0.21) * Math.exp(-seconds * 38);
      } else {
        wave = (Math.sin(TAU * freq * seconds) * 0.52 + Math.sin(TAU * freq * 1.5 * seconds) * 0.22 +
          Math.sin(TAU * freq * 2.01 * seconds) * 0.12) * Math.exp(-seconds * (event.hero ? 7 : 16));
        wave += (noise - noiseLow) * Math.exp(-seconds * 54) * 0.36;
      }
      if (event.hero) wave += Math.sin(TAU * (43 * seconds + (1 - Math.exp(-seconds * 14)) * 1.4)) * Math.exp(-seconds * 9.5) * 0.77;
      const output = wave * amp * attack * Math.min(1, (count - i) / 120);
      samples[(start + i) * 2] += output * (1 - pan);
      samples[(start + i) * 2 + 1] += output * (1 + pan);
    }
  }
  return samples;
}

function speechEnvelope(voice, frames) {
  if (!voice.length) return null;
  const hop = 960;
  const energies = Array.from({ length: Math.ceil(frames / hop) }, (_, block) => {
    let squares = 0;
    for (let i = block * hop; i < Math.min((block + 1) * hop, voice.length / 2); i++) squares += voice[i * 2] ** 2;
    return Math.sqrt(squares / hop);
  });
  const ordered = [...energies].sort((a, b) => b - a);
  const typical = ordered[Math.floor(ordered.length * 0.22)] || 0.02;
  const threshold = Math.max(0.003, typical * 0.071);
  return energies.map((_, i) => energies.slice(Math.max(0, i - 6), i + 4).some(energy => energy >= threshold));
}

async function writeAudio(path, samples) {
  const temp = path.replace(/\.m4a$/, '.tmp.m4a');
  await run(ffmpeg, ['-hide_banner', '-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '2',
    '-i', 'pipe:0', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', temp], { input: Buffer.from(samples.buffer) });
  await rename(temp, path);
}

export async function mixAudio(project, music, voiceDirectory, work) {
  const frames = Math.round(RATE * project.duration);
  const fx = synth(project, frames);
  const [guide, voice] = await Promise.all([
    decode(['-stream_loop', '-1', '-ss', String(project.offset), '-i', music, '-t', String(project.duration)]),
    project.voice ? decode(['-i', join(voiceDirectory, `voz-${project.index + 1}.wav`)]) : new Float32Array(0),
  ]);
  const stereo = new Float32Array(frames * 2);
  const speaking = speechEnvelope(voice, frames);
  let musicLevel = 1;
  for (let i = 0; i < frames; i++) {
    const target = speaking?.[Math.floor(i / 960)] ? 0.12 : 1;
    musicLevel += (target - musicLevel) * (target < musicLevel ? 0.0021 : 0.00017);
    const tail = clamp((frames - i) / (RATE * 0.14));
    const musicFade = Math.min(1, i / (RATE * 0.065)) * tail;
    for (let channel = 0; channel < 2; channel++) {
      const sample = i * 2 + channel;
      const dry = fx[sample] * (target < 1 ? 0.66 : 0.91) * tail + (voice[sample] ?? 0) * 0.89;
      fx[sample] = clamp(dry, -0.94, 0.94);
      stereo[sample] = clamp(dry + (guide[sample] ?? 0) * 0.62 * musicLevel * musicFade, -0.94, 0.94);
    }
  }
  await Promise.all([writeAudio(join(work, 'shorts.m4a'), stereo), writeAudio(join(work, 'reels.m4a'), fx)]);
}
