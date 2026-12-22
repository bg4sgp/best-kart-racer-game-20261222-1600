// Keyboard and mouse input. Keys are tracked as held state; one-shot actions
// (item, pause, confirm) queue up for the main loop to consume once.

const KEYMAP = {
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  ShiftLeft: "drift", ShiftRight: "drift", KeyX: "drift",
  Space: "item", Enter: "confirm", KeyE: "item",
  KeyP: "pause", Escape: "pause",
  KeyR: "reset", KeyM: "mute",
};

export function createInput(canvas) {
  const held = new Set();
  const pressedQueue = [];
  const input = {
    held,
    mouseX: 0.5,        // 0..1 across the canvas, for optional mouse steering
    mouseDown: false,
    click: null,        // {x, y} in canvas pixels, consumed by menus
    mouseSteer: false,  // turns on once the mouse moves during a race
    consume(action) {
      const at = pressedQueue.indexOf(action);
      if (at < 0) return false;
      pressedQueue.splice(at, 1);
      return true;
    },
    clearQueue() { pressedQueue.length = 0; },
  };

  window.addEventListener("keydown", (event) => {
    const action = KEYMAP[event.code];
    if (!action) return;
    if (["left", "right", "up", "down", "item"].includes(action)) event.preventDefault();
    if (!held.has(action)) pressedQueue.push(action);
    held.add(action);
  });
  window.addEventListener("keyup", (event) => {
    const action = KEYMAP[event.code];
    if (action) held.delete(action);
  });
  window.addEventListener("blur", () => held.clear());

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }
  canvas.addEventListener("pointermove", (event) => {
    const point = toCanvas(event);
    input.mouseX = point.x / canvas.width;
    input.mouseY = point.y;
    if (event.pointerType === "mouse") input.mouseSteer = true;
  });
  canvas.addEventListener("pointerdown", (event) => {
    const point = toCanvas(event);
    input.mouseDown = true;
    input.click = point;
    input.mouseX = point.x / canvas.width;
    if (event.pointerType === "touch") held.add("up"); // touch hold = throttle, slide to steer
    pressedQueue.push("confirm");
  });
  window.addEventListener("pointerup", () => {
    input.mouseDown = false;
    held.delete("up");
  });

  return input;
}
