"use strict";

// --- Materials -------------------------------------------------------------

// A cell stores the index of its material in this list. To add a material,
// add an entry; its button is created automatically.
//
//   name       Button label.
//   color      Base color as [red, green, blue].
//   variation  How much the brightness of each particle may differ (optional).
//   density    Particles push aside anything less dense than themselves.
//   spread     Liquids only: how many cells they can flow sideways per step.
//   update     Movement rule, called once per step. Leave out if it never moves.
const MATERIALS = [
  // Empty space must stay first: a cell value of 0 means "empty".
  { name: "Eraser", color: [12, 13, 15], density: 0 },
  { name: "Sand", color: [219, 180, 104], variation: 18, density: 2, update: updatePowder },
  { name: "Water", color: [58, 130, 208], density: 1, spread: 5, update: updateLiquid },
  { name: "Wall", color: [118, 121, 130], density: Infinity },
];

const EMPTY = 0;

// --- Grid ------------------------------------------------------------------

const WIDTH = 200;
const HEIGHT = 150;

// One entry per cell, stored row by row: index = y * WIDTH + x.
const cells = new Uint8Array(WIDTH * HEIGHT); // Material index.
const shades = new Int8Array(WIDTH * HEIGHT); // Brightness offset of the particle.
const moved = new Uint8Array(WIDTH * HEIGHT); // 1 if the particle moved this step.

function isInside(x, y) {
  return x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT;
}

function setCell(x, y, id) {
  const index = y * WIDTH + x;
  const variation = MATERIALS[id].variation || 0;
  cells[index] = id;
  shades[index] = Math.round((Math.random() * 2 - 1) * variation);
}

function clearGrid() {
  cells.fill(EMPTY);
  shades.fill(0);
}

// --- Movement rules --------------------------------------------------------

// A particle can enter a cell holding something lighter, unless that something
// already moved this step (it would be pushed and so move twice).
function canEnter(material, x, y) {
  if (!isInside(x, y)) return false;
  const index = y * WIDTH + x;
  return MATERIALS[cells[index]].density < material.density && !moved[index];
}

// Moves a particle by swapping it with whatever is in the target cell.
function swap(x1, y1, x2, y2) {
  const from = y1 * WIDTH + x1;
  const to = y2 * WIDTH + x2;
  [cells[from], cells[to]] = [cells[to], cells[from]];
  [shades[from], shades[to]] = [shades[to], shades[from]];
  moved[to] = 1;
  moved[from] = cells[from] === EMPTY ? 0 : 1;
}

function randomSide() {
  return Math.random() < 0.5 ? -1 : 1;
}

// Falls straight down, or else diagonally. Returns true if the particle moved.
function updatePowder(x, y, material) {
  if (canEnter(material, x, y + 1)) {
    swap(x, y, x, y + 1);
    return true;
  }
  const side = randomSide();
  for (const dx of [side, -side]) {
    // The cell beside must be open too, so nothing leaks through diagonal walls.
    if (canEnter(material, x + dx, y) && canEnter(material, x + dx, y + 1)) {
      swap(x, y, x + dx, y + 1);
      return true;
    }
  }
  return false;
}

// Falls like a powder, or else flows sideways.
function updateLiquid(x, y, material) {
  if (updatePowder(x, y, material)) return true;

  const side = randomSide();
  for (const dx of [side, -side]) {
    let targetX = x;
    for (let i = 0; i < material.spread; i++) {
      if (!canEnter(material, targetX + dx, y)) break;
      targetX += dx;
      if (canEnter(material, targetX, y + 1)) break; // Stop above a drop.
    }
    if (targetX !== x) {
      swap(x, y, targetX, y);
      return true;
    }
  }
  return false;
}

// --- Simulation step -------------------------------------------------------

function step() {
  moved.fill(0);

  // Bottom to top, so a falling column moves together without gaps.
  for (let y = HEIGHT - 1; y >= 0; y--) {
    // A random scan direction per row avoids a left/right bias.
    const leftToRight = Math.random() < 0.5;
    for (let i = 0; i < WIDTH; i++) {
      const x = leftToRight ? i : WIDTH - 1 - i;
      const index = y * WIDTH + x;
      const material = MATERIALS[cells[index]];
      if (material.update && !moved[index]) material.update(x, y, material);
    }
  }
}

// --- Rendering -------------------------------------------------------------

const canvas = document.getElementById("canvas");
canvas.width = WIDTH;
canvas.height = HEIGHT;
const context = canvas.getContext("2d");
const image = context.createImageData(WIDTH, HEIGHT);

function render() {
  const pixels = image.data; // Clamps values to 0-255 by itself.
  for (let i = 0; i < cells.length; i++) {
    const [red, green, blue] = MATERIALS[cells[i]].color;
    pixels[i * 4] = red + shades[i];
    pixels[i * 4 + 1] = green + shades[i];
    pixels[i * 4 + 2] = blue + shades[i];
    pixels[i * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);
}

// --- Drawing ---------------------------------------------------------------

let selectedMaterial = 1;
let brushSize = 6; // Diameter in cells.
let brush = null; // { pointerId, x, y } while the pointer is down.

// Fills a circle of brushSize cells around (centerX, centerY).
function paint(centerX, centerY) {
  const radius = brushSize / 2;
  const left = centerX - Math.floor(radius);
  const top = centerY - Math.floor(radius);
  for (let row = 0; row < brushSize; row++) {
    for (let column = 0; column < brushSize; column++) {
      const dx = column + 0.5 - radius;
      const dy = row + 0.5 - radius;
      if (dx * dx + dy * dy > radius * radius) continue;

      const x = left + column;
      const y = top + row;
      if (!isInside(x, y)) continue;
      // Leave matching cells alone, so they keep their shade.
      if (cells[y * WIDTH + x] !== selectedMaterial) setCell(x, y, selectedMaterial);
    }
  }
}

// Paints every cell along a line, so fast mouse moves leave no gaps.
function paintLine(x1, y1, x2, y2) {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    paint(Math.round(x1 + (x2 - x1) * t), Math.round(y1 + (y2 - y1) * t));
  }
}

function pointerToCell(event) {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: Math.floor(((event.clientX - bounds.left) / bounds.width) * WIDTH),
    y: Math.floor(((event.clientY - bounds.top) / bounds.height) * HEIGHT),
  };
}

// Pointer events cover mouse, touch and pen.
canvas.addEventListener("pointerdown", (event) => {
  if (brush || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId); // Keep tracking outside the canvas.
  brush = { pointerId: event.pointerId, ...pointerToCell(event) };
  paint(brush.x, brush.y);
});

canvas.addEventListener("pointermove", (event) => {
  if (!brush || event.pointerId !== brush.pointerId) return;
  const { x, y } = pointerToCell(event);
  paintLine(brush.x, brush.y, x, y);
  brush.x = x;
  brush.y = y;
});

// Fires on release and on cancel, because both end the pointer capture.
canvas.addEventListener("lostpointercapture", (event) => {
  if (brush && event.pointerId === brush.pointerId) brush = null;
});

// --- Controls --------------------------------------------------------------

const materialButtons = document.getElementById("materials");
const brushInput = document.getElementById("brush-size");
const brushValue = document.getElementById("brush-value");
const pauseButton = document.getElementById("pause");
const clearButton = document.getElementById("clear");

let paused = false;

function addMaterialButton(id) {
  const button = document.createElement("button");
  const swatch = document.createElement("span");
  button.type = "button";
  swatch.className = "swatch";
  swatch.style.background = `rgb(${MATERIALS[id].color.join(", ")})`;
  button.append(swatch, MATERIALS[id].name);
  button.setAttribute("aria-pressed", id === selectedMaterial);
  button.addEventListener("click", () => {
    selectedMaterial = id;
    for (const other of materialButtons.children) {
      other.setAttribute("aria-pressed", other === button);
    }
  });
  materialButtons.append(button);
}

// The eraser is first in the list, but its button goes last.
for (let id = 1; id < MATERIALS.length; id++) addMaterialButton(id);
addMaterialButton(EMPTY);

function updateBrushSize() {
  brushSize = Number(brushInput.value);
  brushValue.textContent = brushSize;
}
brushInput.addEventListener("input", updateBrushSize);
updateBrushSize(); // Browsers may restore the old slider position on reload.

pauseButton.addEventListener("click", () => {
  paused = !paused;
  pauseButton.textContent = paused ? "Resume" : "Pause";
});

clearButton.addEventListener("click", clearGrid);

// --- Main loop -------------------------------------------------------------

const STEP_TIME = 1000 / 60; // Milliseconds per simulation step.
let lastStep = 0;

function frame(now) {
  requestAnimationFrame(frame);

  // Keep pouring while the pointer is held still.
  if (brush) paint(brush.x, brush.y);

  // At most one step per frame, and about 60 per second on faster screens.
  // The 1 ms tolerance absorbs small timing jitter on 60 Hz screens.
  if (now - lastStep >= STEP_TIME - 1) {
    lastStep = Math.max(lastStep + STEP_TIME, now - STEP_TIME);
    if (!paused) step();
  }

  render();
}

requestAnimationFrame(frame);
