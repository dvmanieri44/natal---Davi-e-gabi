import { clamp, lowerBound, range, smooth } from './project.mjs';
import { H, W, WHITE, atmosphere, floor, font, light, rect, tint } from './ink.mjs';
import { boundaries, dopamine, twoMinutes } from './scenes-a.mjs';
import { consistency, inputOutput, order, wakeUp } from './scenes-b.mjs';

const scenes = [twoMinutes, dopamine, boundaries, order, wakeUp, inputOutput, consistency];
const moods = [[0, 1, 0.78, 1], [0, 0.1, 0.8, 1], [0, 0.08, 0.66, 1],
  [0, 0.14, 0.71, 1], [0, 0.06, 0.65, 1], [0, 0.1, 0.71, 1], [0, 0.1, 0.2, 1]];

function title(ctx, state) {
  const { part, local, episode, t, project } = state;
  const text = episode.lines[part].split('\n');
  const opacity = part === 0 ? 1 : 0.87 + smooth(local * 7) * 0.13;
  const y = 205 + (1 - smooth(local * 5)) * (part === 0 ? 0 : 4);
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font(36, 900);
  const maxWidth = Math.max(...text.map(line => ctx.measureText(line).width));
  if (maxWidth > 431) ctx.font = font(36 * 431 / maxWidth, 900);
  text.forEach((line, i) => {
    const yy = y + (i - (text.length - 1) * 0.5) * 38;
    ctx.fillStyle = '#05060B';
    ctx.fillText(line, W / 2, yy + 2.3);
    ctx.fillStyle = WHITE;
    ctx.fillText(line, W / 2, yy);
  });
  ctx.restore();
  if (part > 0 && local < 0.23) {
    light(ctx, W / 2, 258, 151, 16, part > 1 ? episode.resolve : episode.problem, 0.18 * (1 - local / 0.23));
  }
  captions(ctx, project.captions, t, episode.resolve);
}

function captions(ctx, items, time, color) {
  const caption = items.find(item => time >= item.start && time < item.end);
  if (!caption) return;
  const size = 24.5;
  ctx.font = font(size, 900);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const space = ctx.measureText(' ').width;
  const rows = [{ words: [], width: 0 }];
  for (const word of caption.words) {
    const width = Math.min(417, ctx.measureText(word.text).width);
    let row = rows.at(-1);
    if (row.width && row.width + space + width > 413 && rows.length < 2) {
      row = { words: [], width: 0 };
      rows.push(row);
    }
    row.width += (row.width ? space : 0) + width;
    row.words.push({ ...word, width });
  }
  const allWidth = Math.max(...rows.map(row => row.width));
  const fit = Math.min(1, 421 / allWidth);
  const top = rows.length > 1 ? 697 : 712;
  rect(ctx, W / 2 - allWidth * fit / 2 - 14, top, allWidth * fit + 28, rows.length > 1 ? 59 : 33,
    8, '#090D17E8', '#F8FAFC24', 1);
  ctx.save();
  ctx.translate(W / 2, 0);
  ctx.scale(fit, 1);
  rows.forEach((row, index) => {
    let x = -row.width / 2;
    for (const word of row.words) {
      const active = time >= word.start && time <= word.end;
      ctx.fillStyle = active ? color : WHITE;
      ctx.fillText(word.text, x, top + 17 + index * 25, word.width + 0.1);
      x += word.width + space;
    }
  });
  ctx.restore();
}

export function createRenderer(ctx, project, makeCanvas) {
  const { index, episode, duration, marks, prominent } = project;
  const events = project.gestures.map((event, seq) => ({ ...event, seq }));
  const scale = ctx.canvas.width / W;
  let loopFrame;
  function draw(target, t) {
    const search = lowerBound(events, t + 0.00001);
    const previous = events[search - 1];
    const next = events[search];
    const part = Math.min(3, marks.slice(1, 4).filter(mark => t >= mark).length);
    const local = t - marks[part];
    const p = range(t, marks[part], marks[part + 1]);
    const near = events.slice(lowerBound(events, t - 0.94), lowerBound(events, t + 0.82));
    const beat = previous ? previous.strength * Math.exp(-(t - previous.t) * 10.5) : 0;
    const pre = next ? 0.12 * Math.max(0, 1 - (next.t - t) * 9) * next.strength : 0;
    const tHero = t - prominent;
    const hero = tHero >= 0 ? Math.exp(-tHero * 9) : 0;
    const impact = clamp(beat + pre + hero * 0.38);
    const gait = previous ? Math.PI * (previous.seq + 0.5 + range(t, previous.t, next?.t ?? previous.t + 0.5)) : 0;
    const mood = part > 0 ? moods[index][part - 1] +
      (moods[index][part] - moods[index][part - 1]) * smooth(local * 2.2) : moods[index][0];
    const state = { t, episode, project, part, local, p, past: previous, near, impact, tHero, gait, prominent, events,
      count: search - lowerBound(events, marks[part]), mood };
    target.save();
    target.setTransform(scale, 0, 0, scale, 0, 0);
    target.lineCap = 'round';
    target.lineJoin = 'round';
    atmosphere(target, state);
    target.save();
    const shake = 1.15 * impact + hero * 3.15;
    const zoom = 1.005 + 0.016 * Math.sin(Math.PI * p) + impact * 0.009 + hero * 0.01;
    target.translate(W / 2 + Math.sin(t * 112) * shake, 497 + Math.cos(t * 103) * shake * 0.46);
    target.scale(zoom, zoom);
    target.translate(-W / 2, -497);
    floor(target, mood > 0.5 ? episode.resolve : episode.problem, impact);
    scenes[index](target, state);
    target.restore();
    if (hero > 0.03) {
      const pigment = index === 0 || index > 1 ? episode.resolve : episode.problem;
      light(target, W / 2, 490, 329, 234, pigment, hero * 0.13);
      target.fillStyle = tint(pigment, hero * 0.045);
      target.fillRect(0, 0, W, H);
    }
    title(target, state);
    target.restore();
  }
  return time => {
    const t = clamp(time, 0, duration);
    draw(ctx, t);
    if (t > duration - 0.41 && makeCanvas) {
      if (!loopFrame) {
        loopFrame = makeCanvas(ctx.canvas.width, ctx.canvas.height);
        draw(loopFrame.getContext('2d'), 0);
      }
      ctx.save();
      ctx.globalAlpha = smooth(range(t, duration - 0.41, duration - 1 / 60));
      ctx.drawImage(loopFrame, 0, 0);
      ctx.restore();
    }
  };
}
