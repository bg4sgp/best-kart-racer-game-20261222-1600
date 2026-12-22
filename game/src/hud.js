// Heads-up display and screens: lap and position panels, standings, minimap,
// item slot, drift charge, speed gauge, title menu, pause and results podium.

import { DIFFICULTIES, ITEMS, RACERS, TRACKS, VIEW } from "./config.js";
import { formatTime, standings } from "./race.js";
import { clamp, wrapDistance } from "./rng.js";
import { drawKart, roundRect } from "./render.js";

const W = VIEW.width;
const H = VIEW.height;
const FONT = '"Trebuchet MS", Verdana, sans-serif';

function panel(ctx, x, y, w, h, alpha = 0.58) {
  ctx.fillStyle = `rgba(16,12,38,${alpha})`;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();
}

function outlinedText(ctx, text, x, y, size, color, align = "center") {
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineWidth = Math.max(3, size / 9);
  ctx.strokeStyle = "rgba(16,10,40,0.85)";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export function drawItemIcon(ctx, item, cx, cy, size) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size;
  if (item === "chili") {
    ctx.fillStyle = "#ff4d2e";
    ctx.beginPath();
    ctx.moveTo(-s * 0.1, -s * 0.34);
    ctx.quadraticCurveTo(s * 0.44, -s * 0.1, s * 0.3, s * 0.34);
    ctx.quadraticCurveTo(s * 0.2, s * 0.52, -s * 0.02, s * 0.44);
    ctx.quadraticCurveTo(-s * 0.34, s * 0.1, -s * 0.1, -s * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#2e9e5b";
    ctx.lineWidth = s * 0.1;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-s * 0.08, -s * 0.34);
    ctx.quadraticCurveTo(s * 0.02, -s * 0.52, s * 0.22, -s * 0.5);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath();
    ctx.ellipse(s * 0.08, -s * 0.05, s * 0.08, s * 0.2, 0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === "bubble") {
    const grad = ctx.createRadialGradient(-s * 0.15, -s * 0.18, s * 0.05, 0, 0, s * 0.48);
    grad.addColorStop(0, "rgba(255,255,255,0.95)");
    grad.addColorStop(0.4, "rgba(120,225,255,0.55)");
    grad.addColorStop(1, "rgba(60,160,255,0.75)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = s * 0.045;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath();
    ctx.ellipse(-s * 0.17, -s * 0.2, s * 0.11, s * 0.06, -0.7, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === "peel") {
    ctx.fillStyle = "#ffd23f";
    for (const dir of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, s * 0.28);
      ctx.quadraticCurveTo(dir * s * 0.4, -s * 0.34, dir * s * 0.52, s * 0.08);
      ctx.quadraticCurveTo(dir * s * 0.22, -s * 0.02, 0, s * 0.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#e8a90c";
    ctx.beginPath();
    ctx.ellipse(0, s * 0.3, s * 0.13, s * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === "comet") {
    const tail = ctx.createLinearGradient(-s * 0.5, s * 0.4, s * 0.25, -s * 0.2);
    tail.addColorStop(0, "rgba(199,125,255,0)");
    tail.addColorStop(1, "rgba(199,125,255,0.9)");
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(-s * 0.52, s * 0.46);
    ctx.lineTo(s * 0.18, -s * 0.34);
    ctx.lineTo(s * 0.42, -s * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#e9d5ff";
    ctx.beginPath();
    ctx.arc(s * 0.22, -s * 0.16, s * 0.27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(s * 0.14, -s * 0.24, s * 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === "magnet") {
    ctx.lineWidth = s * 0.24;
    ctx.strokeStyle = "#2ee6a8";
    ctx.beginPath();
    ctx.arc(0, -s * 0.05, s * 0.3, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = "#e8fff6";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * s * 0.3, -s * 0.05);
      ctx.lineTo(side * s * 0.3, s * 0.34);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(46,230,168,0.55)";
    ctx.lineWidth = s * 0.07;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * s * 0.3, s * 0.44);
      ctx.lineTo(side * s * 0.3, s * 0.56);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawMinimap(ctx, state) {
  const boxW = 196;
  const boxH = 148;
  const x = W - boxW - 24;
  const y = 118;
  panel(ctx, x, y, boxW, boxH, 0.5);
  const outline = state.track.outline;
  const cx = x + boxW / 2;
  const cy = y + boxH / 2 + 8;
  const scaleX = boxW * 0.82;
  const scaleY = (boxH - 26) * 0.82;
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 9;
  ctx.lineJoin = "round";
  ctx.beginPath();
  outline.forEach((point, i) => {
    const px = cx + point.x * scaleX;
    const py = cy + point.y * scaleY;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Start tick
  const start = outline[0];
  ctx.fillStyle = "#ffd23f";
  ctx.fillRect(cx + start.x * scaleX - 5, cy + start.y * scaleY - 2, 10, 4);
  const dot = (progress, racerIndex, isPlayer) => {
    const frac = wrapDistance(progress, state.track.length) / state.track.length;
    const point = outline[Math.floor(frac * outline.length) % outline.length];
    const px = cx + point.x * scaleX;
    const py = cy + point.y * scaleY;
    ctx.fillStyle = RACERS[racerIndex].body;
    ctx.strokeStyle = isPlayer ? "#ffffff" : "rgba(16,12,38,0.8)";
    ctx.lineWidth = isPlayer ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.arc(px, py, isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  for (const rival of state.rivals) dot(rival.progress, rival.racerIndex, false);
  dot(state.player.progress, 0, true);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = `800 12px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(state.track.def.name, x + 12, y + 16);
}

function drawStandings(ctx, state) {
  const rows = standings(state);
  const x = 24;
  const y = 118;
  panel(ctx, x, y, 168, 30 + rows.length * 25, 0.5);
  ctx.font = `800 12px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("STANDINGS", x + 12, y + 16);
  rows.forEach((row, i) => {
    const ry = y + 42 + i * 25;
    if (row.isPlayer) {
      ctx.fillStyle = "rgba(255,207,63,0.22)";
      roundRect(ctx, x + 6, ry - 11, 156, 22, 7);
      ctx.fill();
    }
    ctx.fillStyle = RACERS[row.racerIndex].body;
    ctx.beginPath();
    ctx.arc(x + 20, ry, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = row.isPlayer ? "#ffd23f" : "#ffffff";
    ctx.font = `${row.isPlayer ? 900 : 700} 15px ${FONT}`;
    ctx.fillText(`${i + 1}. ${row.name}`, x + 34, ry + 1);
  });
}

export function drawHud(ctx, state, t, muted) {
  const player = state.player;
  // Lap and clock, top-left
  panel(ctx, 24, 22, 252, 80);
  outlinedText(ctx, `LAP ${Math.min(player.lap, VIEW.totalLaps)}/${VIEW.totalLaps}`, 44, 50, 34, "#ffffff", "left");
  ctx.font = `700 17px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`TIME ${formatTime(state.time)}`, 44, 84);
  if (player.bestLap !== null) {
    ctx.fillStyle = "#9bf6ff";
    ctx.fillText(`BEST ${formatTime(player.bestLap)}`, 168, 84);
  }
  // Position, top-right
  panel(ctx, W - 220, 22, 196, 80);
  const posColor = state.position === 1 ? "#ffd23f" : "#ffffff";
  outlinedText(ctx, `${state.position}`, W - 168, 62, 56, posColor, "center");
  ctx.font = `800 20px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.textAlign = "left";
  ctx.fillText("/ 8", W - 128, 74);
  ctx.font = `800 12px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText("POSITION", W - 128, 44);

  drawStandings(ctx, state);
  drawMinimap(ctx, state);

  // Item slot, bottom-left
  const slotX = 28;
  const slotY = H - 150;
  panel(ctx, slotX, slotY, 118, 118, 0.62);
  ctx.font = `800 12px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.textAlign = "center";
  ctx.fillText("ITEM · SPACE", slotX + 59, slotY + 17);
  if (player.itemRoulette > 0 && player.item) {
    const ids = Object.keys(ITEMS);
    const spin = ids[Math.floor(t * 14) % ids.length];
    drawItemIcon(ctx, spin, slotX + 59, slotY + 62, 62);
  } else if (player.item) {
    const pulse = 1 + Math.sin(t * 5) * 0.05;
    drawItemIcon(ctx, player.item, slotX + 59, slotY + 60, 66 * pulse);
    ctx.font = `900 13px ${FONT}`;
    ctx.fillStyle = ITEMS[player.item].color;
    ctx.fillText(ITEMS[player.item].label, slotX + 59, slotY + 104);
  } else {
    ctx.strokeStyle = "rgba(255,255,255,0.3)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    roundRect(ctx, slotX + 26, slotY + 32, 66, 56, 10);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `700 12px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fillText("grab a crate", slotX + 59, slotY + 104);
  }
  // Active-effect chips beside the slot
  let chipY = slotY + 6;
  if (player.shield) {
    panel(ctx, slotX + 128, chipY, 132, 30, 0.62);
    drawItemIcon(ctx, "bubble", slotX + 146, chipY + 15, 24);
    ctx.font = `800 13px ${FONT}`;
    ctx.fillStyle = "#9bf6ff";
    ctx.textAlign = "left";
    ctx.fillText("GUARD UP", slotX + 164, chipY + 16);
    chipY += 38;
  }
  if (player.magnetT > 0) {
    panel(ctx, slotX + 128, chipY, 132, 30, 0.62);
    drawItemIcon(ctx, "magnet", slotX + 146, chipY + 15, 24);
    ctx.font = `800 13px ${FONT}`;
    ctx.fillStyle = "#2ee6a8";
    ctx.textAlign = "left";
    ctx.fillText(player.slipstream ? "SLIPSTREAM!" : "MAGNET", slotX + 164, chipY + 16);
  }

  // Drift charge bar above the item slot
  if (player.driftDir !== 0 || player.driftCharge > 0) {
    const barW = 218;
    const frac = clamp(player.driftCharge / 1.55, 0, 1);
    panel(ctx, slotX, slotY - 44, barW, 34, 0.62);
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    roundRect(ctx, slotX + 10, slotY - 34, barW - 20, 13, 6);
    ctx.fill();
    ctx.fillStyle = player.driftTier >= 2 ? "#ff9a3c" : player.driftTier >= 1 ? "#54d8ff" : "#cfd8ff";
    if (frac > 0.02) {
      roundRect(ctx, slotX + 10, slotY - 34, (barW - 20) * frac, 13, 6);
      ctx.fill();
    }
    ctx.font = `900 11.5px ${FONT}`;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText(player.driftTier >= 2 ? "ORANGE BOOST — RELEASE!" : player.driftTier >= 1 ? "BOOST READY — RELEASE!" : "DRIFTING…", slotX + barW / 2, slotY - 27);
  }

  // Speed gauge, bottom-right
  const gx = W - 118;
  const gy = H - 104;
  const speedKmh = Math.round(Math.abs(player.speed) / VIEW.maxSpeed * 148);
  panel(ctx, W - 232, H - 150, 204, 118, 0.62);
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 13;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(gx, gy + 26, 62, Math.PI * 0.85, Math.PI * 2.15);
  ctx.stroke();
  const frac = clamp(Math.abs(player.speed) / (VIEW.maxSpeed * 1.34), 0, 1);
  ctx.strokeStyle = player.boostT > 0 ? "#ff9a3c" : "#37c8d9";
  ctx.beginPath();
  ctx.arc(gx, gy + 26, 62, Math.PI * 0.85, Math.PI * 0.85 + frac * Math.PI * 1.3);
  ctx.stroke();
  ctx.restore();
  outlinedText(ctx, String(speedKmh), gx, gy + 22, 44, "#ffffff");
  ctx.font = `800 13px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.textAlign = "center";
  ctx.fillText(player.boostT > 0 ? "km/h · BOOST!" : "km/h", gx, gy + 52);

  // Centre message and position banner
  if (state.message && state.time < state.message.until) {
    const remain = state.message.until - state.time;
    ctx.save();
    ctx.globalAlpha = clamp(remain / 0.35, 0, 1);
    outlinedText(ctx, state.message.text, W / 2, 168, 54, "#ffd23f");
    if (state.message.sub) outlinedText(ctx, state.message.sub, W / 2, 208, 24, "#ffffff");
    ctx.restore();
  }
  if (state.banner && state.time < state.banner.until) {
    outlinedText(ctx, state.banner.text, W / 2, 268, 40, "#9bf6ff");
  }

  // Countdown lights and number
  if (state.mode === "countdown") {
    const whole = Math.ceil(state.countdown);
    for (let i = 0; i < 3; i++) {
      const lit = whole <= 3 - i;
      ctx.fillStyle = "rgba(16,12,38,0.7)";
      ctx.beginPath();
      ctx.arc(W / 2 + (i - 1) * 74, 150, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit ? "#ff4d2e" : "#5a2a34";
      ctx.beginPath();
      ctx.arc(W / 2 + (i - 1) * 74, 150, 23, 0, Math.PI * 2);
      ctx.fill();
      if (lit) {
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.beginPath();
        ctx.arc(W / 2 + (i - 1) * 74 - 7, 142, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (whole >= 1 && whole <= 3) outlinedText(ctx, String(whole), W / 2, 252, 92, "#ffffff");
    outlinedText(ctx, `${state.track.def.name} · ${VIEW.totalLaps} LAPS`, W / 2, 330, 30, "#ffd23f");
    ctx.font = `700 19px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.textAlign = "center";
    ctx.fillText("Hold ↑ to rev · SHIFT + steer to drift · SPACE for items", W / 2, 366);
  }

  if (state.mode === "race" && state.time < 7) {
    ctx.font = `700 16px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.textAlign = "center";
    ctx.fillText("← → steer · ↑ accelerate · ↓ brake · SHIFT drift · SPACE item · P pause", W / 2, H - 18);
  }
  if (muted) {
    ctx.font = `800 14px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.textAlign = "right";
    ctx.fillText("MUTED (M)", W - 28, H - 18);
  }
}

export function menuButtons(menu) {
  const buttons = [];
  TRACKS.forEach((track, i) => {
    buttons.push({ id: `track${i}`, x: 190 + i * 310, y: 356, w: 280, h: 128 });
  });
  DIFFICULTIES.forEach((diff, i) => {
    buttons.push({ id: `diff${i}`, x: 340 + i * 210, y: 506, w: 190, h: 46 });
  });
  buttons.push({ id: "start", x: W / 2 - 170, y: 576, w: 340, h: 66 });
  return buttons;
}

export function drawMenu(ctx, menu, t) {
  ctx.save();
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, "rgba(14,8,36,0.42)");
  shade.addColorStop(0.55, "rgba(14,8,36,0.18)");
  shade.addColorStop(1, "rgba(14,8,36,0.55)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  outlinedText(ctx, "SUNSET", W / 2, 92, 88, "#ffd23f");
  outlinedText(ctx, "SLIPSTREAM", W / 2, 172, 88, "#ffffff");
  outlinedText(ctx, "· CORAL COAST KART CUP ·", W / 2, 232, 27, "#9bf6ff");
  ctx.font = `700 19px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.94)";
  ctx.textAlign = "center";
  ctx.fillText("Eight karts, three laps, one sunset. Drift the bends, raid the crates, cross first.", W / 2, 272);

  // A row of the field under the title
  RACERS.forEach((racer, i) => {
    const bob = Math.sin(t * 3 + i * 1.3) * 3;
    drawKart(ctx, 348 + i * 84, 340 + bob, 86, racer, { number: i + 1, t });
  });

  for (const button of menuButtons(menu)) {
    if (button.id.startsWith("track")) {
      const i = Number(button.id.slice(5));
      const track = TRACKS[i];
      const selected = menu.trackIndex === i;
      panel(ctx, button.x, button.y, button.w, button.h, selected ? 0.82 : 0.58);
      if (selected) {
        ctx.strokeStyle = "#ffd23f";
        ctx.lineWidth = 3.5;
        roundRect(ctx, button.x, button.y, button.w, button.h, 14);
        ctx.stroke();
      }
      const pal = track.palette;
      const grad = ctx.createLinearGradient(button.x, button.y, button.x, button.y + 52);
      grad.addColorStop(0, pal.skyTop);
      grad.addColorStop(0.6, pal.skyMid);
      grad.addColorStop(1, pal.skyLow);
      ctx.fillStyle = grad;
      roundRect(ctx, button.x + 12, button.y + 12, button.w - 24, 44, 9);
      ctx.fill();
      ctx.fillStyle = pal.sun;
      ctx.beginPath();
      ctx.arc(button.x + button.w - 52, button.y + 34, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.nearHill;
      ctx.beginPath();
      ctx.moveTo(button.x + 12, button.y + 56);
      ctx.quadraticCurveTo(button.x + 80, button.y + 30, button.x + 150, button.y + 56);
      ctx.quadraticCurveTo(button.x + 210, button.y + 38, button.x + button.w - 12, button.y + 56);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 21px ${FONT}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(track.name, button.x + 16, button.y + 78);
      ctx.font = `600 15px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillText(track.tagline, button.x + 16, button.y + 104);
    } else if (button.id.startsWith("diff")) {
      const i = Number(button.id.slice(4));
      const selected = menu.difficultyIndex === i;
      panel(ctx, button.x, button.y, button.w, button.h, selected ? 0.85 : 0.55);
      if (selected) {
        ctx.strokeStyle = "#54d8ff";
        ctx.lineWidth = 3;
        roundRect(ctx, button.x, button.y, button.w, button.h, 14);
        ctx.stroke();
      }
      ctx.fillStyle = selected ? "#9bf6ff" : "#ffffff";
      ctx.font = `900 19px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(DIFFICULTIES[i].label, button.x + button.w / 2, button.y + button.h / 2 + 1);
    } else if (button.id === "start") {
      const pulse = 1 + Math.sin(t * 4) * 0.015;
      ctx.save();
      ctx.translate(W / 2, button.y + button.h / 2);
      ctx.scale(pulse, pulse);
      const grad = ctx.createLinearGradient(-170, 0, 170, 0);
      grad.addColorStop(0, "#ff7a45");
      grad.addColorStop(0.5, "#ff4d6d");
      grad.addColorStop(1, "#b83a6b");
      ctx.fillStyle = grad;
      roundRect(ctx, -170, -33, 340, 66, 33);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 2.5;
      roundRect(ctx, -170, -33, 340, 66, 33);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 30px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("START RACE", 0, 2);
      ctx.restore();
    }
  }
  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.textAlign = "center";
  ctx.fillText("← → / A D steer · ↑ accelerate · ↓ brake · SHIFT drift for mini-turbo · SPACE item · mouse steers too", W / 2, H - 24);
  ctx.restore();
}

export function resultsButtons() {
  return [
    { id: "again", x: W / 2 - 330, y: 596, w: 310, h: 58 },
    { id: "menu", x: W / 2 + 20, y: 596, w: 310, h: 58 },
  ];
}

export function drawResults(ctx, state, t) {
  const results = state.results || [];
  const playerRow = results.find((row) => row.isPlayer);
  ctx.save();
  ctx.fillStyle = "rgba(14,8,36,0.45)";
  ctx.fillRect(0, 0, W, H);
  const place = playerRow ? playerRow.place : 8;
  const headline = place === 1 ? "YOU WIN THE CUP!" : place <= 3 ? `PODIUM — P${place}!` : `FINISHED P${place}`;
  outlinedText(ctx, headline, W / 2, 84, 62, place === 1 ? "#ffd23f" : "#ffffff");
  outlinedText(ctx, `${state.track.def.name} · ${formatTime(state.player.finishTime)}${state.player.bestLap ? ` · BEST LAP ${formatTime(state.player.bestLap)}` : ""}`,
    W / 2, 132, 24, "#9bf6ff");

  // Podium karts for the top three
  const podium = [results[1], results[0], results[2]].filter(Boolean);
  const heights = [56, 92, 40];
  podium.forEach((row, i) => {
    const cx = W / 2 + (i - 1) * 190;
    const baseY = 344;
    ctx.fillStyle = i === 1 ? "#ffd23f" : i === 0 ? "#cfd8e6" : "#e0a06b";
    roundRect(ctx, cx - 78, baseY - heights[i] + 58, 156, heights[i], 8);
    ctx.fill();
    outlinedText(ctx, String(row.place), cx, baseY - heights[i] + 58 + heights[i] / 2, 40, "rgba(16,12,38,0.75)");
    drawKart(ctx, cx, baseY - heights[i] + 52, 150, RACERS[row.racerIndex], {
      number: row.racerIndex + 1, boost: row.place === 1, t,
    });
    ctx.font = `900 19px ${FONT}`;
    ctx.fillStyle = row.isPlayer ? "#ffd23f" : "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText(row.name, cx, baseY - heights[i] - 84);
  });

  // Full classification
  const tableX = W / 2 - 330;
  const tableY = 404;
  panel(ctx, tableX, tableY, 660, 178, 0.72);
  results.forEach((row, i) => {
    const col = i < 4 ? 0 : 1;
    const rowInCol = i % 4;
    const x = tableX + 26 + col * 330;
    const y = tableY + 34 + rowInCol * 38;
    if (row.isPlayer) {
      ctx.fillStyle = "rgba(255,207,63,0.2)";
      roundRect(ctx, x - 12, y - 16, 308, 32, 8);
      ctx.fill();
    }
    ctx.fillStyle = RACERS[row.racerIndex].body;
    ctx.beginPath();
    ctx.arc(x + 8, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `${row.isPlayer ? 900 : 700} 19px ${FONT}`;
    ctx.fillStyle = row.isPlayer ? "#ffd23f" : "#ffffff";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`${row.place}. ${row.name}`, x + 26, y + 1);
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.fillText(formatTime(row.time), x + 292, y + 1);
  });

  for (const button of resultsButtons()) {
    const primary = button.id === "again";
    const grad = ctx.createLinearGradient(button.x, 0, button.x + button.w, 0);
    if (primary) { grad.addColorStop(0, "#ff7a45"); grad.addColorStop(1, "#ff4d6d"); }
    else { grad.addColorStop(0, "#2a3a6e"); grad.addColorStop(1, "#3a2a6e"); }
    ctx.fillStyle = grad;
    roundRect(ctx, button.x, button.y, button.w, button.h, 29);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 2;
    roundRect(ctx, button.x, button.y, button.w, button.h, 29);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 24px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(primary ? "RACE AGAIN" : "CHANGE TRACK", button.x + button.w / 2, button.y + button.h / 2 + 1);
  }
  ctx.restore();
}

export function drawPause(ctx) {
  ctx.save();
  ctx.fillStyle = "rgba(14,8,36,0.55)";
  ctx.fillRect(0, 0, W, H);
  outlinedText(ctx, "PAUSED", W / 2, H / 2 - 60, 64, "#ffffff");
  ctx.font = `700 21px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.textAlign = "center";
  ctx.fillText("P or ESC to resume · R resets to the track · M mutes", W / 2, H / 2 + 4);
  ctx.fillText("Drift through bends to charge a mini-turbo; crates favour whoever is behind.", W / 2, H / 2 + 40);
  ctx.restore();
}
