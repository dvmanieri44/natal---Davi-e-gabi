import { clamp, lerp, random, smooth } from './project.mjs';

export const W = 540;
export const H = 960;
export const FLOOR = 630;
export const WHITE = '#F5F8FF';
export const INK = '#1E293B';
export const tint = (hex, opacity) => hex + Math.round(clamp(opacity) * 255).toString(16).padStart(2, '0');
export const font = (size, weight = 700) => `${weight} ${size}px Arial`;

export function line(ctx, points, stroke, width = 1) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function polygon(ctx, points, fill, stroke, width = 1) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

export function rect(ctx, x, y, width, height, radius, fill, stroke, lineWidth = 1) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export function ellipse(ctx, x, y, rx, ry, fill, stroke, width = 1, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.05, rx), Math.max(0.05, ry), rotation, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

export function light(ctx, x, y, rx, ry, color, power = 0.22) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  gradient.addColorStop(0, tint(color, power));
  gradient.addColorStop(0.36, tint(color, power * 0.53));
  gradient.addColorStop(1, tint(color, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}

export function label(ctx, value, x, y, size, color = WHITE, weight = 700) {
  ctx.font = font(size, weight);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

export function ring(ctx, x, y, radius, color, opacity, width = 2, ratio = 1) {
  ellipse(ctx, x, y, radius, radius * ratio, null, tint(color, opacity), width);
}

export function cross(ctx, x, y, size, color) {
  line(ctx, [[x - size, y], [x + size, y]], color, 1.15);
  line(ctx, [[x, y - size], [x, y + size]], color, 1.15);
}

export function floor(ctx, color, power) {
  light(ctx, 266, FLOOR - 7, 257, 84, color, 0.115 + power * 0.09);
  const horizon = 542;
  for (let i = -6; i <= 6; i++) {
    line(ctx, [[270 + i * 12, horizon], [270 + i * 107, 711]], tint(color, 0.07), 1);
  }
  for (const y of [548, 561, 578, 600, 628, 662, 706]) {
    const inset = Math.max(0, (628 - y) * 1.6);
    line(ctx, [[inset, y], [W - inset, y]], tint(color, y === 628 ? 0.17 : 0.075), 1);
  }
  ring(ctx, 270, FLOOR, 172, color, 0.16 + power * 0.1, 1.15, 0.17);
  ring(ctx, 270, FLOOR, 150, color, 0.085, 1, 0.17);
}

export function atmosphere(ctx, { episode, t, mood, impact }) {
  ctx.fillStyle = episode.bg;
  ctx.fillRect(0, 0, W, H);
  light(ctx, 274, 491, 355, 374, episode.problem, 0.20 * (1 - mood));
  light(ctx, 280, 481, 346, 367, episode.resolve, 0.165 * mood);
  light(ctx, 268, 395, 235, 215, '#A5AFCF', 0.065);
  const marks = [[60, 338], [479, 344], [77, 563], [462, 552]];
  for (const [x, y] of marks) cross(ctx, x, y, 4, '#B3BAD62b');
  for (let i = 0; i < 56; i++) {
    const x = 27 + random(i * 3) * 486;
    const y = 279 + random(i * 3 + 1) * 400 + Math.sin(t * 0.55 + i) * 6;
    const color = mood > 0.5 ? episode.resolve : episode.problem;
    ellipse(ctx, x, y, i % 7 ? 0.6 : 1.35, i % 7 ? 0.6 : 1.35,
      tint(color, 0.105 + (Math.sin(i + t * 1.4) + 1) * (0.06 + impact * 0.045)));
  }
}

function bend(a, b, length, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const distance = Math.max(0.01, Math.hypot(dx, dy));
  const offset = Math.sqrt(Math.max(3, length ** 2 - distance ** 2 / 4));
  return [(a[0] + b[0]) * 0.5 - dy / distance * offset * side,
    (a[1] + b[1]) * 0.5 + dx / distance * offset * side];
}

function limb(ctx, a, b, side, length, width, color, foot = 0) {
  const points = [a, bend(a, b, length, side), b];
  if (foot) points.push([b[0] + foot, b[1]]);
  line(ctx, points, INK, width + 7.5);
  line(ctx, points, color, width);
}

export function person(ctx, x, y, options = {}) {
  const {
    size = 1, flip = 1, time = 0, gait = time * 8.5, crouch = 0, jump = 0, lean = 0, pace = 0,
    left = null, right = null, emotion = 'calm', squash = 0, look = 0,
    asleep = false, ghost = false, shadow = true, dim = 0,
  } = options;
  const tt = gait;
  const hip = [lean * 0.3, -48 + crouch * 24 + Math.sin(tt * 2) * pace * 2];
  const shoulder = [lean, hip[1] - 42];
  const breathing = Math.sin(time * 3.6) * 1.15;
  const head = [shoulder[0] + look * 2, shoulder[1] - 34 + breathing];
  const step = Math.sin(tt) * 24 * pace;
  if (shadow) {
    const spread = 47 + jump * 0.27;
    light(ctx, x, y + 2, spread * size, 12 * size, '#000000', 0.78 / (1 + jump / 58));
    ellipse(ctx, x, y + 3, 31 * size + jump * 0.11, 4.5 * size, '#00000059');
  }
  ctx.save();
  ctx.translate(x, y - jump * size);
  ctx.scale(size * flip * (1 + squash * 0.24), size * (1 - squash * 0.21));
  const far = dim ? '#8993A8' : '#B3C4D8';
  const near = dim ? '#B4BDD0' : WHITE;
  const backArm = left ?? [-24 + step * 0.58 + lean / 2, hip[1] - 4 - Math.sin(tt) * 7 * pace];
  const frontArm = right ?? [25 - step * 0.58 + lean / 2, hip[1] - 9 + Math.sin(tt) * 6 * pace];
  const farFoot = [-16 + step, -Math.max(0, Math.cos(tt)) * 14 * pace];
  const nearFoot = [16 - step, -Math.max(0, -Math.cos(tt)) * 14 * pace];
  limb(ctx, [shoulder[0] - 6, shoulder[1] + 4], backArm, -1, 23, 10, far);
  limb(ctx, hip, farFoot, 1, 27, 11, far, 8);
  limb(ctx, hip, nearFoot, -1, 27, 12, near, 10);
  line(ctx, [hip, [shoulder[0] - 2, shoulder[1] + 23], shoulder], INK, 36);
  line(ctx, [hip, [shoulder[0] - 1, shoulder[1] + 23], shoulder], near, 27);
  line(ctx, [[hip[0] - 5, hip[1] + 1], [shoulder[0] - 9, shoulder[1] + 14]], far, 3.3);
  limb(ctx, [shoulder[0] + 5, shoulder[1] + 4], frontArm, 1, 24, 12, near);
  ellipse(ctx, head[0], head[1], 26.7, 27.5, near, INK, 4.9, lean * 0.009);
  if (!ghost) {
    ctx.save();
    ctx.translate(head[0] + look * 5.2, head[1]);
    ctx.rotate(lean * 0.008);
    const blinking = asleep || ((time + 0.2) % 4.4 > 4.23);
    const tense = emotion === 'tense';
    const glad = emotion === 'glad';
    for (const side of [-1, 1]) {
      const eye = side * 9;
      if (blinking) line(ctx, [[eye - 3, 1], [eye + 3, 1]], INK, 2.3);
      else ellipse(ctx, eye, tense ? -1.8 : -0.4, tense ? 2.8 : 2.3, tense ? 4.6 : 3.35, INK);
      if (!asleep) line(ctx, [[eye - 3.5, -8 + side * (tense ? 2 : 0)], [eye + 3.5, -9 - side * (tense ? 2 : 0)]], INK, 1.8);
    }
    if (tense) ellipse(ctx, 1, 10, 3.65, 2.7, INK);
    else if (glad) line(ctx, [[-5, 8], [-2, 10.5], [2, 10.5], [6, 7]], INK, 1.8);
    else line(ctx, [[-2.5, 9], [3, 8.7]], INK, 1.65);
    ctx.restore();
  }
  ctx.restore();
}

export function box(ctx, x, y, { width = 57, height = 40, color, angle = 0, type = 0, opacity = 1 }) {
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.translate(x, y);
  ctx.rotate(angle);
  const l = -width / 2, r = width / 2, top = -height / 2, b = height / 2;
  polygon(ctx, [[l, top], [l + 6, top - 6], [r + 6, top - 6], [r, top]], tint(color, 0.43), tint(color, 0.75), 1.2);
  polygon(ctx, [[r, top], [r + 6, top - 6], [r + 6, b - 6], [r, b]], tint(color, 0.28), tint(color, 0.73), 1.2);
  rect(ctx, l, top, width, height, 4, '#111521', tint(color, 0.94), 1.55);
  rect(ctx, l + 3, top + 3, width - 6, height - 6, 2.5, tint(color, 0.235));
  const glyph = tint(color, 0.93);
  if (type % 4 === 0) {
    rect(ctx, -12, -7, 24, 14, 2.6, null, glyph, 1.35);
    line(ctx, [[-10, -5.5], [0, 0.5], [10, -5.5]], glyph, 1.3);
  } else if (type % 4 === 1) {
    for (const [i, end] of [[-6, 11], [0, 6], [6, 9]]) {
      ellipse(ctx, -11, i, 1.2, 1.2, glyph);
      line(ctx, [[-6, i], [end, i]], glyph, 1.4);
    }
  } else if (type % 4 === 2) {
    polygon(ctx, [[-5, -8], [8, 0], [-5, 8]], glyph);
  } else {
    rect(ctx, -10, -8, 20, 16, 2, null, glyph, 1.4);
    line(ctx, [[-10, -3.5], [10, -3.5]], glyph, 1.4);
    ellipse(ctx, -0.1, 1.9, 1.8, 1.8, glyph);
  }
  ctx.restore();
}

export function burst(ctx, x, y, age, color, seed, { spread = 146, count = 15, power = 1 } = {}) {
  if (age < 0 || age > 0.9) return;
  const life = age / 0.9;
  ring(ctx, x, y, 9 + spread * life * 0.59, color, (1 - life) ** 2 * 0.69 * power, 1 + 2 * (1 - life));
  for (let i = 0; i < count; i++) {
    const angle = Math.PI * 2 * random(seed + i * 6.11);
    const speed = spread * (0.35 + random(seed + i * 3.86) * 0.73);
    const travel = speed * (1 - (1 - life) ** 1.65);
    const u = Math.cos(angle), v = Math.sin(angle);
    const endX = x + u * travel, endY = y + v * travel + 40 * life ** 2;
    const pigment = tint(i % 5 === 0 ? WHITE : color, (1 - life) ** 1.45 * 0.95 * power);
    if (i % 4) line(ctx, [[endX - u * 8 * (1 - life), endY - v * 8 * (1 - life)], [endX, endY]], pigment, i % 3 ? 1.6 : 2.7);
    else cross(ctx, endX, endY, 2.2, pigment);
  }
}

export function halo(ctx, x, y, radius, color, time, energy = 0, opacity = 1) {
  light(ctx, x, y, radius * 1.4, radius * 1.4, color, opacity * (0.16 + energy * 0.08));
  for (let i = 0; i < 3; i++) {
    const r = radius + i * 9 + Math.sin(time * 2 + i) * (1.2 + 1.5 * energy);
    ctx.beginPath();
    ctx.arc(x, y, r, time * (i % 2 ? -0.11 : 0.14) + i * 2.8, time * (i % 2 ? -0.11 : 0.14) + i * 2.8 + 4.3 - i);
    ctx.strokeStyle = tint(color, (0.47 - i * 0.12) * opacity);
    ctx.lineWidth = i ? 1 : 2.2;
    ctx.stroke();
  }
}

export function arrow(ctx, x, y, rotation, color, size = 1, opacity = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(size, size);
  line(ctx, [[-61, 0], [-31, 0]], tint(color, opacity * 0.22), 2);
  line(ctx, [[-49, -5], [-35, -5]], tint(color, opacity * 0.28), 1);
  polygon(ctx, [[-28, -4], [-6, -4], [-6, -11], [11, 0], [-6, 11], [-6, 4], [-28, 4]],
    tint(color, 0.47 * opacity), tint(color, 0.95 * opacity), 1.2);
  ctx.restore();
}

export function platform(ctx, x, y, width, height, color, energy = 0.2) {
  light(ctx, x, y + 11, width * 0.85, 36, color, 0.18 * energy);
  polygon(ctx, [[x - width / 2, y], [x + width / 2, y], [x + width / 2, y + height], [x - width / 2, y + height]],
    tint(color, 0.115 + energy * 0.08), tint(color, 0.49), 1);
  polygon(ctx, [[x - width / 2, y], [x - width / 2 + 12, y - 12], [x + width / 2 + 12, y - 12], [x + width / 2, y]],
    tint(color, 0.29), tint(color, 0.65), 1);
  polygon(ctx, [[x + width / 2, y], [x + width / 2 + 12, y - 12], [x + width / 2 + 12, y + height - 12], [x + width / 2, y + height]],
    tint(color, 0.18), tint(color, 0.5), 1);
  line(ctx, [[x - width / 2 + 5, y + 3], [x + width / 2 - 4, y + 3]], tint(color, 0.43 * energy), 1);
}

export function gem(ctx, x, y, size, color, time, charge = 0.5) {
  const s = size * (0.92 + Math.sin(time * 2) * 0.08);
  const dx = Math.cos(time * 1.3) * s * 0.22;
  light(ctx, x, y, size * 2.4, size * 2.1, color, 0.15 + charge * 0.24);
  const top = [x, y - s], bottom = [x, y + s], west = [x - s * 0.72, y + s * 0.05], east = [x + s * 0.72, y + s * 0.05];
  polygon(ctx, [top, west, bottom, east], tint(color, 0.19), tint(color, 0.87), 1.6);
  polygon(ctx, [top, [x + dx, y + s * 0.09], bottom, east], tint(color, 0.52 + charge * 0.16), tint(color, 0.65), 1.1);
  polygon(ctx, [west, top, [x + dx, y + s * 0.09]], tint(WHITE, 0.17 + charge * 0.22));
  line(ctx, [west, [x + dx, y + s * 0.09], east], tint(WHITE, 0.67), 1.4);
}

export function transition(age, span = 0.38) {
  return smooth(1 - Math.abs(age) / span);
}
