import { back, clamp, cubic, lerp, random, range, smooth } from './project.mjs';
import { FLOOR, WHITE, INK, arrow, box, burst, cross, ellipse, gem, halo, label, light, line, person, platform, polygon, rect, ring } from './ink.mjs';

function timer(ctx, x, y, time, color, pulse) {
  halo(ctx, x, y, 73, color, time, pulse);
  ellipse(ctx, x, y, 61, 61, '#091611', color, 2.2);
  ellipse(ctx, x, y, 54, 54, null, color + '50', 1);
  rect(ctx, x - 12, y - 73, 24, 10, 4, color);
  line(ctx, [[x + 44, y - 47], [x + 52, y - 55]], color, 5);
  for (let i = 0; i < 24; i++) {
    const angle = i * Math.PI / 12;
    line(ctx, [[x + Math.cos(angle) * 47, y + Math.sin(angle) * 47],
      [x + Math.cos(angle) * 51, y + Math.sin(angle) * 51]], i % 6 === 0 ? WHITE : color + 'a0', 1.2);
  }
  label(ctx, '02:00', x, y + 2, 31);
}

export function twoMinutes(ctx, state) {
  const { t, part, p, local, count, events, near, impact, tHero, episode } = state;
  const red = episode.problem, green = episode.resolve;
  if (part === 0) {
    const settled = Math.min(19, count);
    const squashed = clamp(p * 1.18 + impact * 0.23);
    const personX = lerp(252, 276, cubic(p));
    person(ctx, personX, FLOOR, { time: t, size: 1.39, emotion: 'tense', crouch: squashed,
      right: [39, -84 + p * 32], left: [-38, -91 + p * 42], squash: squashed * 0.5 });
    const deck = Math.min(160, 21 + settled * 8.5);
    light(ctx, 270, 498, 161, 130, red, 0.15 + 0.045 * settled);
    for (let i = 0; i < settled; i++) {
      const row = Math.floor(i / 4);
      const slot = i % 4;
      const x = 177 + slot * 61 + (random(i) - 0.5) * 20 + (row % 2) * 15;
      const y = 538 - row * 37 + Math.sin(i * 2) * 7 + p * 50;
      box(ctx, x, y, { width: 61 + random(i + 18) * 20, height: 36, color: red,
        angle: (random(i * 9) - 0.5) * 0.34, type: i });
    }
    for (const event of near) {
      const age = t - event.t;
      const pos = (event.seq + 1) % 4;
      if (age < 0 && age > -0.65) {
        const drop = cubic(range(age, -0.65, 0));
        const x = 177 + pos * 61;
        const y = lerp(315, 544 - deck + p * 40, drop);
        box(ctx, x + 27 * (1 - drop), y - 18, { color: red, opacity: 0.26, angle: 0.19 });
        box(ctx, x, y, { color: red, angle: lerp(0.33, -0.12, drop), type: pos });
      }
      burst(ctx, 174 + pos * 61, 542 - deck + p * 34, age, red, event.seq, { spread: 52, count: 8, power: 0.65 });
    }
    if (count < 2) {
      for (let i = 0; i < 3; i++) box(ctx, 166 + i * 104, 351 + i % 2 * 28 + Math.sin(t * 4 + i) * 6,
        { color: red, angle: (i - 1) * 0.23, type: i + 2, opacity: 0.68 });
    }
    return;
  }
  if (part === 1) {
    const reveal = back(local * 2);
    const x = lerp(293, 342, cubic(p));
    timer(ctx, x, 439 - 13 * impact, t, green, impact);
    person(ctx, 170, FLOOR, { time: t, emotion: 'calm', size: 1.43, lean: 6, look: 1,
      right: [22 + reveal * 24, -64 - reveal * 29], left: [-20, -63] });
    for (const event of near) burst(ctx, x, 439, t - event.t, green, event.seq, { spread: 80, count: 6, power: 0.49 });
    return;
  }
  const active = near.find(event => event.t >= t - 0.2);
  const age = t - (active?.t ?? -8);
  const prep = smooth(range(age, -0.47, -0.02));
  const punch = Math.exp(-Math.max(0, age) * 10) * prep;
  const side = (active?.seq ?? 0) % 2 ? -1 : 1;
  const px = lerp(248, 282, cubic(p));
  person(ctx, px - punch * 4 * side, FLOOR, { time: t, flip: side, size: 1.44, look: 0.85, lean: -prep * 6 + punch * 14,
    emotion: 'glad', right: [28 + punch * 49, -67 - punch * 40], crouch: prep * (1 - punch) * 0.36,
    jump: Math.max(0, punch * 18), squash: -punch * 0.45 });
  ring(ctx, px, FLOOR - 6, 81 + Math.sin(t * 3) * 9, green, 0.2 + impact * 0.2, 1.7, 0.16);
  for (const event of near) {
    const ageSince = t - event.t;
    const direction = event.seq % 2 ? -1 : 1;
    const hitX = px + direction * 103;
    const hitY = 473;
    if (ageSince < 0 && ageSince > -0.75) {
      const f = range(ageSince, -0.75, 0);
      const x = hitX + direction * (1 - f) * 49;
      const y = lerp(306, hitY, f ** 1.5);
      line(ctx, [[x + direction * 12, y - 61 * f], [x, y - 24]], red + '54', 2.2);
      box(ctx, x, y, { color: f > 0.85 ? green : red, angle: direction * (f - 0.65) * 0.56, type: event.seq });
    } else if (ageSince >= 0 && ageSince < 0.72) {
      const f = ageSince / 0.72;
      box(ctx, hitX + f * 105 * direction, hitY - f * 85 + f ** 2 * 31,
        { color: green, type: event.seq, angle: direction * f * 1.7, opacity: 1 - f });
      burst(ctx, hitX, hitY, ageSince, green, event.seq, { spread: 129, count: 18 });
    }
  }
  if (tHero >= 0 && tHero < 0.9) ring(ctx, px, FLOOR, 58 + tHero * 155, green, 0.7 * (1 - tHero), 2.2, 0.2);
}

function phone(ctx, x, y, color, angle, strength = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  light(ctx, 0, 0, 84, 95, color, 0.13 + strength * 0.34);
  rect(ctx, -29, -58, 58, 116, 12, '#182033', tintGold(color, 0.88), 2.2);
  rect(ctx, -24, -53, 48, 105, 8, '#0C1020', tintGold(color, 0.64), 1.1);
  rect(ctx, -9, -50, 18, 4, 2, '#172337');
  for (let i = 0; i < 3; i++) {
    rect(ctx, -16, -34 + i * 25, 32, 18, 3, tintGold(color, 0.16 + (i + 1) * strength * 0.12), tintGold(color, 0.48));
    ellipse(ctx, -11, -25 + i * 25, 2.5, 2.5, color);
    line(ctx, [[-5, -25 + i * 25], [10, -25 + i * 25]], tintGold(color, 0.77), 1.4);
  }
  line(ctx, [[-9, 45], [9, 45]], '#B9C6DA95', 1.75);
  ctx.restore();
}

const tintGold = (color, alpha) => color + Math.round(clamp(alpha) * 255).toString(16).padStart(2, '0');

function book(ctx, x, y, color, active) {
  polygon(ctx, [[x - 43, y + 8], [x - 34, y - 11], [x - 2, y - 3], [x + 32, y - 12], [x + 44, y + 8],
    [x + 36, y + 14], [x, y + 12], [x - 35, y + 14]], '#263447', color, 1.5);
  polygon(ctx, [[x - 40, y + 5], [x - 34, y - 11], [x - 2, y - 3], [x, y + 9]], active ? '#D5F6FF' : '#9DA7AE');
  polygon(ctx, [[x + 41, y + 5], [x + 32, y - 12], [x - 2, y - 3], [x, y + 9]], active ? '#91D9E8' : '#7C8793');
  for (let i = 0; i < 3; i++) {
    line(ctx, [[x + 7, y + i * 3 - 2], [x + 30, y + i * 3 - 7]], '#374764', 0.8);
  }
}

function desk(ctx, x, color, active) {
  const y = 541;
  line(ctx, [[x - 60, y + 9], [x - 62, FLOOR]], color + '94', 6);
  line(ctx, [[x + 67, y + 9], [x + 66, FLOOR]], color + '65', 6);
  platform(ctx, x, y, 156, 13, color, active ? 0.85 : 0.17);
  book(ctx, x - 10, y - 15, color, active);
  line(ctx, [[x + 52, y - 11], [x + 52, y - 73], [x + 29, y - 86]], color + 'a9', 3);
  polygon(ctx, [[x + 19, y - 90], [x + 35, y - 86], [x + 31, y - 78], [x + 13, y - 81]], color + 'a0', color, 1.1);
  if (active) {
    polygon(ctx, [[x + 16, y - 81], [x + 30, y - 77], [x + 46, y - 10], [x - 66, y - 11]], color + '16');
    light(ctx, x + 15, y - 33, 62, 55, color, 0.25);
  }
}

export function dopamine(ctx, state) {
  const { t, part, p, count, near, impact, episode } = state;
  const pink = episode.problem, blue = episode.resolve;
  if (part === 0 || part === 2) {
    const calm = part === 2;
    const leave = calm ? cubic(range(p, 0.06, 0.67)) : 0;
    const px = lerp(285, 449, leave);
    const py = lerp(451, 588, leave);
    platform(ctx, 155, 599, 141, 22, calm ? blue : pink, 0.2);
    rect(ctx, 99, 575, 56, 19, 9, calm ? '#172C3A' : '#252033', '#8291AB85', 1.2);
    const wake = cubic(range(p, 0, 0.22));
    const headX = lerp(172, 180, wake);
    const headY = 466 - wake * 35;
    if (calm) halo(ctx, headX, headY + 13, 71 + leave * 8, blue, t, 0.4, leave);
    for (const event of near) {
      const age = t - event.t;
      if (!calm && age >= -0.23 && age < 0) {
        const wave = cubic(range(age, -0.23, 0));
        const xx = lerp(px - 27, headX + 7, wave);
        const yy = lerp(py - 6, headY, wave);
        light(ctx, xx, yy, 34, 23, pink, 0.63);
        line(ctx, [[xx + 29, yy + 6], [xx + 12, yy - 4], [xx, yy]], pink, 2.2);
      }
      if (!calm) burst(ctx, headX, headY, age, pink, event.seq, { spread: 71, count: 9, power: 0.7 });
    }
    person(ctx, 181, FLOOR, { time: t, size: 1.39, crouch: (1 - wake) * 0.86, emotion: calm ? 'calm' : 'tense',
      lean: calm ? -2 : 9, look: calm ? -0.3 : 1, right: [37 + leave * 6, -92 + leave * 36], left: [-26, -49] });
    phone(ctx, px + (calm ? 0 : Math.sin(t * 2) * 7), py, pink, lerp(-0.2 + impact * 0.13, 1.25, leave),
      calm ? 0.12 * (1 - leave) : impact);
    if (calm && leave > 0.25) {
      light(ctx, 270, 540, 172, 104, blue, 0.13 * leave);
      line(ctx, [[251, 523], [277, 523], [286, 515], [296, 532], [307, 522], [355, 522]], tintGold(blue, 0.74 * leave), 2);
    }
    return;
  }
  const focused = part === 3;
  const color = focused ? blue : '#8390A3';
  const effort = focused ? impact : impact * 0.12;
  if (focused) halo(ctx, 212, 456, 85, blue, t, 0.18);
  const drop = focused ? 0 : cubic(range(p, 0.04, 0.58));
  person(ctx, 204, FLOOR, { size: 1.34, time: t, crouch: 0.13 + drop * 0.77, lean: 12 + drop * 15,
    emotion: focused ? 'glad' : 'tense', look: 1, dim: drop > 0.6, right: [50 + effort * 17, -68 + effort * 4], left: [19, -57] });
  desk(ctx, 320, color, focused);
  rect(ctx, 96, 414, 47, 20, 4, '#131925', color, 1.3);
  rect(ctx, 144, 420, 4, 8, 1.5, color);
  const power = focused ? 0.9 + 0.08 * impact : lerp(0.88, 0.075, drop);
  rect(ctx, 100, 418, 39 * power, 12, 2, focused ? blue : drop > 0.7 ? '#E67A94' : color);
  if (focused) {
    for (const event of near) burst(ctx, 310, 519, t - event.t, blue, count + event.seq, { spread: 61, count: 6, power: 0.6 });
    for (let i = 0; i < 4; i++) {
      const y = 474 - i * 16 + Math.sin(t * 2.5 + i) * 5;
      line(ctx, [[372 - i * 5, y], [406 - i * 13, y]], tintGold(blue, 0.22 + i * 0.075), 1.55);
    }
  }
}

export function boundaries(ctx, state) {
  const { t, part, p, past, near, tHero, impact, gait, episode } = state;
  const orange = episode.problem, gold = episode.resolve;
  const protect = part >= 2;
  const focus = part === 3;
  const centerX = focus ? lerp(247, 307, cubic(p)) : 247;
  const shield = protect ? back(range(tHero, -0.08, 0.29)) : 0;
  const shieldPower = (focus ? 1 - cubic(range(p, 0, 0.42)) : 1) * shield;
  platform(ctx, 400, 603, 92, 26, gold, focus ? 0.93 : 0.25);
  if (focus) halo(ctx, 409, 509, 67, gold, t, impact);
  gem(ctx, 407, 526 - (focus ? 27 + 11 * impact : 0) + Math.sin(t * 2.7) * 5,
    focus ? 37 : 23, gold, t, focus ? 0.9 : 0.15);
  if (shieldPower > 0.01) {
    light(ctx, centerX, 518, 117, 118, gold, 0.18 * shieldPower);
    ellipse(ctx, centerX, 514, 106 * shieldPower, 105 * shieldPower, '#F59E0B12', tintGold(gold, 0.8 * shieldPower), 3.4);
    halo(ctx, centerX, 514, 115 * shieldPower, gold, t, impact, shieldPower);
  }
  for (const event of near) {
    const age = t - event.t;
    if (focus || age < -0.75 || age > 0.66) continue;
    const y = 448 + random(event.seq) * 133;
    const side = event.seq % 5 < 3 ? -1 : 1;
    const hitX = centerX + side * (shieldPower > 0.23 ? 99 : 42);
    const beginX = side < 0 ? -35 : 559;
    const f = cubic(range(age, -0.75, 0));
    const flight = Math.max(0, age);
    const x = lerp(beginX, hitX, f) + side * flight * (protect ? 237 - 66 * flight : 12);
    const yy = y + (1 - f) * (y - 516) * 0.65 - (protect ? flight * 79 - 139 * flight ** 2 : 0);
    const alpha = 1 - clamp(flight * 1.85);
    if (event.seq % 4 === 2) box(ctx, x, yy, { width: 37, height: 27, color: orange,
      angle: (event.seq % 2 ? -1 : 1) * (0.15 + flight * 7), opacity: alpha, type: event.seq });
    else arrow(ctx, x, yy, (side > 0 ? Math.PI : 0) + (flight > 0.01 && protect ? Math.PI - side * flight * 2.2 : 0.13),
      orange, 1.08, alpha);
    burst(ctx, hitX, y, age, protect ? gold : orange, event.seq, { spread: protect ? 84 : 43, count: 9 });
  }
  if (tHero >= 0 && tHero < 0.95) {
    ring(ctx, centerX, 514, 90 + tHero * 103, gold, (1 - tHero) * 0.86, 2.9);
    burst(ctx, centerX, 511, tHero, gold, 90, { spread: 145, count: 24 });
  }
  person(ctx, centerX, FLOOR, { time: t, gait, size: 1.37, emotion: protect ? 'glad' : 'tense', look: protect ? 1 : -0.4,
    crouch: protect ? 0.08 : 0.27 + impact * 0.38, lean: focus ? 7 : !protect ? -5 - impact * 8 : 0,
    right: focus ? [51 + impact * 7, -98] : [35 + shieldPower * 16, -70 - shieldPower * 17],
    left: [-34 - shieldPower * 13, -66 - shieldPower * 22], pace: focus ? (1 - smooth(p * 2.5)) * 0.84 : 0 });
  if (focus) {
    for (let i = 0; i < 12; i++) {
      const fraction = (t * 0.93 + i / 12) % 1;
      const x = lerp(377, 407, fraction);
      const y = lerp(510, 500, fraction) + Math.sin(i * 3 + t * 2) * 24 * (1 - fraction);
      ellipse(ctx, x, y, 1.8, 1.8, tintGold(gold, Math.sin(Math.PI * fraction) * 0.68));
    }
    burst(ctx, 407, 501, t - (past?.t ?? -4), gold, past?.seq ?? 0, { spread: 74, count: 8, power: 0.7 });
  }
}
