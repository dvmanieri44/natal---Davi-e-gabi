import { back, clamp, cubic, lerp, nearestAccent, random, range, smooth } from './project.mjs';
import { FLOOR, WHITE, arrow, box, burst, cross, ellipse, gem, halo, label, light, line, person, platform, polygon, rect, ring, tint } from './ink.mjs';

const columns = ['ORAÇÃO', 'TRABALHO', 'DESCANSO'];

export function order(ctx, state) {
  const { t, part, p, local, near, impact, gait, project, episode } = state;
  const gray = episode.problem, gold = episode.resolve, red = '#F06D5D';
  const align = part < 2 ? 0 : part === 2 ? cubic(range(p, 0.06, 0.91)) : 1;
  const parade = part === 3;
  const x = parade ? lerp(138, 391, cubic(range(p, 0, 0.89))) : lerp(252, 178, align);
  light(ctx, 271, 404, 178, 151, gold, align * 0.26);
  if (align > 0.03) {
    polygon(ctx, [[263, 339], [278, 339], [442, 603], [96, 603]], tint(gold, align * 0.1));
    line(ctx, [[270, 316], [270, 362]], tint(gold, align * 0.93), 2.5);
    line(ctx, [[256, 330], [284, 330]], tint(gold, align * 0.93), 2.5);
    ring(ctx, 270, 337, 31, gold, align * 0.4, 1.3);
  }
  for (let i = 0; i < 9; i++) {
    const column = i % 3;
    const level = Math.floor(i / 3);
    const baseX = 137 + 134 * column;
    const span = project.marks[3] - project.marks[2];
    const landing = nearestAccent(project.beats, project.marks[2] + span * (0.2 + i * 0.087), Math.min(0.26, span * 0.04));
    const lock = part === 2 ? cubic(range(t, landing - Math.min(0.94, span * 0.28), landing)) : align;
    const scatteredX = 68 + random(i * 27 + 3) * 398 + Math.sin(t * 3.2 + i) * (8 + impact * 13);
    const scatteredY = 419 + random(i * 17) * 184 + Math.cos(t * 2.7 + i) * 11;
    const y = lerp(scatteredY, 544 - level * 34, lock);
    const width = lerp(51 + i % 3 * 7, 73, lock);
    box(ctx, lerp(scatteredX, baseX, lock), y, { width, height: 32, color: lock > 0.65 ? gold : i % 3 ? gray : red,
      angle: (1 - lock) * Math.sin(t * 1.7 + i * 3) * 0.57, type: i });
  }
  for (let i = 0; i < 3; i++) {
    const baseX = 137 + i * 134;
    if (align > 0.02) {
      ctx.save();
      ctx.globalAlpha = align;
      platform(ctx, baseX - 1, 567, 88, 18, gold, 0.75);
      label(ctx, columns[i], baseX, 600, 11.5, '#FFE5A6');
      ctx.restore();
    }
  }
  const lines = 7;
  for (let i = 0; i < lines; i++) {
    const points = [];
    const opacity = (0.21 + 0.035 * i) * (1 - align * 0.3);
    for (let j = 0; j <= 8; j++) {
      const xx = 121 + j * 36 + Math.sin(t * 2.2 + i * j) * 27 * (1 - align);
      const yy = lerp(382 + Math.sin(i * 7 - j * 1.13 + t * 3.6) * (27 + impact * 19),
        parade ? 653 + i * 5 - Math.abs(j - 4) * 2 : 375 + i * 4, align);
      points.push([xx, yy]);
    }
    line(ctx, points, tint(align > 0.55 ? gold : i % 3 ? gray : red, opacity), 1.25);
  }
  if (parade) {
    for (const [a, b] of [[44, 390], [101, 447]]) {
      line(ctx, [[a, 669], [b, 621]], tint(gold, 0.76), 2.2);
      line(ctx, [[a, 674], [b, 626]], tint(gold, 0.27), 3.5);
    }
    for (let i = 0; i < 10; i++) {
      const k = i / 10;
      line(ctx, [[lerp(42, 390, k), lerp(669, 621, k)], [lerp(103, 447, k), lerp(669, 621, k)]], tint(gold, 0.63), 1.7);
    }
  }
  const pedY = parade ? lerp(654, 629, cubic(p)) : FLOOR + (align > 0.05 ? 23 : 0);
  person(ctx, x, pedY, { time: t, gait, size: parade ? 1.22 : 1.25, pace: parade ? (1 - smooth(range(p, 0.78, 0.99))) : 0,
    emotion: part < 2 ? 'tense' : 'glad', left: part === 2 ? [-29, -65 - impact * 18] : null,
    right: part === 2 ? [44 + impact * 11, -78 - impact * 15] : null, lean: parade ? 8 : -4, crouch: (1 - align) * 0.26 });
  if (part >= 2) for (const event of near) {
    const age = t - event.t;
    const i = event.seq % 3;
    burst(ctx, parade ? x + 35 : 137 + i * 134, parade ? pedY : 526 - i * 21, age, gold,
      event.seq, { spread: parade ? 84 : 52, count: 8, power: 0.62 * Math.min(1, local * 2) });
  }
}

function bed(ctx, x, y, color, sink = 0) {
  const left = x - 108, right = x + 112;
  line(ctx, [[left + 9, y + 10], [left + 9, FLOOR]], '#40516A', 6);
  line(ctx, [[right - 8, y + 10], [right - 8, FLOOR]], '#40516A', 6);
  rect(ctx, left - 6, y - 54, 13, 71, 4, '#172334', '#63768A', 1.6);
  rect(ctx, right - 3, y - 27, 12, 43, 4, '#142032', '#62768A', 1.6);
  rect(ctx, left + 5, y - 26, right - left - 9, 29, 9, '#222E42', '#73829E', 1.7);
  platform(ctx, x + 1, y + 1, 212, 16, color, 0.27);
  rect(ctx, left + 17, y - 43 + sink * 10, 66, 21, 9, '#BAC8E0', '#243045', 2);
}

function alarm(ctx, x, y, color, pulse, snooze) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(pulse * 20) * 0.19 * pulse);
  light(ctx, 0, 0, 77, 65, color, 0.2 + pulse * 0.25);
  for (const side of [-1, 1]) {
    line(ctx, [[side * 19, 22], [side * 25, 30]], color, 4);
    ellipse(ctx, side * 20, -28, 10, 5, color, '#2D251D', 2, side * 0.42);
  }
  ellipse(ctx, 0, 0, 29, 29, '#12141C', color, 2.8);
  ring(ctx, 0, 0, 23, color, 0.42, 1.3);
  label(ctx, '06:00', 0, 1, 14, WHITE);
  if (snooze) {
    rect(ctx, -66, -67 - pulse * 5, 132, 25, 12, '#30202B', color, 1.1);
    label(ctx, 'Soneca  +10min', 0, -54.5 - pulse * 5, 12.5, '#FFBBC4');
  }
  ctx.restore();
}

function sleeper(ctx, x, y, time, sink, wake, reach = 0) {
  ctx.save();
  ctx.translate(x, y + sink * 12);
  ctx.rotate(-1.16 * (1 - wake));
  person(ctx, 0, 0, { time, size: 0.93, asleep: wake < 0.25, shadow: false, crouch: 0.45,
    right: [31 + reach * 32, -60 - reach * 33], left: [-14, -56], emotion: 'tense' });
  ctx.restore();
}

export function wakeUp(ctx, state) {
  const { t, part, p, count, near, impact, gait, tHero, episode } = state;
  const red = episode.problem, yellow = episode.resolve;
  const later = part >= 2;
  const wake = part === 3;
  const sink = later ? 0 : clamp((count + 4 * part) / 15);
  const x = later ? 159 : 206;
  bed(ctx, x, 579, later ? yellow : red, sink);
  const clockX = later ? 438 : 383;
  const clockY = later ? 518 : 557;
  platform(ctx, clockX, clockY + 34, 71, 13, later ? yellow : red, 0.43 + impact * 0.4);
  line(ctx, [[clockX - 23, clockY + 45], [clockX - 27, FLOOR]], later ? '#BC9B49' : '#755265', 4);
  line(ctx, [[clockX + 23, clockY + 45], [clockX + 27, FLOOR]], later ? '#BC9B49' : '#755265', 4);
  const alarmPulse = later ? (wake && tHero >= 0 ? Math.exp(-tHero * 6) : 0) : impact;
  alarm(ctx, clockX, clockY, later ? yellow : red, alarmPulse, !later);
  if (!wake || tHero < -0.08) {
    sleeper(ctx, later ? 211 : 265, 581 + sink * 6, t, sink, later ? 0 : impact * 0.44, later ? 0 : impact);
    rect(ctx, x - 12, 552 + sink * 13, 119, 29 - sink * 6, 6, later ? '#8A743A' : '#612A3E',
      later ? '#D8BC69' : '#E96576', 1.5);
    line(ctx, [[x + 7, 559 + sink * 12], [x + 94, 556 + sink * 13]], later ? '#F0CC6C8c' : '#EE718088', 1.2);
  } else {
    const phase = clamp((tHero + 0.08) / 1.09);
    const lift = Math.sin(Math.PI * phase) * 103;
    const px = phase < 1 ? lerp(190, 277, smooth(phase)) : lerp(277, 373, cubic(range(p, 0.18, 0.8)));
    const y = lerp(562, FLOOR, smooth(phase));
    const pose = { time: t, gait, size: lerp(0.9, 1.44, smooth(phase)), jump: lift,
      crouch: Math.max(0, 1 - phase * 8) + (phase > 0.8 ? Math.sin((phase - 0.8) * Math.PI / 0.2) * 0.3 : 0),
      lean: lerp(27, 3, smooth(phase)), emotion: 'glad', squash: -Math.sin(phase * Math.PI) * 0.59,
      pace: phase === 1 ? Math.sin(Math.PI * range(p, 0.15, 0.9)) : 0, look: 0.7 };
    if (phase > 0 && phase < 0.97) {
      ctx.save();
      ctx.globalAlpha = 0.2 * Math.sin(phase * Math.PI);
      person(ctx, px - 11, y + 14, { ...pose, jump: lift * 0.76, ghost: true, shadow: false });
      ctx.restore();
    }
    person(ctx, px, y, pose);
    for (const event of near) burst(ctx, px + 20, FLOOR, t - event.t, yellow, event.seq, { spread: 69, count: 8, power: 0.61 });
    halo(ctx, px, y - 105, 85, yellow, t, impact, smooth(phase));
  }
  if (wake && tHero >= 0 && tHero < 0.94) {
    const r = 14 + tHero * 349;
    ring(ctx, clockX, clockY, r, yellow, Math.max(0, 0.81 - tHero), 3.4);
    ring(ctx, clockX, clockY, r * 0.74, yellow, Math.max(0, 0.57 - tHero), 1.6);
    burst(ctx, clockX, clockY, tHero, yellow, 37, { spread: 164, count: 25 });
  }
}

export function inputOutput(ctx, state) {
  const { t, part, count, near, tHero, impact, gait, project, episode } = state;
  const purple = episode.problem, green = episode.resolve;
  const overloaded = part < 2;
  const sourceX = 272, sourceY = 365;
  const aperture = overloaded ? 1 : 1 - back(range(tHero, -0.1, 0.35));
  const opening = Math.max(0, aperture);
  if (opening > 0.015) {
    light(ctx, sourceX, sourceY, 101, 49, purple, opening * 0.34);
    ring(ctx, sourceX, sourceY, 72 * opening, purple, 0.56, 2.1, 0.21);
    ring(ctx, sourceX, sourceY, 58 * opening, purple, 0.25, 1.4, 0.21);
    line(ctx, [[sourceX - 37 * opening, sourceY], [sourceX + 37 * opening, sourceY]], purple, 3.3);
  }
  if (overloaded) {
    const total = Math.min(24, count + part * 12 + 4);
    const stuck = clamp(total / 23);
    person(ctx, 267, FLOOR, { time: t, size: 1.39, crouch: stuck, emotion: 'tense',
      squash: stuck * 0.6, lean: -4, right: [31, -64 - stuck * 9], left: [-31, -67 - stuck * 6] });
    for (let i = 0; i < total; i++) {
      const col = i % 6;
      const row = Math.floor(i / 6);
      box(ctx, 120 + col * 53 + Math.sin(i * 7.1) * 12, 603 - row * 33 + Math.sin(i * 5) * 9,
        { width: 49 + i % 4 * 4, height: 31, color: purple, angle: (random(i) - 0.5) * 0.59, type: i + 1 });
    }
    for (const event of near) {
      const age = t - event.t;
      const landingX = 144 + event.seq % 6 * 49;
      if (age >= -0.69 && age < 0) {
        const drop = range(age, -0.69, 0) ** 1.55;
        const xx = lerp(sourceX + event.seq % 3 * 15, landingX, drop);
        const y = lerp(sourceY + 4, 557 - stuck * 54, drop);
        line(ctx, [[xx, y - 48], [xx, y - 21]], purple + '75', 2.4);
        box(ctx, xx, y, { color: purple, angle: drop * 0.78, type: event.seq, width: 49, height: 29 });
      }
      burst(ctx, landingX, 558 - stuck * 54, age, purple, event.seq, { spread: 48, count: 7, power: 0.8 });
    }
    return;
  }
  const steps = project.stairs.filter(landing => t >= landing).length;
  const startX = 218, startY = 603, dx = 34, dy = 29;
  for (let i = 0; i < steps; i++) {
    const xx = startX + dx * i, yy = startY - dy * i;
    platform(ctx, xx, yy, 70, 22, green, 0.5 + (i === steps - 1 ? impact * 0.5 : 0));
    line(ctx, [[xx + 5, yy + 22], [xx + 4, yy + 30]], green + '70', 1.45);
  }
  const previousRung = project.stairs[steps - 1];
  const nextRung = project.stairs[steps];
  const startMoving = nextRung - Math.min(0.42, (nextRung - (previousRung ?? project.prominent)) * 0.7);
  const stride = nextRung === undefined ? 0 : cubic(range(t, startMoving, nextRung));
  const motion = steps - 1 + stride;
  const px = motion < 0 ? lerp(172, startX, motion + 1) : startX + dx * motion;
  const py = motion < 0 ? lerp(FLOOR, startY, motion + 1) : startY - dy * motion;
  if (steps === 0) {
    const action = Math.max(0.05, project.stairs[0] - project.prominent);
    const choose = cubic(range(tHero, 0, action * 0.43));
    const throwDown = cubic(range(tHero, action * 0.51, action));
    const ix = lerp(293, 218, choose) + 23 * throwDown;
    const iy = lerp(392, 475, choose) + 105 * throwDown;
    if (throwDown < 0.98) {
      light(ctx, ix, iy, 64, 55, green, choose * 0.43);
      box(ctx, ix, iy, { color: choose > 0.42 ? green : purple, type: 2, angle: 0.26 - choose * 0.42 });
    }
  }
  const lifted = Math.sin(Math.PI * stride) * 13;
  person(ctx, px, py, { time: t, gait, size: lerp(1.42, 1.12, clamp((motion + 1) / 7)), jump: lifted,
    lean: 7 + impact * 2, look: 1, emotion: 'glad',
    pace: 0.72 * Math.sin(Math.PI * stride), right: motion > -0.9 ? null : [44 + impact * 7, -115 + cubic(tHero * 0.65) * 31] });
  for (const event of near) burst(ctx, steps ? px + 26 : 280, steps ? py + 3 : 428, t - event.t, green, event.seq,
    { spread: event.hero ? 165 : 76, count: event.hero ? 20 : 9, power: event.hero ? 1 : 0.75 });
}

function iceBlock(ctx, x, y, blue, time, intensity) {
  light(ctx, x + 15, y - 14, 149, 149, blue, 0.2 + intensity * 0.23);
  const l = x - 86, r = x + 77, top = y - 83, b = y + 91, e = 32;
  polygon(ctx, [[l, top], [r, top], [r, b], [l, b]], '#122336', blue, 1.9);
  polygon(ctx, [[l, top], [l + e, top - e], [r + e, top - e], [r, top]], '#294F64', '#99DCFA', 1.7);
  polygon(ctx, [[r, top], [r + e, top - e], [r + e, b - e], [r, b]], '#173E58', blue, 1.7);
  polygon(ctx, [[l + 3, top + 3], [r - 2, top + 3], [r - 2, b - 3], [l + 3, b - 3]], '#38BDF828');
  polygon(ctx, [[l + 12, top + 10], [l + 44, top + 10], [r - 23, b - 12], [r - 56, b - 12]], '#BAF0FF19');
  polygon(ctx, [[l + 63, top + 10], [l + 75, top + 10], [r - 9, b - 36], [r - 9, b - 16]], '#C9F2FF1a');
  line(ctx, [[l + 9, top + 12], [l + 9, b - 15]], '#BCF0FF56', 1.9);
  line(ctx, [[l + 13, top + 9], [r - 12, top + 9]], '#C5F5FF7f', 1.65);
  for (let i = 0; i < 18; i++) {
    const px = l + 10 + random(i * 18) * 144;
    const py = top + 12 + random(i * 3 + 4) * 149;
    ellipse(ctx, px, py, i % 4 ? 0.9 : 1.7, i % 4 ? 0.9 : 1.7, tint('#AFEFFF', 0.16 + 0.12 * Math.sin(time + i)));
  }
}

function thermometer(ctx, x, y, degrees, color) {
  rect(ctx, x - 13, y - 54, 26, 109, 13, '#111D30', color + 'ae', 1.4);
  const level = range(degrees, -5.5, 0);
  rect(ctx, x - 3, y + 38 - level * 74, 6, 12 + level * 74, 3, color);
  ellipse(ctx, x, y + 45, 7.5, 7.5, color);
  for (let i = 0; i < 6; i++) line(ctx, [[x + 5, y - 38 + i * 12], [x + 9, y - 38 + i * 12]], color + '9c', 1.15);
  rect(ctx, x - 31, y + 72, 62, 30, 8, '#101D2A', color + '85', 1.2);
  label(ctx, (degrees < 0 ? '−' + Math.abs(degrees) : '0') + '°C', x, y + 88, 16, WHITE);
}

function monument(ctx, x, ground, gold, time, reveal) {
  const lift = lerp(ground + 38, ground, back(reveal));
  light(ctx, x + 9, lift - 167, 185, 180, gold, reveal * 0.43);
  const top = [x, lift - 249], inner = [x, lift - 218];
  polygon(ctx, [[x - 89, lift - 28], [x - 66, lift - 162], top, [x + 65, lift - 161], [x + 90, lift - 28]],
    '#362916', gold, 1.9);
  polygon(ctx, [top, [x + 24, lift - 230], [x + 88, lift - 170], [x + 109, lift - 45], [x + 90, lift - 28],
    [x + 65, lift - 161]], '#59431C', gold, 1.8);
  polygon(ctx, [[x - 69, lift - 39], [x - 53, lift - 152], inner, [x + 51, lift - 152], [x + 69, lift - 39]],
    '#120F16', '#FFF0B1', 1.35);
  polygon(ctx, [[x - 89, lift - 28], [x - 69, lift - 39], [x - 53, lift - 152], [x - 66, lift - 162]], '#BA701A');
  line(ctx, [[x - 74, lift - 37], [x - 55, lift - 154], [x, lift - 226]], '#F9C958', 2.5);
  line(ctx, [[x + 77, lift - 39], [x + 57, lift - 157], top], '#FFEDAD', 2.9);
  platform(ctx, x - 1, lift - 20, 202, 22, gold, 0.93);
  platform(ctx, x - 1, lift + 2, 235, 13, gold, 0.58);
  halo(ctx, x, lift - 129, 52, gold, time, reveal);
  gem(ctx, x, lift - 134 + Math.sin(time * 2.1) * 4, 36, gold, time, reveal);
  cross(ctx, x, lift - 251, 9 + Math.sin(time * 2.6) * 3, '#FFF4C5');
}

export function consistency(ctx, state) {
  const { t, part, p, count, near, tHero, episode, impact } = state;
  const blue = episode.problem, gold = episode.resolve;
  const melting = part === 3;
  const x = 310, y = 526;
  const degrees = melting ? 0 : part === 0 ? -5 : part === 1 ? (count < 6 ? -3 : -2) : -1;
  platform(ctx, x + 4, y + 92, 221, 15, melting ? gold : blue, 0.7);
  if (!melting) iceBlock(ctx, x, y, blue, t, impact * 0.53);
  else {
    const reveal = smooth(range(tHero, 0, 1.38));
    if (tHero < 0.24) {
      ctx.save();
      ctx.globalAlpha = 1 - smooth(tHero / 0.24);
      iceBlock(ctx, x, y, blue, t, 0.9);
      ctx.restore();
    }
    monument(ctx, x, y + 93, gold, t, reveal);
    for (let i = 0; i < 39; i++) {
      const age = tHero - random(i * 3.1) * 0.16;
      if (age < 0 || age > 1.84) continue;
      const angle = random(i * 9 + 1) * Math.PI * 2;
      const speed = 35 + random(i * 19) * 177;
      const life = age / 1.84;
      const px = x + (random(i * 5) - 0.5) * 149 + Math.cos(angle) * age * speed;
      const py = y + (random(i * 12) - 0.5) * 149 + Math.sin(angle) * age * speed * 0.73 + age ** 2 * 48;
      const size = (2 + random(i * 49.1) * 15) * (1 - life * 0.62);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(age * (random(i * 63) - 0.5) * 22);
      polygon(ctx, [[0, -size], [size, size * 0.61], [-size * 0.8, size * 0.33]], tint(blue, (1 - life) * 0.61),
        tint('#C4F0FF', (1 - life) * 0.9), 1.25);
      ctx.restore();
    }
    burst(ctx, x + 17, y - 14, tHero, gold, 73, { spread: 211, count: 35 });
  }
  const reach = melting ? (1 - smooth(range(p, 0.3, 0.6))) * Math.max(0.3, impact) : impact;
  person(ctx, melting ? lerp(132, 121, cubic(p)) : 130, FLOOR, { time: t, size: 1.28, look: 1, lean: 3 + reach * 8,
    crouch: 0.08 + (1 - reach) * 0.17, right: [36 + 26 * reach, -62 - 34 * reach], emotion: melting ? 'glad' : 'calm' });
  thermometer(ctx, 460, 457, degrees, melting ? gold : blue);
  if (!melting) {
    line(ctx, [[180, 535], [191 + reach * 24, 525 - reach * 10]], '#9CDFFA', 4.9);
    line(ctx, [[190 + reach * 24, 519 - reach * 10], [197 + reach * 24, 533 - reach * 10]], '#DDF7FF', 5.1);
    for (const event of near) burst(ctx, 222, 520, t - event.t, blue, event.seq, { spread: 46, count: 8, power: 0.72 });
  }
}
