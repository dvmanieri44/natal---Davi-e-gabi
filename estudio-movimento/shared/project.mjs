export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 60;

export const episodes = [
  { title: 'A Regra dos 2 Minutos', bg: '#0B0E14', problem: '#EF4444', resolve: '#10B981',
    lines: ['Leva menos de\n2 minutos?', 'Não adie.\nFaça agora.', 'Pequenas pendências\npesam na mente.', 'Resolva e siga leve.'],
    marks: [0, 8.15, 15.4, 21.1, 30], hero: 24.2 },
  { title: 'Dopamina Barata vs. Foco Profundo', bg: '#090B10', problem: '#EC4899', resolve: '#06B6D4',
    lines: ['Você não está\nsem energia.', 'Está superestimulado.', 'Proteja a 1ª hora\ndo seu dia.', 'Longe das telas.'],
    marks: [0, 7.5, 14.3, 21, 30], hero: 23.65 },
  { title: 'Como Dizer “Não” Sem Culpa', bg: '#0D0F14', problem: '#F97316', resolve: '#F59E0B',
    lines: ["Cada 'sim'\ndesnecessário...", "...é um 'não'\npara você.", 'Elimine o que\nnão importa.', 'Proteja a sua agenda.'],
    marks: [0, 7.2, 13.65, 21.5, 30], hero: 15.9 },
  { title: 'A Virtude da Ordem', bg: '#070A14', problem: '#94A3B8', resolve: '#F59E0B',
    lines: ['Guarda a ordem...', '...e a ordem\nte guardará.', 'Organize seu ambiente\ne horários.', 'Disciplina traz paz.'],
    marks: [0, 7.5, 14.2, 22.15, 30], hero: 22.15 },
  { title: 'Pare de Negociar com o Despertador', bg: '#0B0D12', problem: '#EF4444', resolve: '#FACC15',
    lines: ['Não negocie com\no despertador.', 'A soneca treina\nvocê para adiar.', 'Deixe o celular longe.', 'Vença a 1ª batalha\ndo dia.'],
    marks: [0, 7.55, 14.05, 21.3, 30], hero: 22.1 },
  { title: 'Menos Input, Mais Output', bg: '#0C0E13', problem: '#8B5CF6', resolve: '#10B981',
    lines: ['Consumir conteúdo\nnão é agir.', 'Excesso de informação\ntrava você.', 'Pare de acumular teoria.', 'Execute o que já sabe.'],
    marks: [0, 8, 14.55, 21.05, 30], hero: 15.75 },
  { title: 'O Efeito da Consistência Silenciosa', bg: '#080B12', problem: '#38BDF8', resolve: '#F59E0B',
    lines: ['Parece que nada\nestá mudando.', 'Mas o processo\nestá agindo.', 'Grau por grau,\ndia após dia.', 'Não pare antes\nda virada.'],
    marks: [0, 7.5, 14.5, 22.5, 30], hero: 22.5 },
];

export const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
export const lerp = (a, b, amount) => a + (b - a) * amount;
export const smooth = value => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
export const cubic = value => {
  const t = clamp(value);
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
};
export const back = value => {
  const t = clamp(value) - 1;
  return 1 + 2.7 * t ** 3 + 1.7 * t ** 2;
};
export const range = (value, from, to) => clamp((value - from) / (to - from));
export const random = seed => {
  const value = Math.sin(seed * 127.1 + 37.91) * 43758.5453;
  return value - Math.floor(value);
};

export function lowerBound(items, time) {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (items[mid].t < time) low = mid + 1;
    else high = mid;
  }
  return low;
}

function groupCaptions(words) {
  const groups = [];
  let current = [];
  for (const word of words) {
    const previous = current.at(-1);
    const letters = current.reduce((length, item) => length + item.text.length + 1, word.text.length);
    if (previous && (letters > 38 || current.length >= 5 || word.start - previous.end > 0.38 ||
        word.end - current[0].start > 2.6 || (current.length >= 2 && /[.!?]$/.test(previous.text)))) {
      groups.push(current);
      current = [];
    }
    current.push(word);
  }
  if (current.length) groups.push(current);
  return groups.map((group, i) => ({
    start: group[0].start,
    end: Math.min(group.at(-1).end + 0.19, groups[i + 1]?.[0].start ?? Infinity),
    words: group,
  }));
}

export function nearestAccent(beats, target, radius, strong = false) {
  let best = target;
  let bestScore = -Infinity;
  for (let i = lowerBound(beats, target - radius); i < beats.length && beats[i].t <= target + radius; i++) {
    const beat = beats[i];
    const score = beat.strength * (strong ? 1.15 : 0.4) - Math.abs(beat.t - target) / radius;
    if (score > bestScore) {
      best = beat.t;
      bestScore = score;
    }
  }
  return best;
}

export function makeProject(analysis, recording) {
  return episodes.map((episode, index) => {
    const voice = recording?.segments[index] ?? null;
    const duration = voice ? Math.ceil((voice.duration + 0.8) * FPS) / FPS : 30;
    const stretch = (voice?.duration ?? 29.2) / 29.2;
    const beats = [];
    for (const beat of analysis.beats) {
      let t = beat.t - analysis.offset;
      if (t < 0) t += analysis.duration;
      for (; t < duration; t += analysis.duration) beats.push({ t, strength: beat.strength });
    }
    beats.sort((a, b) => a.t - b.t);
    const marks = episode.marks.map((mark, i, all) => {
      if (i === 0) return 0;
      if (i === all.length - 1) return duration;
      const target = voice?.timing?.transitions?.[i - 1] ?? mark * stretch;
      const prev = voice?.timing?.transitions?.[i - 2] ?? (i === 1 ? 0 : all[i - 1] * stretch);
      const next = voice?.timing?.transitions?.[i] ?? (i === 3 ? duration : all[i + 1] * stretch);
      const radius = Math.min(0.4, stretch * 0.85, (target - prev) * 0.35, (next - target) * 0.35);
      return nearestAccent(beats, target, radius, index === 6 && i === 3);
    });
    const prominent = index === 6 || index === 3 ? marks[3] :
      nearestAccent(beats, voice?.timing?.hero ?? episode.hero * stretch, Math.min(0.62, stretch * 0.8), true);
    const gestures = [];
    let last = -1;
    for (const beat of beats) {
      if (beat.t < 0.13 || beat.t > duration - 0.79 || beat.t - last < 0.32 ||
          Math.abs(beat.t - prominent) < 0.22) continue;
      gestures.push(beat);
      last = beat.t;
    }
    if (prominent < duration - 0.45) gestures.push({ t: prominent, strength: 1, hero: true });
    gestures.sort((a, b) => a.t - b.t);
    const stairStart = prominent + Math.min(2.43, (marks[3] - prominent) * 0.68);
    const stairSpan = marks[3] + (duration - marks[3]) * 0.53 - stairStart;
    const stairs = index === 5 ? Array.from({ length: 7 }, (_, rung) =>
      nearestAccent(gestures, stairStart + stairSpan * rung / 6, Math.min(0.29, stairSpan / 14))) : [];
    const captions = groupCaptions(voice?.words ?? []);
    return { episode, index, duration, marks, beats, gestures, prominent, stairs, voice, captions, offset: analysis.offset };
  });
}
