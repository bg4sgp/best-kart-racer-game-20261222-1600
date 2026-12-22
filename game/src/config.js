// Sunset Slipstream — static data: view constants, racers, items, and the three cup tracks.
// Every name, colour and layout here is original to this game.

export const VIEW = {
  width: 1280,
  height: 720,
  segLen: 200,          // world units per road segment
  rumble: 3,            // segments per rumble-strip colour band
  roadWidth: 2150,      // half-width of the asphalt in world units
  cameraHeight: 1180,
  cameraDepth: 0.84,
  drawDistance: 150,    // segments drawn ahead of the camera
  fogDensity: 3.8,
  lanes: 3,
  totalLaps: 3,
  maxSpeed: 12200,      // world units per second at full throttle
};

export const PLAYER_Z = VIEW.cameraHeight * VIEW.cameraDepth;

// The eight-kart field. Index 0 is the player; rivals keep their colours everywhere
// (kart body, standings list, minimap dot, results table).
export const RACERS = [
  { name: "YOU",    body: "#ffcf3f", accent: "#e63b2e", helmet: "#fff3d6", skill: 1.0 },
  { name: "MIRA",   body: "#37c8d9", accent: "#0e5f8a", helmet: "#e8fbff", skill: 0.985 },
  { name: "JUNIPER",body: "#57c256", accent: "#1e6b34", helmet: "#f2ffe9", skill: 0.972 },
  { name: "ORLANDO",body: "#ff7a45", accent: "#8a2be2", helmet: "#ffe9dc", skill: 0.966 },
  { name: "PETRA",  body: "#f26bb5", accent: "#7a1e5c", helmet: "#fff0f8", skill: 0.958 },
  { name: "KOBALT", body: "#4a6cf7", accent: "#ffd23f", helmet: "#e6ecff", skill: 0.95 },
  { name: "WREN",   body: "#b8e62e", accent: "#38600f", helmet: "#fbffe6", skill: 0.942 },
  { name: "TALO",   body: "#9b5de5", accent: "#00f5d4", helmet: "#f3eaff", skill: 0.934 },
];

// Items come out of the floating crates. `weight(position)` shapes the comeback curve:
// leaders mostly draw defence, the back of the pack draws speed and the comet.
export const ITEMS = {
  chili:  { label: "CHILI BOOST",  blurb: "A peppery burst of speed",        color: "#ff4d2e" },
  bubble: { label: "BUBBLE GUARD", blurb: "Blocks one hit, then pops",       color: "#54d8ff" },
  peel:   { label: "PEEL TRAP",    blurb: "Drop it; the next kart spins",    color: "#ffd23f" },
  comet:  { label: "COMET SHELL",  blurb: "Homes in on the kart ahead",      color: "#c77dff" },
  magnet: { label: "SLIP MAGNET",  blurb: "Ride the slipstream, faster",     color: "#2ee6a8" },
};

export function itemWeights(position) {
  // position is 1-based. Returns [itemId, weight] pairs.
  if (position <= 2) return [["peel", 4], ["bubble", 4], ["magnet", 2], ["chili", 1]];
  if (position <= 5) return [["chili", 3], ["bubble", 3], ["peel", 2], ["comet", 2], ["magnet", 2]];
  return [["chili", 5], ["comet", 4], ["magnet", 3], ["bubble", 1]];
}

export const DIFFICULTIES = [
  { id: "cruise", label: "CRUISE", aiSpeed: 0.87,  aiItems: 0.45, note: "A gentle Sunday field" },
  { id: "cup",    label: "CUP",    aiSpeed: 0.925, aiItems: 0.8,  note: "The intended race" },
  { id: "turbo",  label: "TURBO",  aiSpeed: 0.99, aiItems: 1.15, note: "Rivals bite back" },
];

// Track sections: [enter, hold, leave, curve, hill] in segments. Positive curve bends right.
// Each track also carries its own palette so the three races read at a glance.
export const TRACKS = [
  {
    id: "coral",
    name: "CORAL COAST",
    tagline: "Sunset sweepers over the bay",
    scenery: "palm",
    palette: {
      skyTop: "#2b1a5e", skyMid: "#b83a6b", skyLow: "#ff9a56",
      sun: "#ffd97a", farHill: "#5b2a6e", nearHill: "#7a2f5e", sea: "#ff8f6b",
      grassLight: "#cf8552", grassDark: "#c2794a",
      roadLight: "#6b5a73", roadDark: "#63536b",
      rumbleLight: "#fff4e0", rumbleDark: "#e63b2e", lane: "#ffe9c9",
      fog: "#f2825f",
    },
    sections: [
      [25, 25, 25, 0, 0], [30, 30, 30, 2, 12], [25, 25, 25, -3, -8],
      [35, 35, 35, 4, 18], [20, 20, 20, 0, -20], [30, 30, 30, -5, 6],
      [25, 25, 25, 3, 24], [40, 40, 40, -2, -14], [20, 20, 20, 6, 0],
      [30, 30, 30, -4, 10], [25, 25, 25, 0, -6], [35, 35, 35, 5, 16],
      [25, 25, 25, -6, -18], [30, 30, 30, 2, 4], [45, 45, 45, 0, 0],
    ],
  },
  {
    id: "pinewood",
    name: "PINEWOOD RIDGE",
    tagline: "Hairpins through the high pines",
    scenery: "pine",
    palette: {
      skyTop: "#2e7fc2", skyMid: "#7cc4e8", skyLow: "#dff4ff",
      sun: "#fff6c9", farHill: "#3d7a8c", nearHill: "#2e6b4f", sea: "#a8dcf0",
      grassLight: "#58a85a", grassDark: "#4f9c52",
      roadLight: "#5d6066", roadDark: "#55585e",
      rumbleLight: "#ffffff", rumbleDark: "#2e7fc2", lane: "#ffffff",
      fog: "#bfe6f5",
    },
    sections: [
      [25, 25, 25, 0, 10], [20, 20, 20, -6, 20], [20, 20, 20, 6, -6],
      [30, 30, 30, -4, 26], [15, 15, 15, 7, 0], [15, 15, 15, -7, -22],
      [35, 35, 35, 3, 14], [25, 25, 25, -3, -18], [20, 20, 20, 8, 8],
      [30, 30, 30, -5, 22], [25, 25, 25, 4, -26], [40, 40, 40, 0, 0],
      [20, 20, 20, -8, 12], [30, 30, 30, 5, -10], [40, 40, 40, 1, 0],
    ],
  },
  {
    id: "harbor",
    name: "NEON HARBOR",
    tagline: "Midnight straights, dockside lights",
    scenery: "lamp",
    palette: {
      skyTop: "#070b2e", skyMid: "#1b1f5e", skyLow: "#4a2a7a",
      sun: "#f4f1ff", farHill: "#141a4a", nearHill: "#1e2456", sea: "#123a6e",
      grassLight: "#232a52", grassDark: "#1f2549",
      roadLight: "#3a3f5e", roadDark: "#343956",
      rumbleLight: "#00f5d4", rumbleDark: "#f15bb5", lane: "#9bf6ff",
      fog: "#2a2a6e",
    },
    sections: [
      [30, 30, 30, 0, 0], [25, 25, 25, 5, 8], [35, 35, 35, -2, 0],
      [20, 20, 20, -7, 14], [30, 30, 30, 4, -12], [45, 45, 45, 0, 6],
      [20, 20, 20, 8, 0], [25, 25, 25, -6, -16], [30, 30, 30, 3, 18],
      [20, 20, 20, -4, -8], [35, 35, 35, 6, 4], [25, 25, 25, -8, 0],
      [40, 40, 40, 2, -6], [50, 50, 50, 0, 0],
    ],
  },
];
