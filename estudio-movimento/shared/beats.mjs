import { clamp } from './project.mjs';

export function analyzeSamples(mono, rate) {
  const hop = Math.round(rate * 0.01);
  const frameCount = Math.floor(mono.length / hop);
  const novelty = new Float32Array(frameCount);
  const loudness = new Float32Array(frameCount);
  const lowAlpha = 1 - Math.exp(-2 * Math.PI * 175 / rate);
  const midAlpha = 1 - Math.exp(-2 * Math.PI * 1950 / rate);
  let low = 0, mid = 0;
  let before = [0, 0, 0];
  for (let frame = 0; frame < frameCount; frame++) {
    let bass = 0, band = 0, high = 0, peak = 0;
    const to = (frame + 1) * hop;
    for (let i = frame * hop; i < to; i++) {
      const sample = mono[i];
      low += lowAlpha * (sample - low);
      mid += midAlpha * (sample - mid);
      bass += low ** 2;
      band += (mid - low) ** 2;
      high += (sample - mid) ** 2;
      peak = Math.max(peak, Math.abs(sample));
    }
    const energies = [bass * 7, band * 10, high * 23].map(energy => Math.log1p(Math.sqrt(energy / hop) * 12));
    novelty[frame] = energies.reduce((total, energy, i) =>
      total + Math.max(energy - before[i], 0) * [1.35, 0.85, 1.1][i], 0);
    before = energies.map((energy, i) => before[i] * 0.36 + energy * 0.64);
    loudness[frame] = peak;
  }

  const flux = novelty.map((value, i) => (value * 2 + (novelty[i - 1] ?? 0) + (novelty[i + 1] ?? 0)) / 4);
  const candidates = [];
  for (let i = 5; i < flux.length - 4; i++) {
    if (flux[i] < 0.039 || flux[i] < flux[i - 1] || flux[i] <= flux[i + 1]) continue;
    let local = 0;
    const from = Math.max(0, i - 31);
    const to = Math.min(flux.length - 1, i + 31);
    for (let j = from; j <= to; j++) local += flux[j];
    const score = flux[i] / (0.031 + local / (to - from + 1));
    if (score < 1.85) continue;
    const event = { t: (i + 0.15) * hop / rate, score: score * Math.sqrt(flux[i]) };
    const previous = candidates.at(-1);
    if (previous && event.t - previous.t < 0.205) {
      if (event.score > previous.score) candidates[candidates.length - 1] = event;
    } else candidates.push(event);
  }

  if (candidates.length < 20) throw new Error('O áudio tem poucos transientes detectáveis para guiar o lote.');
  const scores = candidates.map(event => event.score).sort((a, b) => a - b);
  const reference = scores[Math.floor(scores.length * 0.88)];
  const beats = candidates.filter(event => event.score > reference * 0.19)
    .map(event => ({ t: +event.t.toFixed(4), strength: +clamp(event.score / reference, 0.13, 1).toFixed(3) }));

  const duration = mono.length / rate;
  let offset = 0, bestScore = -Infinity;
  for (const start of beats) {
    if (start.t > Math.min(duration - 30.1, 95)) break;
    const end = start.t + 30;
    const weight = beats.reduce((sum, beat) => sum + (beat.t >= start.t && beat.t < end ? beat.strength : 0), 0);
    const score = weight - start.t * 0.045;
    if (score > bestScore) {
      bestScore = score;
      offset = Math.max(0, start.t - 0.24);
    }
  }
  const peaks = Array.from({ length: 120 }, (_, bar) => {
    const from = Math.floor((offset + bar / 4) * rate / hop);
    const to = Math.min(loudness.length, from + Math.round(rate / hop / 4));
    let max = 0;
    for (let i = from; i < to; i++) max = Math.max(max, loudness[i]);
    return +max.toFixed(3);
  });
  return { duration, offset: +offset.toFixed(4), beats, peaks };
}

export async function analyzeAudio(arrayBuffer) {
  const audio = new OfflineAudioContext(1, 1, 22050);
  const decoded = await audio.decodeAudioData(arrayBuffer);
  if (decoded.duration < 30) throw new Error('A faixa guia precisa ter pelo menos 30 segundos.');
  const mono = decoded.getChannelData(0).slice();
  if (decoded.numberOfChannels > 1) {
    const right = decoded.getChannelData(1);
    for (let i = 0; i < mono.length; i++) mono[i] = (mono[i] + right[i]) * 0.5;
  }
  return analyzeSamples(mono, decoded.sampleRate);
}
