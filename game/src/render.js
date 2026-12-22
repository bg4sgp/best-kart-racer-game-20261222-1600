// World rendering: parallax sky and hills, the pseudo-3D road, roadside scenery,
// item crates, boost pads, peel traps, rival karts and the player's own kart.
// Everything is drawn with canvas paths — the game ships no image files.

import { PLAYER_Z, RACERS, VIEW } from "./config.js";
import { clamp, lerp, wrapDistance } from "./rng.js";
import { findSegment, project, segmentAt } from "./track.js";

const W = VIEW.width;
const H = VIEW.height;

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function drawSky(ctx, state, t) {
  const pal = state.track.def.palette;
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  grad.addColorStop(0, pal.skyTop);
  grad.addColorStop(0.55, pal.skyMid);
  grad.addColorStop(1, pal.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const night = state.track.def.id === "harbor";
  if (night) {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 90; i++) {
      const sx = ((i * 173.3 - state.skyOffset * 9000) % W + W) % W;
      const sy = (i * 61.7) % (H * 0.42);
      const tw = 0.5 + 0.5 * Math.sin(t * 2 + i);
      ctx.globalAlpha = 0.35 + tw * 0.6;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // Sun (or moon) drifting slowly against the steering.
  const sunX = W * 0.72 - state.skyOffset * 2600 % (W * 0.4);
  const sunY = night ? H * 0.16 : H * 0.34;
  const sunR = night ? 34 : 62;
  const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 3.2);
  glow.addColorStop(0, night ? "rgba(220,225,255,0.5)" : "rgba(255,190,90,0.55)");
  glow.addColorStop(1, "rgba(255,190,90,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - sunR * 3.2, sunY - sunR * 3.2, sunR * 6.4, sunR * 6.4);
  ctx.fillStyle = pal.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();
  if (night) {
    ctx.fillStyle = pal.skyTop;
    ctx.beginPath();
    ctx.arc(sunX + 16, sunY - 8, sunR * 0.82, 0, Math.PI * 2);
    ctx.fill();
  }

  // Clouds: soft overlapping ellipses on two parallax layers.
  ctx.fillStyle = night ? "rgba(90,100,180,0.28)" : "rgba(255,226,214,0.5)";
  for (let layer = 0; layer < 2; layer++) {
    const speed = layer === 0 ? 1400 : 2600;
    const baseY = H * (0.09 + layer * 0.12);
    for (let i = 0; i < 6; i++) {
      const cx = (((i * 331 + layer * 170 - state.skyOffset * speed) % (W + 420)) + W + 420) % (W + 420) - 210;
      const cy = baseY + Math.sin(i * 2.7 + layer) * 14;
      const s = 0.42 + layer * 0.3 + (i % 3) * 0.09;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 74 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 44 * s, cy + 6 * s, 48 * s, 15 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 48 * s, cy + 5 * s, 52 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sea / far plain band, then two hill ridges.
  ctx.fillStyle = pal.sea;
  ctx.fillRect(0, H * 0.52, W, H * 0.1);
  if (!night) {
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    for (let i = 0; i < 26; i++) {
      const sx = ((i * 211 - state.skyOffset * 5200) % W + W) % W;
      ctx.fillRect(sx, H * 0.545 + (i % 4) * 9, 34, 3);
    }
  }
  drawRidge(ctx, pal.farHill, H * 0.56, 54, state.skyOffset * 3800, 0.011, 1.7);
  drawRidge(ctx, pal.nearHill, H * 0.63, 40, state.hillOffset * 9000, 0.017, 4.2);
}

function drawRidge(ctx, color, baseY, amp, offset, freq, phase) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 16) {
    const y = baseY
      - Math.abs(Math.sin((x + offset) * freq + phase)) * amp
      - Math.sin((x + offset) * freq * 2.7 + phase * 2) * amp * 0.28;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

function renderSegment(ctx, pal, seg, x1, y1, w1, x2, y2, w2) {
  const band = Math.floor(seg.index / VIEW.rumble) % 2 === 0;
  ctx.fillStyle = band ? pal.grassLight : pal.grassDark;
  ctx.fillRect(0, y2, W, y1 - y2);
  const r1 = w1 / 7;
  const r2 = w2 / 7;
  polygon(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, band ? pal.rumbleLight : pal.rumbleDark);
  polygon(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, band ? pal.rumbleLight : pal.rumbleDark);
  polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, band ? pal.roadLight : pal.roadDark);

  if (seg.index <= 1) {
    // Chequered start line across the asphalt.
    const cols = 10;
    for (let c = 0; c < cols; c++) {
      const t0 = -1 + (c / cols) * 2;
      const t1 = -1 + ((c + 1) / cols) * 2;
      polygon(ctx,
        x1 + t0 * w1, y1, x1 + t1 * w1, y1, x2 + t1 * w2, y2, x2 + t0 * w2, y2,
        (c + seg.index) % 2 === 0 ? "#f8f8f8" : "#1c1c22");
    }
    return;
  }
  if (band) {
    const laneW1 = Math.max(1, w1 / 42);
    const laneW2 = Math.max(1, w2 / 42);
    for (const laneX of [-1 / 3, 1 / 3]) {
      polygon(ctx,
        x1 + laneX * w1 - laneW1, y1, x1 + laneX * w1 + laneW1, y1,
        x2 + laneX * w2 + laneW2, y2, x2 + laneX * w2 - laneW2, y2, pal.lane);
    }
  }
}

// One kart, seen from behind and slightly above. `w` is its width in pixels,
// (cx, baseY) the centre of its rear axle line on the ground.
export function drawKart(ctx, cx, baseY, w, racer, opts = {}) {
  const u = w / 100;
  const angle = opts.angle || 0;
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.rotate(angle);
  // Ground shadow
  ctx.fillStyle = "rgba(20,10,30,0.35)";
  ctx.beginPath();
  ctx.ellipse(0, 2 * u, 52 * u, 9 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  // Boost flames behind the exhausts
  if (opts.boost) {
    for (const side of [-1, 1]) {
      const flick = 1 + Math.sin((opts.t || 0) * 42 + side * 2) * 0.35;
      const flame = ctx.createLinearGradient(0, 0, 0, 34 * u * flick);
      flame.addColorStop(0, "#fff3b0");
      flame.addColorStop(0.45, "#ff9a3c");
      flame.addColorStop(1, "rgba(255,60,30,0)");
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(side * 17 * u - 7 * u, 0);
      ctx.lineTo(side * 17 * u + 7 * u, 0);
      ctx.lineTo(side * 17 * u, 36 * u * flick);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Rear wheels with accent hubs
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#191922";
    roundRect(ctx, side * 46 * u - 11 * u, -30 * u, 22 * u, 32 * u, 7 * u);
    ctx.fill();
    ctx.fillStyle = "#2c2c38";
    roundRect(ctx, side * 46 * u - 11 * u, -30 * u, 22 * u, 9 * u, 5 * u);
    ctx.fill();
    ctx.fillStyle = racer.accent;
    ctx.beginPath();
    ctx.arc(side * 46 * u, -13 * u, 6.5 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f4f4f8";
    ctx.beginPath();
    ctx.arc(side * 46 * u, -13 * u, 2.4 * u, 0, Math.PI * 2);
    ctx.fill();
  }
  // Front wheels peeking out, turned with the steering
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 38 * u, -46 * u);
    ctx.rotate((opts.steer || 0) * 0.35);
    ctx.fillStyle = "#191922";
    roundRect(ctx, -7 * u, -10 * u, 14 * u, 20 * u, 5 * u);
    ctx.fill();
    ctx.restore();
  }
  // Body: wide rear deck tapering to the nose
  ctx.fillStyle = racer.body;
  ctx.beginPath();
  ctx.moveTo(-42 * u, -8 * u);
  ctx.quadraticCurveTo(-44 * u, -34 * u, -26 * u, -40 * u);
  ctx.lineTo(-14 * u, -62 * u);
  ctx.quadraticCurveTo(0, -70 * u, 14 * u, -62 * u);
  ctx.lineTo(26 * u, -40 * u);
  ctx.quadraticCurveTo(44 * u, -34 * u, 42 * u, -8 * u);
  ctx.quadraticCurveTo(0, 2 * u, -42 * u, -8 * u);
  ctx.closePath();
  ctx.fill();
  // Accent centre stripe and side pods
  ctx.fillStyle = racer.accent;
  ctx.beginPath();
  ctx.moveTo(-8 * u, -66 * u);
  ctx.lineTo(8 * u, -66 * u);
  ctx.lineTo(13 * u, -14 * u);
  ctx.lineTo(-13 * u, -14 * u);
  ctx.closePath();
  ctx.fill();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 34 * u, -22 * u, 8.5 * u, 5 * u, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  // Seat back and driver torso
  ctx.fillStyle = "#26232e";
  roundRect(ctx, -17 * u, -58 * u, 34 * u, 30 * u, 8 * u);
  ctx.fill();
  ctx.fillStyle = racer.accent;
  ctx.beginPath();
  ctx.ellipse(0, -52 * u, 15 * u, 13 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  // Arms reaching to the wheel
  ctx.strokeStyle = racer.accent;
  ctx.lineWidth = 7 * u;
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 13 * u, -54 * u);
    ctx.quadraticCurveTo(side * 20 * u, -44 * u, side * 11 * u, -40 * u);
    ctx.stroke();
  }
  ctx.strokeStyle = "#26232e";
  ctx.lineWidth = 4.5 * u;
  ctx.beginPath();
  ctx.ellipse(0, -42 * u, 13 * u, 6 * u, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Helmet from behind: shell, centre stripe over the crown, accent rim.
  ctx.fillStyle = racer.helmet;
  ctx.beginPath();
  ctx.arc(0, -71 * u, 15.5 * u, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, -71 * u, 15.5 * u, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = racer.body;
  ctx.fillRect(-5.5 * u, -88 * u, 11 * u, 34 * u);
  ctx.fillStyle = racer.accent;
  ctx.fillRect(-16 * u, -60 * u, 32 * u, 5 * u);
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath();
  ctx.ellipse(-7 * u, -79 * u, 5 * u, 3 * u, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(20,16,40,0.35)";
  ctx.lineWidth = 1.6 * u;
  ctx.beginPath();
  ctx.arc(0, -71 * u, 15.5 * u, 0, Math.PI * 2);
  ctx.stroke();
  // Rear wing low behind the seat, number plate on the deck below it
  ctx.fillStyle = "#26232e";
  ctx.fillRect(-21 * u, -36 * u, 4.5 * u, 13 * u);
  ctx.fillRect(16.5 * u, -36 * u, 4.5 * u, 13 * u);
  ctx.fillStyle = racer.accent;
  roundRect(ctx, -37 * u, -43 * u, 74 * u, 9 * u, 4.5 * u);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  roundRect(ctx, -37 * u, -43 * u, 74 * u, 3.4 * u, 1.7 * u);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.beginPath();
  ctx.arc(0, -24 * u, 8 * u, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#26232e";
  ctx.font = `900 ${10.5 * u}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(opts.number ?? ""), 0, -23.5 * u);
  ctx.restore();

  if (opts.shield) {
    ctx.save();
    ctx.strokeStyle = "rgba(120,225,255,0.9)";
    ctx.fillStyle = "rgba(120,225,255,0.16)";
    ctx.lineWidth = Math.max(2, w * 0.016);
    ctx.beginPath();
    ctx.ellipse(cx, baseY - w * 0.4, w * 0.56, w * 0.47, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.2, baseY - w * 0.66, w * 0.2, w * 0.1, -0.6, Math.PI, Math.PI * 1.7);
    ctx.stroke();
    ctx.restore();
  }
  if (opts.name && w > 64) {
    ctx.save();
    ctx.font = `800 ${clamp(w * 0.13, 11, 19)}px "Trebuchet MS", Verdana, sans-serif`;
    const tw = ctx.measureText(opts.name).width;
    const y = baseY - w * 0.98;
    ctx.fillStyle = "rgba(18,14,38,0.62)";
    roundRect(ctx, cx - tw / 2 - 8, y - 13, tw + 16, 22, 11);
    ctx.fill();
    ctx.fillStyle = racer.body;
    ctx.beginPath();
    ctx.arc(cx - tw / 2 - 1, y - 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(opts.name, cx - tw / 2 + 7, y - 1);
    ctx.restore();
  }
}

const SPRITE_HEIGHTS = { palm: 3900, pine: 4500, lamp: 3500, rock: 1150, signLeft: 2050, signRight: 2050, billboard: 3050, stand: 4300 };

function drawScenery(ctx, kind, cx, baseY, h, pal, t, seed) {
  ctx.save();
  ctx.translate(cx, baseY);
  if (kind === "palm") {
    ctx.strokeStyle = "#8a5a34";
    ctx.lineWidth = h * 0.045;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(h * 0.08, -h * 0.55, h * 0.2, -h * 0.92);
    ctx.stroke();
    ctx.strokeStyle = "#2e9e5b";
    ctx.lineWidth = h * 0.035;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + seed;
      const sway = Math.sin(t * 1.4 + seed * 9 + i) * h * 0.02;
      ctx.beginPath();
      ctx.moveTo(h * 0.2, -h * 0.92);
      ctx.quadraticCurveTo(
        h * 0.2 + Math.cos(a) * h * 0.3, -h * 0.92 - Math.abs(Math.sin(a)) * h * 0.16 - h * 0.08,
        h * 0.2 + Math.cos(a) * h * 0.46 + sway, -h * 0.92 - Math.sin(a) * h * 0.1 + h * 0.1);
      ctx.stroke();
    }
    ctx.fillStyle = "#6b4423";
    for (const dx of [-0.04, 0.05]) {
      ctx.beginPath();
      ctx.arc(h * (0.2 + dx), -h * 0.88, h * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === "pine") {
    ctx.fillStyle = "#6b4423";
    ctx.fillRect(-h * 0.03, -h * 0.22, h * 0.06, h * 0.22);
    for (let tier = 0; tier < 4; tier++) {
      const ty = -h * (0.16 + tier * 0.2);
      const tw = h * (0.34 - tier * 0.065);
      ctx.fillStyle = tier % 2 ? "#1e6b4a" : "#27855c";
      ctx.beginPath();
      ctx.moveTo(-tw, ty);
      ctx.lineTo(0, ty - h * 0.34);
      ctx.lineTo(tw, ty);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === "lamp") {
    ctx.strokeStyle = "#2a2f4a";
    ctx.lineWidth = h * 0.035;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -h * 0.92);
    ctx.quadraticCurveTo(0, -h, h * 0.22, -h);
    ctx.stroke();
    const glow = ctx.createRadialGradient(h * 0.24, -h * 0.98, 2, h * 0.24, -h * 0.98, h * 0.34);
    glow.addColorStop(0, "rgba(160,240,255,0.85)");
    glow.addColorStop(1, "rgba(160,240,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(h * 0.24 - h * 0.34, -h * 0.98 - h * 0.34, h * 0.68, h * 0.68);
    ctx.fillStyle = "#d8fbff";
    ctx.beginPath();
    ctx.arc(h * 0.24, -h * 0.98, h * 0.045, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "rock") {
    ctx.fillStyle = "#8d8a96";
    ctx.beginPath();
    ctx.moveTo(-h * 0.55, 0);
    ctx.lineTo(-h * 0.3, -h * 0.62);
    ctx.lineTo(h * 0.08, -h * 0.9);
    ctx.lineTo(h * 0.5, -h * 0.4);
    ctx.lineTo(h * 0.58, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#a9a6b4";
    ctx.beginPath();
    ctx.moveTo(-h * 0.3, -h * 0.62);
    ctx.lineTo(h * 0.08, -h * 0.9);
    ctx.lineTo(h * 0.2, -h * 0.35);
    ctx.lineTo(-h * 0.12, -h * 0.3);
    ctx.closePath();
    ctx.fill();
  } else if (kind === "signLeft" || kind === "signRight") {
    const dir = kind === "signLeft" ? -1 : 1;
    ctx.fillStyle = "#4a4a55";
    ctx.fillRect(-h * 0.025, -h * 0.62, h * 0.05, h * 0.62);
    ctx.fillStyle = "#ffcf3f";
    roundRect(ctx, -h * 0.3, -h, h * 0.6, h * 0.42, h * 0.06);
    ctx.fill();
    ctx.strokeStyle = "#26232e";
    ctx.lineWidth = h * 0.03;
    roundRect(ctx, -h * 0.3, -h, h * 0.6, h * 0.42, h * 0.06);
    ctx.stroke();
    ctx.fillStyle = "#26232e";
    ctx.beginPath();
    ctx.moveTo(dir * h * 0.2, -h * 0.79);
    ctx.lineTo(dir * -h * 0.02, -h * 0.93);
    ctx.lineTo(dir * -h * 0.02, -h * 0.85);
    ctx.lineTo(dir * -h * 0.2, -h * 0.85);
    ctx.lineTo(dir * -h * 0.2, -h * 0.73);
    ctx.lineTo(dir * -h * 0.02, -h * 0.73);
    ctx.lineTo(dir * -h * 0.02, -h * 0.65);
    ctx.closePath();
    ctx.fill();
  } else if (kind === "billboard") {
    ctx.fillStyle = "#3a3a46";
    ctx.fillRect(-h * 0.3, -h * 0.45, h * 0.07, h * 0.45);
    ctx.fillRect(h * 0.23, -h * 0.45, h * 0.07, h * 0.45);
    const grad = ctx.createLinearGradient(0, -h, 0, -h * 0.42);
    grad.addColorStop(0, pal.skyMid);
    grad.addColorStop(1, pal.rumbleDark);
    ctx.fillStyle = grad;
    roundRect(ctx, -h * 0.62, -h, h * 1.24, h * 0.58, h * 0.05);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = h * 0.025;
    roundRect(ctx, -h * 0.62, -h, h * 1.24, h * 0.58, h * 0.05);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${h * 0.19}px "Trebuchet MS", Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SLIPSTREAM", 0, -h * 0.79);
    ctx.font = `800 ${h * 0.11}px "Trebuchet MS", Verdana, sans-serif`;
    ctx.fillText("KART CUP", 0, -h * 0.58);
  } else if (kind === "stand") {
    // Grandstand: stepped crowd dots under a striped canopy.
    ctx.fillStyle = "#4a4266";
    ctx.beginPath();
    ctx.moveTo(-h * 0.85, 0);
    ctx.lineTo(-h * 0.62, -h * 0.62);
    ctx.lineTo(h * 0.62, -h * 0.62);
    ctx.lineTo(h * 0.85, 0);
    ctx.closePath();
    ctx.fill();
    const crowd = ["#ffcf3f", "#37c8d9", "#f26bb5", "#57c256", "#ffffff", "#ff7a45"];
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 16; i++) {
        const fx = -0.68 + i * 0.09 + (row % 2) * 0.04;
        ctx.fillStyle = crowd[(i * 3 + row * 5 + Math.floor(seed * 10)) % crowd.length];
        ctx.beginPath();
        ctx.arc(h * fx * (1 - row * 0.05), -h * (0.12 + row * 0.11), h * 0.032, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? "#ffffff" : pal.rumbleDark;
      ctx.beginPath();
      const x0 = -h * 0.78 + i * h * 0.195;
      ctx.moveTo(x0, -h * 0.66);
      ctx.lineTo(x0 + h * 0.1, -h * 0.86);
      ctx.lineTo(x0 + h * 0.295, -h * 0.86);
      ctx.lineTo(x0 + h * 0.195, -h * 0.66);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawGantry(ctx, seg, pal, t) {
  const p = seg._proj;
  if (!p) return;
  const w = p.w1;
  const y = p.y1;
  const top = y - w * 0.8;
  ctx.fillStyle = "#33304a";
  ctx.fillRect(p.x1 - w * 1.22, top, Math.max(3, w * 0.09), y - top);
  ctx.fillRect(p.x1 + w * 1.13, top, Math.max(3, w * 0.09), y - top);
  const grad = ctx.createLinearGradient(p.x1 - w * 1.3, 0, p.x1 + w * 1.3, 0);
  grad.addColorStop(0, pal.rumbleDark);
  grad.addColorStop(0.5, pal.skyMid);
  grad.addColorStop(1, pal.rumbleDark);
  ctx.fillStyle = grad;
  roundRect(ctx, p.x1 - w * 1.32, top - w * 0.24, w * 2.64, w * 0.27, w * 0.05);
  ctx.fill();
  // Chequered trim under the banner
  const cols = 18;
  for (let c = 0; c < cols; c++) {
    ctx.fillStyle = c % 2 ? "#1c1c22" : "#f8f8f8";
    ctx.fillRect(p.x1 - w * 1.32 + (c / cols) * w * 2.64, top + w * 0.03, (w * 2.64) / cols, w * 0.055);
  }
  if (w > 60) {
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${w * 0.165}px "Trebuchet MS", Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SUNSET SLIPSTREAM", p.x1, top - w * 0.105);
  }
  // Chequered flags fluttering at both ends of the banner
  for (const side of [-1, 1]) {
    const fx = p.x1 + side * w * 1.3;
    const fy = top - w * 0.24;
    ctx.strokeStyle = "#26232e";
    ctx.lineWidth = Math.max(1.5, w * 0.018);
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx, fy - w * 0.22);
    ctx.stroke();
    const wave = Math.sin(t * 6 + side) * w * 0.02;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 ? "#1c1c22" : "#f8f8f8";
        ctx.fillRect(fx + side * c * w * 0.045, fy - w * 0.22 + r * w * 0.045 + wave * (c / 4), w * 0.045, w * 0.045);
      }
    }
  }
}

function drawCrate(ctx, cx, cy, size, t, seed) {
  const bob = Math.sin(t * 3 + seed * 7) * size * 0.09;
  const squash = 1 + Math.sin(t * 4 + seed * 5) * 0.06;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(squash, 1 / squash);
  const glow = ctx.createRadialGradient(0, 0, size * 0.2, 0, 0, size * 1.15);
  glow.addColorStop(0, "rgba(255,210,63,0.5)");
  glow.addColorStop(1, "rgba(255,210,63,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(-size * 1.15, -size * 1.15, size * 2.3, size * 2.3);
  const grad = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
  grad.addColorStop(0, "#ffe27a");
  grad.addColorStop(0.5, "#ffb02e");
  grad.addColorStop(1, "#f07f13");
  ctx.fillStyle = grad;
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.16);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = Math.max(1.5, size * 0.05);
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.16);
  ctx.stroke();
  // Star emblem
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? size * 0.16 : size * 0.34;
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPeel(ctx, cx, baseY, size) {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.fillStyle = "rgba(20,10,30,0.3)";
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.5, size * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffd23f";
  for (const dir of [-1, 0, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.1);
    ctx.quadraticCurveTo(dir * size * 0.42, -size * 0.62, dir * size * 0.55, -size * 0.18);
    ctx.quadraticCurveTo(dir * size * 0.24, -size * 0.3, 0, -size * 0.02);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#e8a90c";
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.12, size * 0.14, size * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBoostPad(ctx, seg, pad, t) {
  const p = seg._proj;
  const pulse = 0.75 + Math.sin(t * 9 + seg.index) * 0.25;
  ctx.save();
  ctx.globalAlpha = pulse;
  for (let i = 0; i < 3; i++) {
    const f0 = i / 3;
    const f1 = f0 + 0.22;
    const yA = lerp(p.y1, p.y2, f0);
    const yB = lerp(p.y1, p.y2, f1);
    const xA = lerp(p.x1, p.x2, f0) + pad.offset * lerp(p.w1, p.w2, f0);
    const xB = lerp(p.x1, p.x2, f1) + pad.offset * lerp(p.w1, p.w2, f1);
    const wA = lerp(p.w1, p.w2, f0) * 0.34;
    const wB = lerp(p.w1, p.w2, f1) * 0.34;
    ctx.fillStyle = i % 2 ? "#54d8ff" : "#2ee6a8";
    ctx.beginPath();
    ctx.moveTo(xA - wA, yA);
    ctx.lineTo(xA, yA - (yA - yB) * 0.9);
    ctx.lineTo(xA + wA, yA);
    ctx.lineTo(xA + wA * 0.55, yA);
    ctx.lineTo(xB, yB);
    ctx.lineTo(xA - wA * 0.55, yA);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Screen position of anything sitting on the road at (progress, offset).
function roadPoint(state, progress, offset) {
  const track = state.track;
  const seg = findSegment(track, progress);
  const p = seg._proj;
  if (!p) return null;
  const pct = wrapDistance(progress, VIEW.segLen) / VIEW.segLen;
  const w = lerp(p.w1, p.w2, pct);
  return {
    x: lerp(p.x1, p.x2, pct) + offset * w,
    y: lerp(p.y1, p.y2, pct),
    w,
    scale: lerp(p.scale1, p.scale2, pct),
    clip: p.clip,
  };
}

export function drawWorld(ctx, state, t) {
  const track = state.track;
  const pal = track.def.palette;
  const player = state.player;
  drawSky(ctx, state, t);

  // Progress grows past one lap; the road itself is drawn from the wrapped position.
  const position = wrapDistance(player.progress, track.length);
  const baseSegment = findSegment(track, position);
  const basePercent = wrapDistance(position, VIEW.segLen) / VIEW.segLen;
  const playerSegment = findSegment(track, position + PLAYER_Z);
  const playerPercent = wrapDistance(position + PLAYER_Z, VIEW.segLen) / VIEW.segLen;
  const playerY = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent);

  let maxy = H;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  for (const seg of track.segments) seg._proj = null;

  const shakeX = state.shake > 0 ? Math.sin(t * 71) * state.shake * 14 : 0;
  const shakeY = state.shake > 0 ? Math.cos(t * 83) * state.shake * 9 : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);

  for (let n = 0; n < VIEW.drawDistance; n++) {
    const seg = segmentAt(track, baseSegment.index + n);
    seg.looped = seg.index < baseSegment.index;
    const fogT = n / VIEW.drawDistance;
    seg.fog = Math.exp(-(fogT * fogT) * VIEW.fogDensity);
    seg.clip = maxy;
    const camZ = position - (seg.looped ? track.length : 0);
    project(seg.p1, player.x * VIEW.roadWidth - x, playerY + VIEW.cameraHeight, camZ, W, H);
    project(seg.p2, player.x * VIEW.roadWidth - x - dx, playerY + VIEW.cameraHeight, camZ, W, H);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= VIEW.cameraDepth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) {
      continue;
    }
    renderSegment(ctx, pal, seg,
      seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w,
      seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w);
    seg._proj = {
      x1: seg.p1.screen.x, y1: seg.p1.screen.y, w1: seg.p1.screen.w, scale1: seg.p1.screen.scale,
      x2: seg.p2.screen.x, y2: seg.p2.screen.y, w2: seg.p2.screen.w, scale2: seg.p2.screen.scale,
      clip: maxy,
    };
    if (seg.fog < 0.98) {
      ctx.globalAlpha = 1 - seg.fog;
      ctx.fillStyle = pal.fog;
      ctx.fillRect(0, seg.p2.screen.y, W, seg.p1.screen.y - seg.p2.screen.y);
      ctx.globalAlpha = 1;
    }
    maxy = seg.p1.screen.y;
  }

  // Entities, far to near so nearer karts paint over farther ones.
  const rivalsBySegment = new Map();
  for (const rival of state.rivals) {
    const gap = rival.progress - player.progress;
    if (gap < -VIEW.segLen * 2 || gap > VIEW.drawDistance * VIEW.segLen) continue;
    const idx = findSegment(track, rival.progress).index;
    if (!rivalsBySegment.has(idx)) rivalsBySegment.set(idx, []);
    rivalsBySegment.get(idx).push(rival);
  }
  for (let n = VIEW.drawDistance - 1; n >= 0; n--) {
    const seg = segmentAt(track, baseSegment.index + n);
    const p = seg._proj;
    if (!p) continue;
    for (const pad of seg.pads) drawBoostPad(ctx, seg, pad, t);
    for (const sprite of seg.sprites) {
      if (sprite.kind === "gantry") {
        drawGantry(ctx, seg, pal, state.mode === "countdown" ? 3 - Math.ceil(state.countdown) : 0);
        continue;
      }
      const destH = p.scale1 * (SPRITE_HEIGHTS[sprite.kind] || 3000) * sprite.size * H / 2;
      if (destH < 4) continue;
      const destX = p.x1 + sprite.offset * p.w1;
      if (destX < -destH || destX > W + destH) continue;
      drawScenery(ctx, sprite.kind, destX, p.y1, destH, pal, t, seg.index * 0.37);
    }
    for (const crate of seg.crates) {
      if (crate.taken) continue;
      const size = p.w1 * 0.34;
      if (size < 5) continue;
      drawCrate(ctx, p.x1 + crate.offset * p.w1, p.y1 - size * 0.85, size, t, seg.index + crate.offset);
    }
    for (const peel of seg.peels) {
      const size = p.w1 * 0.3;
      if (size < 4) continue;
      drawPeel(ctx, p.x1 + peel.offset * p.w1, p.y1, size);
    }
    const rivals = rivalsBySegment.get(seg.index);
    if (rivals) {
      for (const rival of rivals) {
        const point = roadPoint(state, rival.progress, rival.offset);
        if (!point || point.y > point.clip + 30) continue;
        const kartW = clamp(point.w * 0.52, 6, 430);
        const spinAngle = rival.spinT > 0 ? Math.sin((1 - rival.spinT) * 14) * 0.7 : 0;
        drawKart(ctx, point.x, point.y, kartW, RACERS[rival.racerIndex], {
          angle: spinAngle,
          steer: clamp((rival.laneBias - rival.offset) * 2, -1, 1),
          shield: rival.shield,
          boost: rival.boostT > 0,
          number: rival.racerIndex + 1,
          name: rival.name,
          t,
        });
      }
    }
  }

  // Comet projectiles and particles ride on top of the road pass.
  for (const shot of state.projectiles) {
    const point = roadPoint(state, shot.progress, shot.offset);
    if (!point) continue;
    const r = clamp(point.w * 0.16, 4, 46);
    const glow = ctx.createRadialGradient(point.x, point.y - r, 1, point.x, point.y - r, r * 2.6);
    glow.addColorStop(0, "rgba(255,255,255,0.95)");
    glow.addColorStop(0.35, "rgba(199,125,255,0.85)");
    glow.addColorStop(1, "rgba(199,125,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(point.x - r * 2.6, point.y - r * 3.6, r * 5.2, r * 5.2);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(point.x, point.y - r, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const particle of state.particles) {
    if (particle.age < 0) continue;
    const point = roadPoint(state, particle.progress, particle.offset + particle.vx * particle.age);
    if (!point) continue;
    const fade = 1 - particle.age / particle.life;
    const size = clamp(point.w * 0.09 * particle.size * (0.6 + particle.age), 1.5, 42);
    const rise = particle.kind === "confetti"
      ? particle.vy * particle.age * point.w * 0.55 - particle.age * particle.age * point.w * 0.3
      : particle.vy * particle.age * point.w * 0.4;
    ctx.save();
    ctx.globalAlpha = clamp(fade, 0, 1) * (particle.kind === "smoke" ? 0.4 : 0.95);
    ctx.fillStyle = particle.color;
    if (particle.kind === "confetti") {
      ctx.translate(point.x, point.y - rise - 30);
      ctx.rotate(particle.age * 6 + particle.size * 9);
      ctx.fillRect(-size / 2, -size / 4, size, size / 2);
    } else if (particle.kind === "stars") {
      ctx.beginPath();
      ctx.arc(point.x, point.y - rise - size, size * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(point.x, point.y - rise, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // The player's kart, big at the bottom of the frame.
  const speedPercent = player.speed / VIEW.maxSpeed;
  const bounce = Math.abs(speedPercent) > 0.05 && !player.offroad
    ? Math.sin(t * 26) * 2.2 * Math.abs(speedPercent) : 0;
  const kartW = 372;
  const kartX = W / 2 + player.steerVis * 34 - player.driftDir * 26;
  const kartY = H - 26 + bounce + (player.offroad ? Math.sin(t * 47) * 5 : 0);
  const spinAngle = player.spinT > 0 ? Math.sin((1 - player.spinT) * 15) * 0.85 : 0;
  if (!state.hidePlayerKart) drawKart(ctx, kartX, kartY, kartW, RACERS[0], {
    angle: player.steerVis * 0.055 + player.driftDir * 0.2 + spinAngle,
    steer: player.steerVis,
    shield: player.shield,
    boost: player.boostT > 0,
    number: 1,
    t,
  });

  // Speed streaks while boosting sell the extra pace.
  if (player.boostT > 0 || speedPercent > 1.08) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.sin(t * 3 + i) * 0.1;
      const r0 = 330 + ((i * 97 + Math.floor(t * 900)) % 180);
      const r1 = r0 + 70 + (i % 4) * 26;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r0 * 1.5, H / 2 + Math.sin(a) * r0 * 0.72);
      ctx.lineTo(W / 2 + Math.cos(a) * r1 * 1.5, H / 2 + Math.sin(a) * r1 * 0.72);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();

  // Gentle vignette to seat the HUD.
  const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.52, W / 2, H / 2, H * 0.98);
  vignette.addColorStop(0, "rgba(10,6,26,0)");
  vignette.addColorStop(1, "rgba(10,6,26,0.34)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
}
