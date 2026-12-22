// Race simulation: player physics (steering, drift, boost, off-road), seven AI
// rivals with rubber-banding and items, crates, pads, peel traps, laps and standings.

import { DIFFICULTIES, ITEMS, PLAYER_Z, RACERS, VIEW, itemWeights } from "./config.js";
import { pickWeighted, clamp, loopGap, range, wrapDistance } from "./rng.js";
import { buildTrack, curveSlowdown, findSegment, overlap } from "./track.js";

const GRID = [6400, 5400, 4400, 3400, 2400, -1100, -2200]; // rival offsets from the player's slot
const GRID_START = -6400; // the whole field lines up behind the start line and gantry
const GRID_LANES = [-0.45, 0.45, -0.45, 0.45, -0.45, 0.45, -0.2];

export function createRace(trackDef, trackIndex, difficultyIndex, rng) {
  const track = buildTrack(trackDef, rng);
  const state = {
    mode: "countdown",
    track,
    trackIndex,
    difficulty: DIFFICULTIES[difficultyIndex],
    difficultyIndex,
    rng,
    time: 0,
    countdown: 3.6,
    lastBeep: 4,
    skyOffset: 0,
    hillOffset: 0,
    message: null,
    banner: null,
    particles: [],
    projectiles: [],
    shake: 0,
    bumpCooldown: 0,
    results: null,
    player: {
      x: 0.45, progress: GRID_START, speed: 0, steerVis: 0,
      item: null, itemRoulette: 0, shield: false,
      boostT: 0, spinT: 0, magnetT: 0, slipstream: false,
      driftDir: 0, driftCharge: 0, driftTier: 0,
      lap: 1, lapStart: 0, bestLap: null, lastLap: null,
      finished: false, finishTime: null, offroad: false,
    },
    rivals: RACERS.slice(1).map((racer, i) => ({
      racerIndex: i + 1,
      name: racer.name,
      progress: GRID_START + GRID[i],
      offset: GRID_LANES[i],
      laneBias: GRID_LANES[i],
      speed: 0,
      spinT: 0,
      shield: false,
      boostT: 0,
      itemTimer: 10 + rng() * 14,
      wobble: rng() * Math.PI * 2,
      finished: false,
      finishTime: null,
      lap: 1,
    })),
  };
  state.position = computePosition(state);
  return state;
}

export function computePosition(state) {
  let position = 1;
  for (const rival of state.rivals) {
    if (rival.progress > state.player.progress) position++;
  }
  return position;
}

export function standings(state) {
  const rows = [
    { name: "YOU", racerIndex: 0, progress: state.player.progress, isPlayer: true, finished: state.player.finished, finishTime: state.player.finishTime },
    ...state.rivals.map((r) => ({
      name: r.name, racerIndex: r.racerIndex, progress: r.progress,
      isPlayer: false, finished: r.finished, finishTime: r.finishTime,
    })),
  ];
  rows.sort((a, b) => b.progress - a.progress);
  return rows;
}

function say(state, text, sub = "", seconds = 2.2) {
  state.message = { text, sub, until: state.time + seconds };
}

function spawnParticles(state, kind, progress, offset, count, colors) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      kind, progress, offset,
      vx: range(state.rng, -0.8, 0.8),
      vy: range(state.rng, 0, 1.4),
      life: range(state.rng, 0.5, 1.2),
      age: 0,
      color: colors[Math.floor(state.rng() * colors.length)],
      size: 0.5 + state.rng(),
    });
  }
  if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
}

function spinKart(state, kart, isPlayer, audio) {
  if (kart.shield) {
    kart.shield = false;
    if (isPlayer) { say(state, "BUBBLE POPPED!", "The guard took the hit", 1.6); audio.pop(); }
    return;
  }
  kart.spinT = 1.0;
  kart.speed *= 0.45;
  kart.boostT = 0;
  if (isPlayer) {
    state.player.driftCharge = 0;
    state.player.driftTier = 0;
    state.shake = 0.5;
    say(state, "SPUN OUT!", "", 1.4);
    audio.spin();
  }
  spawnParticles(state, "stars", kart.progress ?? state.player.progress, kart.offset ?? state.player.x, 10, ["#ffd23f", "#ffffff"]);
}

export function usePlayerItem(state, audio) {
  const player = state.player;
  if (!player.item || player.spinT > 0 || state.mode !== "race") return;
  const item = player.item;
  player.item = null;
  if (item === "chili") {
    player.boostT = Math.max(player.boostT, 2.3);
    say(state, "CHILI BOOST!", "", 1.2);
    audio.boost();
  } else if (item === "bubble") {
    player.shield = true;
    say(state, "BUBBLE GUARD UP", "", 1.2);
    audio.pickup();
  } else if (item === "peel") {
    const seg = findSegment(state.track, player.progress - VIEW.segLen * 2);
    seg.peels.push({ offset: player.x, owner: 0, born: state.time });
    say(state, "PEEL DROPPED", "", 1.0);
    audio.pop();
  } else if (item === "magnet") {
    player.magnetT = 7;
    say(state, "SLIP MAGNET ON", "Tuck in behind a rival", 1.6);
    audio.pickup();
  } else if (item === "comet") {
    const ahead = state.rivals
      .filter((r) => r.progress > player.progress && r.progress - player.progress < 42000)
      .sort((a, b) => a.progress - b.progress)[0];
    if (ahead) {
      state.projectiles.push({ progress: player.progress + 600, offset: player.x, target: ahead, speed: VIEW.maxSpeed * 1.65 });
      say(state, "COMET AWAY!", `Hunting ${ahead.name}`, 1.4);
      audio.comet();
    } else {
      player.boostT = Math.max(player.boostT, 1.2);
      say(state, "NO TARGET — BOOST!", "", 1.2);
      audio.boost();
    }
  }
}

function rivalUseItem(state, rival, audio) {
  const player = state.player;
  const gap = rival.progress - player.progress; // positive: rival ahead of player
  const roll = state.rng();
  if (gap > 1500 && gap < 30000 && roll < 0.3) {
    const seg = findSegment(state.track, rival.progress - VIEW.segLen * 2);
    seg.peels.push({ offset: rival.offset, owner: rival.racerIndex, born: state.time });
  } else if (gap < -2500 && gap > -34000 && roll < 0.3) {
    state.projectiles.push({ progress: rival.progress + 600, offset: rival.offset, target: "player", speed: VIEW.maxSpeed * 1.5, warn: true });
    say(state, "COMET INCOMING!", "Bubble guard or a hard swerve!", 1.8);
    audio.comet();
  } else if (roll < 0.78) {
    rival.boostT = 1.8;
  } else {
    rival.shield = true;
  }
}

function updatePlayer(state, input, dt, audio) {
  const player = state.player;
  const track = state.track;
  const segment = findSegment(track, player.progress + PLAYER_Z);
  const speedPercent = player.speed / VIEW.maxSpeed;
  const dx = dt * 2.15 * Math.min(1, Math.abs(speedPercent) + 0.12);

  let steer = 0;
  if (input.held.has("left")) steer -= 1;
  if (input.held.has("right")) steer += 1;
  if (steer === 0 && input.mouseSteer && state.mode === "race") {
    const dead = 0.06;
    if (input.mouseX < 0.5 - dead) steer = -Math.min(1, (0.5 - dead - input.mouseX) * 3);
    else if (input.mouseX > 0.5 + dead) steer = Math.min(1, (input.mouseX - 0.5 - dead) * 3);
  }
  player.steerVis += (steer - player.steerVis) * Math.min(1, dt * 10);

  const drifting = input.held.has("drift") && steer !== 0 && player.speed > VIEW.maxSpeed * 0.42
    && Math.abs(player.x) <= 1.05 && player.spinT <= 0;
  if (drifting) {
    if (player.driftDir === 0) player.driftDir = Math.sign(steer);
    player.driftCharge += dt * (1 + Math.abs(segment.curve) * 0.12);
    const tier = player.driftCharge >= 1.55 ? 2 : player.driftCharge >= 0.65 ? 1 : 0;
    if (tier > player.driftTier) { player.driftTier = tier; audio.driftReady(tier); }
    player.x += steer * dx * 1.45;
    spawnParticles(state, "smoke", player.progress, player.x, 2, ["#ffffff", "#cfd8ff"]);
    if (player.driftTier >= 1) {
      spawnParticles(state, "sparks", player.progress, player.x,
        2, player.driftTier >= 2 ? ["#ff9a3c", "#ffd23f"] : ["#54d8ff", "#b8f1ff"]);
    }
  } else {
    if (player.driftDir !== 0 && player.driftTier >= 1 && player.spinT <= 0) {
      player.boostT = Math.max(player.boostT, player.driftTier >= 2 ? 1.5 : 0.85);
      say(state, player.driftTier >= 2 ? "ORANGE MINI-TURBO!" : "MINI-TURBO!", "", 1.1);
      audio.boost();
    }
    player.driftDir = 0;
    player.driftCharge = 0;
    player.driftTier = 0;
    if (player.spinT <= 0) player.x += steer * dx;
  }
  // Centrifugal push throws the kart wide on bends; the racing line fights it.
  player.x -= dx * speedPercent * segment.curve * 0.31;
  player.x = clamp(player.x, -2.35, 2.35);
  player.offroad = Math.abs(player.x) > 1;

  // Slipstream: tucked behind a rival, the magnet (or plain drafting) pulls you along.
  player.slipstream = false;
  for (const rival of state.rivals) {
    const gap = rival.progress - player.progress;
    if (gap > 500 && gap < (player.magnetT > 0 ? 11000 : 5200) && Math.abs(rival.offset - player.x) < 0.55) {
      player.slipstream = true;
      break;
    }
  }

  const boosting = player.boostT > 0;
  let topSpeed = VIEW.maxSpeed * (boosting ? 1.34 : player.slipstream ? (player.magnetT > 0 ? 1.16 : 1.07) : 1);
  if (player.offroad && !boosting) topSpeed = Math.min(topSpeed, VIEW.maxSpeed * 0.42);

  if (player.spinT > 0) {
    player.spinT -= dt;
    player.speed = Math.max(0, player.speed - VIEW.maxSpeed * 0.9 * dt);
  } else if (input.held.has("up") || input.mouseDown) {
    player.speed += (VIEW.maxSpeed / (boosting ? 2.2 : 3.6)) * dt;
  } else if (input.held.has("down")) {
    player.speed -= (player.speed > 400 ? VIEW.maxSpeed / 1.6 : VIEW.maxSpeed / 5) * dt;
  } else {
    player.speed -= (VIEW.maxSpeed / 7) * dt;
  }
  if (player.offroad && player.speed > VIEW.maxSpeed * 0.42 && !boosting) {
    player.speed -= (VIEW.maxSpeed / 1.9) * dt;
    state.shake = Math.max(state.shake, 0.16);
    spawnParticles(state, "dust", player.progress, player.x, 1, ["#e8c9a0", "#c9a06b"]);
  }
  player.speed = clamp(player.speed, -VIEW.maxSpeed * 0.16, topSpeed);
  if (player.boostT > 0) {
    player.boostT -= dt;
    spawnParticles(state, "flame", player.progress - 300, player.x, 2, ["#ff9a3c", "#ff4d2e", "#ffd23f"]);
  }
  if (player.magnetT > 0) player.magnetT -= dt;
  if (player.itemRoulette > 0) player.itemRoulette -= dt;

  player.progress += player.speed * dt;
  state.skyOffset += segment.curve * speedPercent * dt * 0.0016;
  state.hillOffset += segment.curve * speedPercent * dt * 0.0009;

  // Crates, pads and peels on the segment under the kart.
  const here = findSegment(track, player.progress + PLAYER_Z * 0.4);
  for (const crate of here.crates) {
    if (!crate.taken && !player.item && player.itemRoulette <= 0 && overlap(player.x, 0.62, crate.offset, 0.5)) {
      crate.taken = true;
      crate.respawnAt = state.time + 9;
      player.item = pickWeighted(state.rng, itemWeights(state.position));
      player.itemRoulette = 0.55;
      say(state, ITEMS[player.item].label, ITEMS[player.item].blurb, 1.8);
      audio.pickup();
      spawnParticles(state, "stars", player.progress + 800, crate.offset, 8, ["#ffd23f", "#ffffff", "#54d8ff"]);
    }
  }
  for (const pad of here.pads) {
    if (overlap(player.x, 0.7, pad.offset, 0.85) && player.speed > VIEW.maxSpeed * 0.3) {
      if (player.boostT < 0.9) { say(state, "BOOST PAD!", "", 0.9); audio.boost(); }
      player.boostT = Math.max(player.boostT, 1.15);
    }
  }
  for (let i = here.peels.length - 1; i >= 0; i--) {
    const peel = here.peels[i];
    const ownFresh = peel.owner === 0 && state.time - peel.born < 2.5;
    if (!ownFresh && player.spinT <= 0 && overlap(player.x, 0.55, peel.offset, 0.42)) {
      here.peels.splice(i, 1);
      spinKart(state, player, true, audio);
    }
  }

  // Kart-to-kart bumps: a nudge, a little speed traded, never a full stop.
  if (state.bumpCooldown > 0) state.bumpCooldown -= dt;
  for (const rival of state.rivals) {
    const gap = rival.progress - player.progress;
    if (Math.abs(gap) < 620 && Math.abs(rival.offset - player.x) < 0.52 && player.spinT <= 0) {
      const push = player.x <= rival.offset ? -1 : 1;
      player.x += push * dt * 1.5;
      rival.offset -= push * dt * 0.7;
      if (gap > 0 && player.speed > rival.speed) player.speed = Math.max(rival.speed, player.speed - VIEW.maxSpeed * 0.35 * dt * 4);
      if (state.bumpCooldown <= 0) { audio.bump(); state.bumpCooldown = 0.45; state.shake = Math.max(state.shake, 0.22); }
    }
  }

  // Lap bookkeeping.
  const lapNow = Math.floor(Math.max(0, player.progress) / track.length) + 1;
  if (lapNow > player.lap && !player.finished) {
    const lapTime = state.time - player.lapStart;
    player.lastLap = lapTime;
    if (player.bestLap === null || lapTime < player.bestLap) player.bestLap = lapTime;
    player.lapStart = state.time;
    player.lap = lapNow;
    if (lapNow > VIEW.totalLaps) finishRace(state, audio);
    else if (lapNow === VIEW.totalLaps) { say(state, "FINAL LAP!", "Bring it home", 2.4); audio.lap(); }
    else { say(state, `LAP ${lapNow}`, `Last lap ${formatTime(lapTime)}`, 2.2); audio.lap(); }
  }
}

function updateRival(state, rival, dt, audio) {
  const track = state.track;
  const segment = findSegment(track, rival.progress + PLAYER_Z);
  const racer = RACERS[rival.racerIndex];
  let target = VIEW.maxSpeed * racer.skill * state.difficulty.aiSpeed * curveSlowdown(segment.curve);
  // Rubber-banding keeps the pack honest without teleporting anyone.
  const gapToPlayer = rival.progress - state.player.progress;
  if (gapToPlayer > 26000) target *= 0.94;
  else if (gapToPlayer < -26000) target *= 1.04;
  if (rival.boostT > 0) { target *= 1.3; rival.boostT -= dt; }
  if (rival.spinT > 0) { rival.spinT -= dt; target = 0; }
  const accel = rival.speed < target ? VIEW.maxSpeed / 4.6 : VIEW.maxSpeed / 2.2;
  rival.speed += clamp(target - rival.speed, -accel * dt, accel * dt);
  rival.progress += rival.speed * dt;

  // Lane choice: hug the inside of bends, wander a little, dodge peels.
  let lane = clamp(-segment.curve * 0.085 + rival.laneBias * 0.55, -0.78, 0.78);
  lane += Math.sin(state.time * 0.35 + rival.wobble) * 0.16;
  const ahead = findSegment(track, rival.progress + VIEW.segLen * 7);
  for (const peel of ahead.peels) {
    if (Math.abs(peel.offset - rival.offset) < 0.5) lane = peel.offset > 0 ? -0.7 : 0.7;
  }
  rival.offset += clamp(lane - rival.offset, -dt * 0.85, dt * 0.85);

  const here = findSegment(track, rival.progress);
  for (let i = here.peels.length - 1; i >= 0; i--) {
    const peel = here.peels[i];
    const ownFresh = peel.owner === rival.racerIndex && state.time - peel.born < 2.5;
    if (!ownFresh && rival.spinT <= 0 && overlap(rival.offset, 0.55, peel.offset, 0.42)) {
      here.peels.splice(i, 1);
      spinKart(state, rival, false, audio);
      if (Math.abs(gapToPlayer) < 16000) say(state, `${rival.name} SPUN!`, "", 1.3);
    }
  }
  for (const crate of here.crates) {
    if (!crate.taken && overlap(rival.offset, 0.6, crate.offset, 0.5) && state.rng() < 0.5) {
      crate.taken = true;
      crate.respawnAt = state.time + 9;
      rival.itemTimer = Math.min(rival.itemTimer, 1.2 + state.rng() * 2);
    }
  }
  rival.itemTimer -= dt * state.difficulty.aiItems;
  if (rival.itemTimer <= 0 && state.mode === "race" && rival.spinT <= 0) {
    rival.itemTimer = 11 + state.rng() * 15;
    rivalUseItem(state, rival, audio);
  }
  const lapNow = Math.floor(Math.max(0, rival.progress) / track.length) + 1;
  if (lapNow > VIEW.totalLaps && !rival.finished) {
    rival.finished = true;
    rival.finishTime = state.time;
  }
  rival.lap = Math.min(lapNow, VIEW.totalLaps);
}

function updateProjectiles(state, dt, audio) {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const shot = state.projectiles[i];
    const targetProgress = shot.target === "player" ? state.player.progress : shot.target.progress;
    const targetOffset = shot.target === "player" ? state.player.x : shot.target.offset;
    shot.progress += shot.speed * dt;
    shot.offset += clamp(targetOffset - shot.offset, -dt * 2.4, dt * 2.4);
    spawnParticles(state, "sparks", shot.progress, shot.offset, 1, ["#c77dff", "#ffffff"]);
    if (shot.progress >= targetProgress - 200) {
      state.projectiles.splice(i, 1);
      if (shot.target === "player") {
        if (Math.abs(shot.offset - state.player.x) < 0.85) spinKart(state, state.player, true, audio);
        else say(state, "COMET MISSED!", "Nice swerve", 1.3);
      } else {
        spinKart(state, shot.target, false, audio);
        say(state, `${shot.target.name} GOT COMETED!`, "", 1.6);
        audio.pop();
      }
    } else if (shot.progress > targetProgress + 60000) {
      state.projectiles.splice(i, 1);
    }
  }
}

function finishRace(state, audio) {
  const player = state.player;
  player.finished = true;
  player.finishTime = state.time;
  state.mode = "results";
  const total = VIEW.totalLaps * state.track.length;
  state.results = standings(state).map((row, i) => ({
    ...row,
    place: i + 1,
    time: row.finishTime ?? state.time + Math.max(0, total - row.progress) / (VIEW.maxSpeed * 0.92),
    projected: row.finishTime === null,
  }));
  state.resultsAt = state.time;
  audio.fanfare();
  audio.engineOff();
  for (let i = 0; i < 130; i++) {
    state.particles.push({
      kind: "confetti", progress: player.progress, offset: (state.rng() - 0.5) * 2,
      vx: (state.rng() - 0.5) * 2, vy: 1 + state.rng() * 2,
      life: 2.4 + state.rng() * 1.6, age: -state.rng() * 0.8,
      color: ["#ffcf3f", "#37c8d9", "#f26bb5", "#57c256", "#ffffff"][i % 5],
      size: 0.6 + state.rng(),
    });
  }
}

export function updateRace(state, input, dt, audio) {
  // Crate respawns tick in every mode so the grid shot never shows a dead row.
  for (const seg of state.track.segments) {
    for (const crate of seg.crates) {
      if (crate.taken && state.time >= crate.respawnAt) crate.taken = false;
    }
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.age += dt;
    if (p.age > p.life) state.particles.splice(i, 1);
  }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.4);

  if (state.mode === "countdown") {
    state.countdown -= dt;
    const whole = Math.ceil(state.countdown);
    if (whole !== state.lastBeep && whole >= 0 && whole <= 3) {
      state.lastBeep = whole;
      audio.beep(whole === 0);
    }
    if (state.countdown <= 0) {
      state.mode = "race";
      state.time = 0;
      state.player.lapStart = 0;
      say(state, "GO!", "", 1.1);
    }
    return;
  }
  if (state.mode !== "race" && state.mode !== "results") return;

  state.time += dt;
  if (state.mode === "results") {
    // The field cruises home behind the podium; the player kart auto-drives.
    const auto = { held: new Set(["up"]), mouseSteer: false, mouseDown: false };
    const seg = findSegment(state.track, state.player.progress + PLAYER_Z);
    if (seg.curve > 1.5) auto.held.add("right");
    if (seg.curve < -1.5) auto.held.add("left");
    updatePlayerCruise(state, dt);
    for (const rival of state.rivals) updateRival(state, rival, dt, audio);
    return;
  }

  updatePlayer(state, input, dt, audio);
  for (const rival of state.rivals) updateRival(state, rival, dt, audio);
  updateProjectiles(state, dt, audio);
  const before = state.position;
  state.position = computePosition(state);
  if (state.position < before && state.time > 4) {
    state.banner = { text: `P${state.position}`, until: state.time + 1.2 };
  }
}

function updatePlayerCruise(state, dt) {
  const player = state.player;
  const segment = findSegment(state.track, player.progress + PLAYER_Z);
  player.speed += clamp(VIEW.maxSpeed * 0.55 - player.speed, -dt * 3000, dt * 2200);
  player.x += clamp(-segment.curve * 0.06 - player.x, -dt * 0.8, dt * 0.8);
  player.progress += player.speed * dt;
  state.skyOffset += segment.curve * 0.5 * dt * 0.0016;
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) return "--:--.-";
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

export { wrapDistance, loopGap };
