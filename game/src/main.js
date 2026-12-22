// Sunset Slipstream entry point: owns the app state machine (menu, countdown,
// race, pause, results), the frame loop, and deterministic screenshot scenes.

import { TRACKS, VIEW } from "./config.js";
import { createAudio } from "./audio.js";
import { createInput } from "./input.js";
import { computePosition, createRace, updateRace, usePlayerItem } from "./race.js";
import { makeRng } from "./rng.js";
import { drawWorld } from "./render.js";
import { drawHud, drawMenu, drawPause, drawResults, menuButtons, resultsButtons } from "./hud.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const input = createInput(canvas);
const audio = createAudio();

const app = {
  screen: "menu", // menu | race | results (race state carries countdown/race/results)
  menu: { trackIndex: 0, difficultyIndex: 1 },
  state: null,
  paused: false,
  shot: null,
  shotTime: 12.34,
};

function demoState(trackIndex) {
  // The menu backdrop: the field cruising the selected track behind the title.
  const state = createRace(TRACKS[trackIndex], trackIndex, app.menu.difficultyIndex, makeRng(1234 + trackIndex));
  state.mode = "race";
  state.time = 30;
  state.player.progress = state.track.length * 0.32;
  state.player.speed = VIEW.maxSpeed * 0.82;
  state.player.x = 0.1;
  state.hidePlayerKart = true; // menu backdrop: rivals cruise ahead, no giant kart
  return state;
}

function startRace() {
  const seed = (Date.now() % 2147483647) >>> 0;
  app.state = createRace(
    TRACKS[app.menu.trackIndex], app.menu.trackIndex, app.menu.difficultyIndex, makeRng(seed));
  app.screen = "race";
  app.paused = false;
  input.clearQueue();
  audio.unlock();
}

function toMenu() {
  app.screen = "menu";
  app.state = demoState(app.menu.trackIndex);
  app.paused = false;
  audio.engineOff();
  input.clearQueue();
}

function hitButton(buttons, click) {
  if (!click) return null;
  return buttons.find((b) => click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) || null;
}

function updateMenu(dt, t) {
  const state = app.state;
  state.time += dt;
  state.player.progress += state.player.speed * dt;
  const segCurve = state.track.segments[
    Math.floor(state.player.progress / VIEW.segLen) % state.track.segments.length].curve;
  state.player.x += Math.max(-dt * 0.7, Math.min(dt * 0.7, -segCurve * 0.07 - state.player.x));
  state.skyOffset += segCurve * 0.8 * dt * 0.0016;
  state.hillOffset += segCurve * 0.8 * dt * 0.0009;
  const offsets = [16800, 14800, 13000, 11300, 9700, 8200, 6800];
  state.rivals.forEach((rival, i) => {
    rival.progress = state.player.progress + offsets[i] + Math.sin(t * 0.7 + i * 2) * 160;
    rival.offset = rival.laneBias + Math.sin(t * 0.9 + i * 1.7) * 0.14;
    rival.speed = state.player.speed;
  });
  state.position = computePosition(state);

  if (input.consume("left")) { app.menu.trackIndex = (app.menu.trackIndex + TRACKS.length - 1) % TRACKS.length; app.state = demoState(app.menu.trackIndex); audio.click(); }
  if (input.consume("right")) { app.menu.trackIndex = (app.menu.trackIndex + 1) % TRACKS.length; app.state = demoState(app.menu.trackIndex); audio.click(); }
  const button = hitButton(menuButtons(app.menu), input.click);
  if (button) {
    input.click = null;
    audio.unlock();
    audio.click();
    if (button.id.startsWith("track")) {
      app.menu.trackIndex = Number(button.id.slice(5));
      app.state = demoState(app.menu.trackIndex);
    } else if (button.id.startsWith("diff")) {
      app.menu.difficultyIndex = Number(button.id.slice(4));
    } else if (button.id === "start") {
      startRace();
      return;
    }
  }
  if (input.consume("confirm")) startRace();
}

function updateApp(dt, t) {
  if (input.consume("mute")) audio.toggleMute();
  if (app.screen === "menu") {
    updateMenu(dt, t);
    audio.music(dt, true);
    return;
  }
  const state = app.state;
  if (input.consume("pause") && state.mode === "race") {
    app.paused = !app.paused;
    if (app.paused) audio.engineOff();
  }
  if (app.paused) return;

  if (state.mode === "race") {
    if (input.consume("item")) usePlayerItem(state, audio);
    if (input.consume("reset")) {
      state.player.x = 0;
      state.player.speed *= 0.35;
      state.player.spinT = 0;
      state.message = { text: "BACK ON TRACK", sub: "", until: state.time + 1.1 };
    }
  }
  updateRace(state, input, dt, audio);
  if (state.mode === "race" || state.mode === "countdown") {
    audio.engine(Math.abs(state.player.speed) / VIEW.maxSpeed, state.player.boostT > 0);
    audio.music(dt, state.mode === "race");
  }
  if (state.mode === "results") {
    app.screen = "results";
    const button = hitButton(resultsButtons(), input.click);
    if (button) {
      input.click = null;
      audio.click();
      if (button.id === "again") startRace();
      else toMenu();
      return;
    }
    if (input.consume("confirm")) startRace();
    if (input.consume("pause")) toMenu();
  }
  input.click = null;
}

function draw(t) {
  const state = app.state;
  drawWorld(ctx, state, t);
  if (app.screen === "menu") {
    drawMenu(ctx, app.menu, t);
  } else if (state.mode === "results") {
    drawResults(ctx, state, t);
  } else {
    drawHud(ctx, state, t, audio.muted);
    if (app.paused) drawPause(ctx);
  }
}

// ---- Deterministic screenshot scenes (?shot=race|grid|drift|finish|menu&seed=n) ----
// Each scene arranges a real race state and freezes it, so screenshots are honest
// renders of the game's own code, identical on every capture.

function placeRivals(state, gaps) {
  state.rivals.forEach((rival, i) => {
    rival.progress = state.player.progress + gaps[i];
    rival.speed = VIEW.maxSpeed * 0.94;
  });
  state.position = computePosition(state);
}

function shotRace(seed) {
  const state = createRace(TRACKS[0], 0, 1, makeRng(seed));
  // Park the player just before a crate row on lap 2, two rivals in reach.
  const crateSeg = state.track.segments.find((seg) => seg.crates.length > 0 && seg.index > 150);
  state.mode = "race";
  state.time = 74.2;
  state.player.progress = state.track.length + crateSeg.index * VIEW.segLen - 8200;
  state.player.lap = 2;
  state.player.lapStart = 37.4;
  state.player.bestLap = 36.8;
  state.player.x = 0.16;
  state.player.steerVis = 0.35;
  state.player.speed = VIEW.maxSpeed * 0.97;
  state.player.item = "chili";
  state.message = { text: "LAP 2", sub: "Last lap 0:36.8", until: 99 };
  placeRivals(state, [4600, 9200, -2600, -5400, -8300, -11900, -15600]);
  state.rivals[0].offset = -0.42;
  state.rivals[1].offset = 0.38;
  return state;
}

function shotGrid(seed) {
  const state = createRace(TRACKS[0], 0, 1, makeRng(seed));
  state.mode = "countdown";
  state.countdown = 2.45;
  state.time = 0;
  return state;
}

function shotDrift(seed) {
  const state = createRace(TRACKS[2], 2, 1, makeRng(seed));
  state.mode = "race";
  state.time = 141.6;
  state.player.progress = state.track.length * 2 + state.track.length * 0.44;
  state.player.lap = 3;
  state.player.lapStart = 104.2;
  state.player.bestLap = 35.9;
  state.player.x = -0.34;
  state.player.steerVis = -0.9;
  state.player.speed = VIEW.maxSpeed * 1.01;
  state.player.driftDir = -1;
  state.player.driftCharge = 1.72;
  state.player.driftTier = 2;
  state.player.shield = true;
  state.player.item = "comet";
  state.message = { text: "FINAL LAP!", sub: "Bring it home", until: 999 };
  placeRivals(state, [4300, -3100, -6800, -10200, -14100, -18300, -22600]);
  state.rivals[0].offset = 0.3;
  // A peel trap waiting on the racing line ahead.
  const peelSeg = state.track.segments[
    (Math.floor(state.player.progress / VIEW.segLen) + 26) % state.track.segments.length];
  peelSeg.peels.push({ offset: 0.42, owner: 1, born: 0 });
  const rng = makeRng(seed + 7);
  for (let i = 0; i < 46; i++) {
    state.particles.push({
      kind: i % 3 ? "smoke" : "sparks",
      progress: state.player.progress - rng() * 2600,
      offset: state.player.x + (rng() - 0.5) * 0.9,
      vx: (rng() - 0.5) * 1.4, vy: rng() * 1.2,
      life: 1.1, age: rng() * 0.75,
      color: i % 3 ? "#e8ecff" : "#ff9a3c",
      size: 0.7 + rng(),
    });
  }
  return state;
}

function shotFinish(seed) {
  const state = createRace(TRACKS[0], 0, 1, makeRng(seed));
  state.mode = "race";
  state.time = 112.4;
  state.player.lap = 3;
  state.player.lapStart = 75.1;
  state.player.bestLap = 36.8;
  state.player.progress = VIEW.totalLaps * state.track.length - 120;
  state.player.speed = VIEW.maxSpeed * 0.96;
  state.player.x = 0.05;
  placeRivals(state, [-6800, -12400, -18900, -25300, -31800, -39200, -46100]);
  // Step the real simulation across the line so results and confetti are genuine.
  const idle = { held: new Set(["up"]), mouseSteer: false, mouseDown: false };
  const silent = new Proxy({}, { get: () => () => {} });
  for (let i = 0; i < 70; i++) updateRace(state, idle, 1 / 60, silent);
  return state;
}

function setupShot(name, seed) {
  app.shot = name;
  if (name === "menu") {
    app.screen = "menu";
    app.state = demoState(0);
    updateMenu(0.016, app.shotTime);
  } else if (name === "grid") {
    app.screen = "race";
    app.state = shotGrid(seed);
  } else if (name === "drift") {
    app.screen = "race";
    app.state = shotDrift(seed);
  } else if (name === "finish") {
    app.screen = "results";
    app.state = shotFinish(seed);
  } else {
    app.screen = "race";
    app.state = shotRace(seed);
  }
}

const params = new URLSearchParams(window.location.search);
if (params.has("shot")) {
  setupShot(params.get("shot"), Number(params.get("seed") || 1));
} else {
  app.state = demoState(0);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (app.shot) {
    draw(app.shotTime);
  } else {
    updateApp(dt, now / 1000);
    draw(now / 1000);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
