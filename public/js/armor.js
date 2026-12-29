const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

function shape(ctx, points) {
  ctx.beginPath();
  points.forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.closePath();
}

function limb(ctx, a, b, wide, narrow, colors) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < wide * 0.6) return;
  const nx = -(b.y - a.y) / length;
  const ny = (b.x - a.x) / length;
  const at = (t, side) => {
    const p = mix(a, b, t);
    return { x: p.x + nx * side, y: p.y + ny * side };
  };
  const from = at(0.5, -wide);
  const to = at(0.5, wide);
  const fill = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
  fill.addColorStop(0, colors.trim);
  fill.addColorStop(0.35, colors.shell);
  fill.addColorStop(0.6, colors.shell);
  fill.addColorStop(1, colors.trim);
  shape(ctx, [at(0.12, -wide * 0.7), at(0.22, -wide), at(0.72, -narrow), at(0.86, -narrow * 0.5), at(0.86, narrow * 0.5), at(0.72, narrow), at(0.22, wide), at(0.12, wide * 0.7)]);
  ctx.fillStyle = fill;
  ctx.fill();
  if (colors.skin) {
    ctx.fillStyle = colors.skin;
    ctx.fill();
  }
  ctx.strokeStyle = colors.trim;
  ctx.stroke();
  const s1 = at(0.28, 0);
  const s2 = at(0.68, 0);
  ctx.beginPath();
  ctx.moveTo(s1.x, s1.y);
  ctx.lineTo(s2.x, s2.y);
  ctx.strokeStyle = colors.glow;
  ctx.stroke();
}

export function drawArmor(ctx, p, scale, finish, glow, health, time) {
  const colors = { shell: hex(finish.shell), trim: hex(finish.trim), glow, skin: finish.skin };
  const seen = (...ids) => ids.every((i) => p[i].v > 0.5);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, scale * 0.018);
  ctx.globalAlpha = 0.9;
  for (const [a, b, wide, narrow] of [[23, 25, 0.14, 0.11], [24, 26, 0.14, 0.11], [25, 27, 0.11, 0.075], [26, 28, 0.11, 0.075], [11, 13, 0.1, 0.075], [12, 14, 0.1, 0.075], [13, 15, 0.085, 0.06], [14, 16, 0.085, 0.06]]) {
    if (seen(a, b)) limb(ctx, p[a], p[b], scale * wide, scale * narrow, colors);
  }

  const [l, r, hl, hr] = [p[11], p[12], p[23], p[24]];
  const neck = mix(l, r, 0.5);
  const hips = mix(hl, hr, 0.5);
  const low = (t, a, b) => mix(a, b, t);
  const down = { x: (hips.x - neck.x) / scale, y: (hips.y - neck.y) / scale };
  const plateFill = ctx.createLinearGradient(l.x, l.y, r.x, r.y);
  plateFill.addColorStop(0, colors.trim);
  plateFill.addColorStop(0.28, colors.shell);
  plateFill.addColorStop(0.5, '#ffffff');
  plateFill.addColorStop(0.62, colors.shell);
  plateFill.addColorStop(1, colors.trim);
  const chest = [
    mix(l, r, 0.06), mix(l, r, 0.34), mix(mix(l, r, 0.5), hips, 0.1), mix(l, r, 0.66), mix(l, r, 0.94),
    low(0.42, mix(l, r, 0.98), mix(hl, hr, 1.1)), low(0.6, mix(l, r, 0.7), mix(hl, hr, 0.75)), low(0.6, mix(l, r, 0.3), mix(hl, hr, 0.25)), low(0.42, mix(l, r, 0.02), mix(hl, hr, -0.1)),
  ];
  shape(ctx, chest);
  ctx.fillStyle = colors.trim;
  ctx.fill();
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = plateFill;
  ctx.fill();
  if (colors.skin) {
    ctx.fillStyle = colors.skin;
    ctx.fill();
  }
  ctx.globalAlpha = 0.95;
  ctx.strokeStyle = colors.trim;
  ctx.stroke();
  for (const t of [0.67, 0.79]) {
    shape(ctx, [low(t, mix(l, r, 0.27), mix(hl, hr, 0.15)), low(t, mix(l, r, 0.73), mix(hl, hr, 0.85)), low(t + 0.085, mix(l, r, 0.73), mix(hl, hr, 0.82)), low(t + 0.085, mix(l, r, 0.27), mix(hl, hr, 0.18))]);
    ctx.fillStyle = colors.shell;
    ctx.fill();
    ctx.stroke();
  }

  const core = mix(neck, hips, 0.31);
  const radius = scale * 0.085 * (1 + Math.sin(time * (health > 35 ? 4 : 13)) * 0.09);
  const shine = ctx.createRadialGradient(core.x, core.y, 0, core.x, core.y, radius * 3.2);
  shine.addColorStop(0, '#ffffff');
  shine.addColorStop(0.25, glow);
  shine.addColorStop(1, 'transparent');
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.arc(core.x, core.y, radius * 1.45, 0, 7);
  ctx.fill();
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.arc(core.x, core.y, radius * 3.2, 0, 7);
  ctx.fill();

  for (const [shoulder, side] of [[l, 1], [r, -1]]) {
    const out = Math.sign(l.x - r.x || 1) * side;
    const size = scale * 0.17;
    const at = (x, y) => ({ x: shoulder.x + out * x * size - down.x * y * size * 0.2, y: shoulder.y + y * size });
    shape(ctx, [at(-0.75, -0.55), at(0.35, -0.85), at(1.05, -0.1), at(0.95, 0.75), at(0.1, 0.35), at(-0.7, 0.2)]);
    const fill = ctx.createLinearGradient(shoulder.x, shoulder.y - size, shoulder.x, shoulder.y + size);
    fill.addColorStop(0, '#ffffff');
    fill.addColorStop(0.25, colors.shell);
    fill.addColorStop(1, colors.trim);
    ctx.fillStyle = fill;
    ctx.strokeStyle = colors.trim;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    [at(-0.5, 0.02), at(0.2, 0.1), at(0.8, 0.45)].forEach((q) => ctx.lineTo(q.x, q.y));
    ctx.strokeStyle = glow;
    ctx.stroke();
  }

  if (seen(2, 5)) {
    const eyes = mix(p[2], p[5], 0.5);
    const tilt = Math.atan2(p[2].y - p[5].y, p[2].x - p[5].x);
    const w = Math.max(scale * 0.21, Math.hypot(p[7].x - p[8].x, p[7].y - p[8].y) * 0.62);
    ctx.translate(eyes.x, eyes.y);
    ctx.rotate(Math.abs(tilt) > Math.PI / 2 ? tilt + Math.PI : tilt);
    const visor = ctx.createLinearGradient(0, -w * 0.4, 0, w * 0.35);
    visor.addColorStop(0, '#ffffff');
    visor.addColorStop(0.3, glow);
    visor.addColorStop(1, colors.trim);
    ctx.globalAlpha = 0.86;
    shape(ctx, [{ x: -w, y: -w * 0.32 }, { x: w, y: -w * 0.32 }, { x: w * 0.92, y: w * 0.22 }, { x: w * 0.25, y: w * 0.3 }, { x: 0, y: w * 0.12 }, { x: -w * 0.25, y: w * 0.3 }, { x: -w * 0.92, y: w * 0.22 }]);
    ctx.fillStyle = visor;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = colors.trim;
    ctx.lineWidth *= 1.8;
    ctx.stroke();
    ctx.fillStyle = colors.shell;
    for (const side of [-1, 1]) {
      shape(ctx, [{ x: side * w * 0.96, y: -w * 0.42 }, { x: side * w * 1.22, y: -w * 1 }, { x: side * w * 1.2, y: w * 0.3 }, { x: side * w * 0.94, y: w * 0.34 }]);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}
