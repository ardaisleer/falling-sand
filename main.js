"use strict";

// --- Materials -------------------------------------------------------------

// A cell stores the index of its material in this list. To add a material,
// add an entry at the end; its button is created automatically.
//
//   name     Button label.
//   colors   Two colors to blend between, as [red, green, blue].
//            Grains and solids: each particle gets its own random blend.
//            Liquids: the first is near the surface, the second deep down.
//            Leave out to use the selected palette instead.
//   density  Particles push aside anything less dense than themselves.
//   glow     true makes particles shine while they fall and cool down later.
//   light    How much light it gives off, for example 1.
//   stone    true draws the material as smooth, dark rock in a mix of its colors.
//   wood     true draws the material as wood that can char and glow.
//   liquid   true draws the material as one smooth body with moving light.
//   spray    Brush output. Leave out to draw a solid shape instead.
//   splash   Chance (0 to 1) that a particle bounces after a hard landing.
//   spread   Liquids only: how far they can flow sideways per step.
//   flow     Liquids only: below 1 for thick, slow ones.
//   molten   Liquids only: true draws it glowing, with a dark crust.
//   air      Fire, steam and smoke: soft puffs that float above the grid and never
//            block anything. Speeds are in units per step and sizes in units.
//   lifetime Seconds until it ends, see REACTIONS.
//   hidden   true for materials without a button.
//   update   Movement rule, called once per step. Leave out if it never moves.
const MATERIALS = [
  // Empty space must stay first: a cell value of 0 means "empty".
  { name: "Eraser", colors: [[12, 14, 22], [12, 14, 22]], density: 0 },
  { name: "Sand", density: 2, glow: true, spray: 0.7, splash: 0.2, update: updatePowder },
  {
    name: "Water",
    colors: [[72, 216, 214], [12, 82, 178]],
    density: 1,
    liquid: true,
    spray: 1.6,
    splash: 0.1,
    spread: 12,
    update: updateLiquid,
  },
  { name: "Wall", colors: [[46, 47, 53], [96, 93, 91]], density: Infinity, stone: true },
  {
    name: "Lava",
    colors: [[255, 178, 46], [226, 62, 10]],
    density: 1.5,
    liquid: true,
    molten: true,
    light: 1.5,
    spray: 1.1,
    splash: 0,
    spread: 3,
    flow: 0.16,
    update: updateLiquid,
  },
  { name: "Wood", colors: [[74, 45, 27], [150, 101, 60]], density: Infinity, wood: true },
  {
    name: "Fire",
    colors: [[255, 196, 70], [255, 92, 18]],
    density: 0.1,
    light: 0.03,
    spray: 0.24,
    lifetime: 1,
    air: { limit: 1500, speed: 0.8, sway: 0.09, size: [15, 8], strength: 0.12 },
  },
  // These have no button. They only appear through reactions.
  { name: "Embers", colors: [[255, 120, 30], [190, 40, 10]], density: Infinity, wood: true, light: 0.9, lifetime: 7, hidden: true },
  { name: "Wet Wood", colors: [[74, 45, 27], [150, 101, 60]], density: Infinity, wood: true, lifetime: 10, hidden: true },
  {
    name: "Steam",
    colors: [[214, 226, 232], [176, 192, 204]],
    density: 0.1,
    lifetime: 3.6,
    hidden: true,
    air: { limit: 420, speed: 0.42, sway: 0.2, size: [9, 34], strength: 0.075 },
  },
  {
    name: "Smoke",
    colors: [[92, 92, 98], [60, 60, 66]],
    density: 0.1,
    lifetime: 2.2,
    hidden: true,
    air: { limit: 170, speed: 0.5, sway: 0.24, size: [7, 26], strength: 0.075 },
  },
];

// --- Reactions -------------------------------------------------------------

// Everything that materials do to each other. To add a reaction, add an entry:
//
//   when       The material that reacts. It is the one that is checked in every step.
//   meets      What it has to touch. Leave out for changes that need nothing else.
//   chance     How likely it is in each step (0 to 1).
//   turnsInto  What it becomes. Leave out if it stays as it is.
//   otherInto  What the other material becomes. Leave out if it stays as it is.
//   adds       Something that appears between them.
//   reach      Also works at this distance, in units.
//   area       Changes everything of its kind within this distance, in units.
//   ends       true: only after its lifetime is over.
//   cools      Instead of a chance: about how many seconds it takes at the surface. It gets
//              darker and thicker first. "reach" is how deep this goes at most.
//   sizzles    true: bubbles, tiny sparks and a warm light appear where they meet.
const NOTHING = "Eraser"; // Empty space.
const REACTIONS = [
  // Lava slowly cools down to stone in water, and the water boils where it is hot.
  { when: "Lava", meets: "Water", cools: 1.2, reach: 4.5, turnsInto: "Wall" },
  { when: "Lava", meets: "Water", chance: 0.014, otherInto: "Steam", sizzles: true },
  { when: "Lava", meets: "Wood", chance: 0.03, otherInto: "Embers" },

  // Wood catches fire, glows and burns away from the outside.
  { when: "Fire", meets: "Wood", chance: 0.05, reach: 3, otherInto: "Embers" },
  { when: "Embers", meets: "Wood", chance: 0.06, reach: 3, otherInto: "Embers" },
  { when: "Embers", meets: NOTHING, chance: 0.026, adds: "Fire" },
  { when: "Embers", meets: NOTHING, chance: 0.0006, adds: "Smoke" },
  { when: "Embers", meets: NOTHING, chance: 0.05, ends: true, turnsInto: NOTHING },
  { when: "Embers", chance: 0.003, ends: true, turnsInto: NOTHING },

  // Water puts out fire.
  { when: "Fire", meets: "Water", chance: 0.5, turnsInto: "Steam" },
  { when: "Embers", meets: "Water", chance: 0.2, area: 3, turnsInto: "Wet Wood", otherInto: "Steam" },
  { when: "Embers", meets: "Wet Wood", chance: 0.2, reach: 3, turnsInto: "Wet Wood" },
  { when: "Wet Wood", chance: 0.1, ends: true, turnsInto: "Wood" },

  // How puffs end.
  { when: "Fire", chance: 0.16, ends: true, turnsInto: "Smoke" },
  { when: "Steam", chance: 0.2, ends: true, turnsInto: "Water" },
];

const EMPTY = 0;
const SAND = 1;
const findMaterial = (name) => MATERIALS.findIndex((material) => material.name === name);
const FIRE = findMaterial("Fire");
const EMBERS = findMaterial("Embers");
const LAVA = findMaterial("Lava");
const WATER = findMaterial("Water");
const STEAM = findMaterial("Steam");

// Typed copies of the properties that are read for every cell.
const DENSITY = Float32Array.from(MATERIALS, (material) => material.density);
const IS_FIXED = Uint8Array.from(MATERIALS, (material) => (material.update ? 0 : 1));
const IS_LIQUID = Uint8Array.from(MATERIALS, (material) => (material.liquid ? 1 : 0));
const IS_GRAIN = Uint8Array.from(MATERIALS, (material) => (material.update && !material.liquid ? 1 : 0));
const IS_STONE = Uint8Array.from(MATERIALS, (material) => (material.stone ? 1 : 0));
const IS_GLOWING = Uint8Array.from(MATERIALS, (material) => (material.glow ? 1 : 0));
const IS_MOLTEN = Uint8Array.from(MATERIALS, (material) => (material.molten ? 1 : 0));
const IS_WOOD = Uint8Array.from(MATERIALS, (material) => (material.wood ? 1 : 0));
const LIGHT = Float32Array.from(MATERIALS, (material) => material.light ?? 0);
const FLOW = Float32Array.from(MATERIALS, (material) => material.flow ?? 1);

// --- Palettes --------------------------------------------------------------

// Poured sand moves slowly through these colors and back again. To add a
// palette, add an entry; its button is created automatically. Blue is reserved
// for water, so the colors go from green over yellow, orange and pink to purple.
const NEON_GREEN = [57, 255, 20];
const ELECTRIC_YELLOW = [240, 255, 0];
const NEON_ORANGE = [255, 106, 0];
const HOT_PINK = [255, 16, 140];
const ULTRAVIOLET = [172, 20, 255];

const PALETTES = [
  {
    name: "Neon Mix",
    colors: [NEON_GREEN, ELECTRIC_YELLOW, NEON_ORANGE, HOT_PINK, ULTRAVIOLET],
  },
  { name: "Neon Green", colors: [[0, 255, 70], NEON_GREEN, [130, 255, 0]] },
  { name: "Hot Pink", colors: [[255, 0, 100], HOT_PINK, [255, 20, 190]] },
  { name: "Electric Yellow", colors: [[205, 255, 0], ELECTRIC_YELLOW, [255, 225, 0]] },
  { name: "Neon Orange", colors: [[255, 70, 0], NEON_ORANGE, [255, 145, 0]] },
  { name: "Ultraviolet", colors: [[150, 0, 255], ULTRAVIOLET, [212, 0, 255]] },
  {
    name: "Aurora",
    colors: [[24, 200, 110], [70, 235, 140], [170, 240, 130], [245, 140, 190], [176, 84, 235]],
  },
  {
    name: "Sunset",
    colors: [[255, 198, 112], [255, 150, 88], [246, 102, 104], [208, 78, 144], [150, 70, 180]],
  },
  {
    name: "Candy",
    colors: [[160, 238, 190], [255, 240, 176], [255, 198, 150], [255, 158, 200], [218, 160, 255]],
  },
  {
    name: "Classic Sand",
    colors: [[250, 222, 164], [230, 184, 116], [208, 150, 88], [178, 116, 72]],
  },
];

function mix(from, to, amount) {
  return from + (to - from) * amount;
}

// All colors are calculated once: a row of 256 colors for each material,
// followed by a row for each palette. Particles store an index in this table.
const COLORS_PER_ROW = 256;
const colorTable = new Uint8Array((MATERIALS.length + PALETTES.length) * COLORS_PER_ROW * 3);

function setTableColor(row, position, from, to, blend, brightness = 1) {
  const index = (row * COLORS_PER_ROW + position) * 3;
  for (let channel = 0; channel < 3; channel++) {
    colorTable[index + channel] = Math.min(mix(from[channel], to[channel], blend) * brightness, 255);
  }
}

MATERIALS.forEach(({ colors }, id) => {
  if (!colors) return;
  for (let i = 0; i < COLORS_PER_ROW; i++) {
    const blend = i / 255;
    setTableColor(id, i, colors[0], colors[1], blend);
  }
});

PALETTES.forEach(({ colors }, paletteIndex) => {
  const row = MATERIALS.length + paletteIndex;
  for (let i = 0; i < COLORS_PER_ROW; i++) {
    // Forward and back again, so the cycle has no visible seam.
    const position = (1 - Math.abs((i / COLORS_PER_ROW) * 2 - 1)) * (colors.length - 1);
    const stop = Math.min(Math.floor(position), colors.length - 2);
    const blend = position - stop;
    // Only the brightness varies, so the colors stay fully saturated: thin
    // darker layers inside the color bands, and a small difference per grain.
    const layer = 0.93 + 0.07 * Math.sin((i / COLORS_PER_ROW) * Math.PI * 2 * 14);
    const grain = 1 - 0.12 * ((i * 0.618) % 1);
    setTableColor(row, i, colors[stop], colors[stop + 1], blend * blend * (3 - 2 * blend),
      layer * grain);
  }
});

let selectedPalette = 0;

// --- Grid ------------------------------------------------------------------

// The grid is created once and never changes. It has the shape of the screen, so
// it fits exactly in fullscreen. In other windows the picture is only scaled.
// A cell is at least 2x2 screen pixels. Large screens use a bigger whole number,
// because the simulation cannot keep up with more cells than this.
const MIN_CELL_PIXELS = 2;
const MAX_CELLS = 960 * 540;

function getScreenPixels() {
  const pixelRatio = Math.max(window.devicePixelRatio, 1);
  const longSide = Math.max(screen.width, screen.height) * pixelRatio;
  const shortSide = Math.min(screen.width, screen.height) * pixelRatio;
  // Some phones report the same width and height no matter how they are held.
  const isPortrait = screen.orientation
    ? screen.orientation.type.startsWith("portrait")
    : screen.height > screen.width;
  return isPortrait ? [shortSide, longSide] : [longSide, shortSide];
}

const [screenWidth, screenHeight] = getScreenPixels();
const cellPixels = Math.max(
  Math.ceil(Math.sqrt((screenWidth * screenHeight) / MAX_CELLS) - 0.01), MIN_CELL_PIXELS);
const WIDTH = Math.round(screenWidth / cellPixels);
const HEIGHT = Math.round(screenHeight / cellPixels);
const CELL_COUNT = WIDTH * HEIGHT;

// Speeds, distances and the brush size are given in units, not in cells, so
// everything looks equally fast and big on every grid. A screen always holds
// 480x270 units, or the same area in another shape.
const UNIT = Math.sqrt(CELL_COUNT / (480 * 270)); // Cells per unit.
const UNIT_AREA = UNIT * UNIT; // Particles needed to fill one square unit.

// One entry per cell, stored row by row: index = y * WIDTH + x.
const cells = new Uint8Array(CELL_COUNT); // Material index.
const colorIndex = new Uint16Array(CELL_COUNT); // Position in colorTable.
// 1 for falling grains, hot lava and new stone, 0 once cooled down. The age of embers.
const heat = new Float32Array(CELL_COUNT);
const velocityX = new Float32Array(CELL_COUNT); // Cells per step.
const velocityY = new Float32Array(CELL_COUNT);
const grounded = new Uint8Array(CELL_COUNT); // 1 if there is no gap below, down to the floor.
const moved = new Uint8Array(CELL_COUNT); // 1 if the particle had its turn this step.

// The grid is split into chunks, and chunks where nothing happens are skipped.
const CHUNK_SHIFT = 4; // "x >> CHUNK_SHIFT" is a fast way to divide by the size.
const CHUNK_SIZE = 1 << CHUNK_SHIFT;
const CHUNKS_X = Math.ceil(WIDTH / CHUNK_SIZE);
const CHUNKS_Y = Math.ceil(HEIGHT / CHUNK_SIZE);
let awake = new Uint8Array(CHUNKS_X * CHUNKS_Y); // Chunks to update this step.
let awakeNext = new Uint8Array(CHUNKS_X * CHUNKS_Y); // Chunks to update next step.
const redraw = new Uint8Array(CHUNKS_X * CHUNKS_Y); // Chunks to draw in the next frame.

function isInside(x, y) {
  return x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT;
}

// Makes sure a cell and its direct neighbors are updated in the next step.
function wake(x, y) {
  const chunk = (y >> CHUNK_SHIFT) * CHUNKS_X + (x >> CHUNK_SHIFT);
  awakeNext[chunk] = 1;
  // Only cells at the edge of a chunk have neighbors in other chunks.
  const insideX = x & (CHUNK_SIZE - 1);
  const insideY = y & (CHUNK_SIZE - 1);
  if (insideX > 0 && insideX < CHUNK_SIZE - 1 && insideY > 0 && insideY < CHUNK_SIZE - 1) return;
  const sideX = insideX === 0 && x > 0 ? -1 : insideX === CHUNK_SIZE - 1 && x < WIDTH - 1 ? 1 : 0;
  const sideY = insideY === 0 && y > 0 ? -CHUNKS_X :
    insideY === CHUNK_SIZE - 1 && y < HEIGHT - 1 ? CHUNKS_X : 0;
  awakeNext[chunk + sideX] = 1;
  awakeNext[chunk + sideY] = 1;
  awakeNext[chunk + sideX + sideY] = 1;
}

// "colorPhase" (0 to 1) is the position in the palette. A little randomness
// blends the layers of sand into each other.
function setCell(x, y, id, colorPhase = 0) {
  const index = y * WIDTH + x;
  const { colors, glow, molten } = MATERIALS[id];
  const row = colors ? id : MATERIALS.length + selectedPalette;
  const position = colors
    ? (Math.random() + Math.random()) * 0.5 * COLORS_PER_ROW
    : (colorPhase + randomSpread() * 0.018 + 1) * COLORS_PER_ROW;
  cells[index] = id;
  grounded[index] = 0;
  colorIndex[index] = row * COLORS_PER_ROW + (position & 255);
  heat[index] = glow || molten ? 1 : 0;
  velocityX[index] = 0;
  velocityY[index] = 0;
  wake(x, y);
}

function removeCell(x, y) {
  const index = y * WIDTH + x;
  cells[index] = EMPTY;
  grounded[index] = 0;
  heat[index] = 0;
  velocityX[index] = 0;
  velocityY[index] = 0;
  wake(x, y);
}

function clearGrid() {
  for (const array of [cells, grounded, heat, velocityX, velocityY]) array.fill(0);
  bubbles.length = 0;
  sparks.length = 0;
  puffCount = 0;
  puffsOfKind.fill(0);
  hasStone = false; // Set again as soon as they are drawn.
  hasLava = false;
  awakeNext.fill(1);
}

// --- Movement helpers ------------------------------------------------------

const GRAVITY = 0.15 * UNIT; // Speed gained per step.
const MAX_SPEED = 5.5 * UNIT; // Cells per step.
const THICK_SPEED = 3.2 * UNIT; // Top speed of thick liquids.
const SINK_SPEED = 2.4 * UNIT; // Top speed inside a liquid.
const SPLASH_SPEED = 2.5 * UNIT; // Slowest landing that can splash.
const ROLL_SPEED = 3 * UNIT; // Top speed on a slope.
const ROLL_FRICTION = Math.pow(0.7, 1 / UNIT); // Speed left after rolling over a flat cell.
const SINK_CELLS = Math.round(3 * UNIT); // Most liquid cells to pass in one step.

function randomSide() {
  return Math.random() < 0.5 ? -1 : 1;
}

// A random number between -1 and 1.
function randomSpread() {
  return Math.random() * 2 - 1;
}

// Rounds up or down at random, so 2.3 becomes 3 in 30% of the cases. This keeps
// the average speed exact and makes falling grains drift apart naturally.
function randomRound(value) {
  return value < 0 ? -((Math.random() - value) | 0) : (Math.random() + value) | 0;
}

// A particle can enter a cell holding something lighter, which is pushed aside.
function canEnter(density, x, y) {
  return isInside(x, y) && DENSITY[cells[y * WIDTH + x]] < density;
}

// Like canEnter() for a neighboring cell, but a diagonal step also needs an
// open cell beside it. Otherwise particles would leak through diagonal walls.
function canStep(density, x, y, nextX, nextY) {
  if (!canEnter(density, nextX, nextY)) return false;
  if (nextX === x || nextY === y) return true;
  return canEnter(density, nextX, y) || canEnter(density, x, nextY);
}

// Moves a particle by swapping it with whatever is in the target cell.
function move(x1, y1, x2, y2) {
  const from = y1 * WIDTH + x1;
  const to = y2 * WIDTH + x2;
  const id = cells[from];
  const color = colorIndex[from];
  const warmth = heat[from];
  const vx = velocityX[from];
  const vy = velocityY[from];
  cells[from] = cells[to];
  colorIndex[from] = colorIndex[to];
  heat[from] = heat[to];
  velocityX[from] = velocityX[to];
  velocityY[from] = velocityY[to];
  cells[to] = id;
  colorIndex[to] = color;
  heat[to] = warmth;
  velocityX[to] = vx;
  velocityY[to] = vy;
  // What is below both cells stays the same, unless the target was empty.
  grounded[from] = cells[from] === EMPTY ? 0 : grounded[to];
  grounded[to] = grounded[from];
  moved[from] = cells[from] === EMPTY ? 0 : 1;
  moved[to] = 1;
  wake(x1, y1);
  wake(x2, y2);
}

// Liquid that a falling grain has lifted out of a pool goes to the surface beside
// the falling grains. Without this, every grain would lift it a little more, and it
// would climb up inside a stream of sand.
const PUSH_REACH = Math.round(80 * UNIT); // How far to look for an open column.
// The cells between these two columns were already searched in this step. In a dense
// stream many grains need the same row, and this saves searching it again.
const searchedLeft = new Int16Array(HEIGHT);
const searchedRight = new Int16Array(HEIGHT);

// Goes on to the next empty cell in a row. Stops at walls and where the liquid is
// part of a pool, because it can flow by itself there.
function searchRow(row, x, side, limit) {
  while (x !== limit) {
    const id = cells[row + x];
    if (id === EMPTY || IS_FIXED[id] !== 0) return x;
    if (IS_LIQUID[id] !== 0 && grounded[row + x] !== 0) return x;
    x += side;
  }
  return x;
}

function pushOut(x, y, speed) {
  const row = y * WIDTH;
  let left = x - 1;
  let right = x + 1;
  if (searchedLeft[y] < x && x < searchedRight[y]) {
    left = searchedLeft[y];
    right = searchedRight[y];
  }
  left = searchRow(row, left, -1, Math.min(left, Math.max(x - PUSH_REACH, -1)));
  right = searchRow(row, right, 1, Math.max(right, Math.min(x + PUSH_REACH, WIDTH)));
  searchedLeft[y] = left;
  searchedRight[y] = right;

  const leftOpen = left >= 0 && cells[row + left] === EMPTY;
  const rightOpen = right < WIDTH && cells[row + right] === EMPTY;
  if (!leftOpen && !rightOpen) return;
  const goesLeft = leftOpen && (!rightOpen || x - left < right - x ||
    (x - left === right - x && Math.random() < 0.5));
  const nextX = goesLeft ? left : right;
  let nextY = y;
  while (nextY + 1 < HEIGHT && cells[(nextY + 1) * WIDTH + nextX] === EMPTY) nextY++;
  move(x, y, nextX, nextY);
  velocityX[nextY * WIDTH + nextX] = 0;
  velocityY[nextY * WIDTH + nextX] = Math.min(speed, SPLASH_SPEED);
}

// Moves a particle along a straight line and checks every cell on the way.
// The result is stored in "trip" to avoid creating objects.
const trip = { x: 0, y: 0, blocked: false, wet: false };

function travel(x, y, dx, dy) {
  const density = DENSITY[cells[y * WIDTH + x]];
  const distanceX = Math.abs(dx);
  const distanceY = Math.abs(dy);
  const signX = Math.sign(dx);
  const signY = Math.sign(dy);
  const steps = Math.max(distanceX, distanceY);
  let startX = x; // Where the particle is stored right now.
  let startY = y;
  let currentX = x; // How far it got.
  let currentY = y;
  let liquidCells = 0;
  let passedId = EMPTY; // What the particle is moving through.
  trip.blocked = false;

  // Falling straight down through empty cells is by far the most common case.
  let i = 1;
  if (dx === 0 && dy > 0) {
    while (i <= steps && y + i < HEIGHT && cells[(y + i) * WIDTH + x] === EMPTY) i++;
    currentY = y + i - 1;
  }
  for (; i <= steps; i++) {
    const nextX = x + signX * ((distanceX * i / steps + 0.5) | 0);
    const nextY = y + signY * ((distanceY * i / steps + 0.5) | 0);
    if (!canStep(density, currentX, currentY, nextX, nextY)) {
      trip.blocked = true;
      break;
    }
    // Between two different things, the way so far ends with a swap. So liquid is
    // only pushed aside to the place where the particle came in.
    const nextId = cells[nextY * WIDTH + nextX];
    if (nextId !== passedId) {
      if (currentX !== startX || currentY !== startY) {
        move(startX, startY, currentX, currentY);
        if (passedId !== EMPTY && dy > 0) pushOut(startX, startY, velocityY[currentY * WIDTH + currentX]);
        startX = currentX;
        startY = currentY;
      }
      passedId = nextId;
    }
    // Drops in the air do not slow it down.
    if (nextId !== EMPTY && grounded[nextY * WIDTH + nextX] !== 0) liquidCells++;
    currentX = nextX;
    currentY = nextY;
    if (liquidCells === SINK_CELLS) break; // Liquid slows particles down.
  }

  if (currentX !== startX || currentY !== startY) {
    move(startX, startY, currentX, currentY);
    if (passedId !== EMPTY && dy > 0) pushOut(startX, startY, velocityY[currentY * WIDTH + currentX]);
  }
  trip.x = currentX;
  trip.y = currentY;
  trip.wet = liquidCells > 0;
}

// --- Movement rules --------------------------------------------------------

// True if there is no gap below the particle, all the way down to the floor or a
// wall. Being slow is not enough: particles that block each other in mid-air are
// slow too, and they must not carry anything. Rows are updated from bottom to top,
// so "grounded" is already known for the cell below.
function isGrounded(x, y) {
  if (y === HEIGHT - 1) return true;
  const below = (y + 1) * WIDTH + x;
  // Lava sinks through water, so water does not hold it up.
  if (cells[below - WIDTH] === LAVA && DENSITY[cells[below]] < DENSITY[LAVA]) return false;
  return cells[below] !== EMPTY && (IS_FIXED[cells[below]] !== 0 || grounded[below] !== 0);
}

// True if a particle rests on what is below it. Grains need something that does
// not sink itself. Liquid also floats on grains that are still sinking through it.
function isSupported(material, x, y) {
  if (!isGrounded(x, y)) return false;
  if (y === HEIGHT - 1) return true;
  const below = (y + 1) * WIDTH + x;
  if (DENSITY[cells[below]] < material.density) return false;
  return material.liquid === true || velocityY[below] < UNIT;
}

// Free fall: accelerate, move along the velocity and react to what was hit.
function fall(x, y, material) {
  const density = material.density;
  const index = y * WIDTH + x;
  let vx = velocityX[index] * 0.99; // A little air drag.
  let vy = Math.min(velocityY[index] + GRAVITY, material.flow ? THICK_SPEED : MAX_SPEED);

  const distance = randomRound(vy);
  const startY = y;
  travel(x, y, randomRound(vx), distance);
  x = trip.x;
  y = trip.y;
  if (trip.blocked && material.liquid && y - startY < distance && canEnter(density, x, y + 1)) {
    // Only the way to the side is blocked, so liquid still falls straight down.
    // Otherwise the drops in a dense stream would hold each other up.
    const wasWet = trip.wet;
    vx *= 0.5;
    travel(x, y, 0, distance - (y - startY));
    y = trip.y;
    trip.wet = trip.wet || wasWet;
  }

  if (trip.wet) {
    // Faster than anything can sink, so it has just come from the air.
    if (vy > SINK_SPEED + 2 * GRAVITY) {
      addRipple(x, 0.04 / UNIT_AREA);
      if (material.glow && cells[(y + 1) * WIDTH + x] !== LAVA && Math.random() < 0.05 / UNIT_AREA) addBubble(x, y);
      if (material.glow) addLight(lightPulses, x, y, colorIndex[y * WIDTH + x] * 3, 0.2 / UNIT_AREA);
    }
    vx *= 0.85;
    vy = Math.min(vy, SINK_SPEED);
  }
  if (trip.blocked) {
    if (vy > 0 && !canEnter(density, x, y + 1)) {
      const below = (y + 1) * WIDTH + x;
      if (isSupported(material, x, y)) {
        // Landed. Hard landings may splash, the rest keep some sideways speed.
        if (material.liquid && !material.flow && vy > SPLASH_SPEED) addRipple(x, 0.012 / UNIT_AREA);
        const splashes = vy > SPLASH_SPEED && Math.random() < material.splash;
        vx = splashes ? randomSpread() * vy * 0.3 : vx * 0.6 + randomSpread() * vy * 0.2;
        vy = splashes ? -vy * (0.1 + Math.random() * 0.2) : 0;
      } else {
        // Caught up with a falling particle: both go on with the same speed.
        vy = (vy + Math.max(velocityY[below], 0)) / 2;
        velocityY[below] = vy;
      }
    } else {
      vx *= -0.3; // Bounced off something at the side or above.
      vy = Math.max(vy, 0);
    }
  }

  const end = y * WIDTH + x;
  velocityX[end] = vx;
  velocityY[end] = vy;
  grounded[end] = isGrounded(x, y) ? 1 : 0;
  wake(x, y);
}

// True if a resting grain would start to slide to one side. Every grain slides
// down steep slopes. Two out of three are smooth and also slide down gentler
// ones, so piles get an uneven, natural shape.
function canSlip(density, x, y, side) {
  if (canStep(density, x, y, x + side, y + 1)) return true;
  const isSmooth = colorIndex[y * WIDTH + x] % 3 !== 0;
  return isSmooth && canEnter(density, x + side, y) &&
    canStep(density, x + side, y, x + side * 2, y + 1);
}

// Grains fall, then tumble down slopes and roll until friction stops them.
function updatePowder(x, y, material) {
  const density = material.density;
  const index = y * WIDTH + x;
  if (velocityY[index] < 0 || !isSupported(material, x, y)) {
    fall(x, y, material);
    return;
  }
  grounded[index] = 1;

  let side = Math.sign(velocityX[index]);
  let speed = Math.abs(velocityX[index]);
  if (speed < 0.3) {
    // Too slow to roll on flat ground, but it can still slip down a slope.
    side = randomSide();
    if (!canSlip(density, x, y, side)) side = -side;
    if (!canSlip(density, x, y, side)) {
      velocityX[index] = 0;
      velocityY[index] = 0;
      return; // At rest.
    }
    speed = UNIT;
  }

  for (let steps = randomRound(speed); steps > 0; steps--) {
    if (canStep(density, x, y, x + side, y + 1)) {
      move(x, y, x + side, y + 1);
      x += side;
      y++;
      speed = Math.min(speed + 0.25, ROLL_SPEED);
    } else if (canEnter(density, x + side, y)) {
      move(x, y, x + side, y);
      x += side;
      speed *= ROLL_FRICTION;
    } else {
      speed = 0;
      break;
    }
    if (canEnter(density, x, y + 1)) {
      // Rolled over an edge. Grains scatter, so they don't block each other.
      speed += Math.random() * 1.5 * UNIT;
      break;
    }
  }

  const end = y * WIDTH + x;
  velocityX[end] = side * Math.max(speed - 0.05 * UNIT, 0);
  velocityY[end] = 0;
  grounded[end] = isGrounded(x, y) ? 1 : 0;
  wake(x, y);
}

// Distance to the nearest cell in one direction where a liquid could flow
// down, or 0 if there is none.
function distanceToDrop(density, x, y, side) {
  for (let distance = 1; canEnter(density, x + side * distance, y); distance++) {
    if (canEnter(density, x + side * distance, y + 1)) return distance;
  }
  return 0;
}

// Distance to the first empty cell beside a liquid, or 0 if there is none close by.
// Liquid that is falling past does not block the way, it is only pushed further
// out. Otherwise a thin falling sheet would hold back a whole pool like glass.
const OPENING_REACH = Math.round(20 * UNIT);

function isFallingLiquid(id, index) {
  return cells[index] === id && grounded[index] === 0;
}

function findOpening(x, y, side) {
  const id = cells[y * WIDTH + x];
  const density = DENSITY[id];
  for (let distance = 1; distance <= OPENING_REACH; distance++) {
    const nextX = x + side * distance;
    if (nextX < 0 || nextX >= WIDTH) return 0;
    const index = y * WIDTH + nextX;
    if (DENSITY[cells[index]] < density) {
      // Leave gaps in a falling stream to the drops above. They move next, and
      // filling every gap from the side would stop the whole stream.
      if (!isFallingLiquid(id, index - WIDTH)) return distance;
      continue;
    }
    if (cells[index] !== id || grounded[index] !== 0) return 0;
  }
  return 0;
}

function getFallSpeed(id, index) {
  return isFallingLiquid(id, index) ? velocityY[index] : 0;
}

// Pressure: pushes liquid out of an open side, faster the higher the liquid
// stands. The particles are taken from the surface further back, because that is
// where the level drops. This makes tall columns collapse and pools level out.
const PRESSURE_REACH = Math.round(240 * UNIT); // How far back liquid is taken from.
const pressingColumns = new Uint16Array(WIDTH);
// Highest and lowest known row of the liquid in each column, for the current step.
const columnTop = new Int16Array(WIDTH);
const columnBottom = new Int16Array(WIDTH);

function isPressing(id, x, y) {
  return y >= 0 && cells[y * WIDTH + x] === id && grounded[y * WIDTH + x] !== 0;
}

// Finds the surface above a cell. Starting at the last result saves most of the way.
function findTop(id, x, y) {
  let top = y;
  const known = columnTop[x];
  if (known <= y && columnBottom[x] >= y && isPressing(id, x, known)) top = known;
  else columnBottom[x] = y;
  while (isPressing(id, x, top - 1)) top--;
  columnTop[x] = top;
  return top;
}

function pushSideways(x, y, side, material) {
  const density = material.density;
  const opening = findOpening(x, y, side);
  if (opening === 0) return false;

  // Follow this liquid back from the opening and collect the columns that stand
  // higher. Liquid that is still falling does not press on what is below it.
  const id = cells[y * WIDTH + x];
  let count = 0;
  let isFallingAbove = false;
  for (let i = 0; i < PRESSURE_REACH; i++) {
    const column = x - side * i;
    if (!isInside(column, y) || cells[y * WIDTH + column] !== id) break;
    if (isPressing(id, column, y - 1)) pressingColumns[count++] = column;
    else if (y > 0 && cells[(y - 1) * WIDTH + column] === id) isFallingAbove = true;
  }
  // Stay awake while liquid is still landing further back.
  if (isFallingAbove) wake(x, y);
  if (count === 0) return false;

  let pushed = 0;
  while (pushed < MAX_SPEED && canEnter(density, x + side * (opening + pushed), y) &&
    !isFallingLiquid(id, (y - 1) * WIDTH + x + side * (opening + pushed))) {
    // Take it from the highest of a few columns. They are mostly close by, so the
    // surface bends down toward the opening.
    let column = 0;
    let top = HEIGHT;
    for (let i = 0; i < 3; i++) {
      const next = pressingColumns[(Math.random() * Math.random() * count) | 0];
      const nextTop = findTop(id, next, y);
      if (nextTop >= top || moved[nextTop * WIDTH + next] !== 0) continue;
      if (isCrust(id, nextTop * WIDTH + next)) continue;
      column = next;
      top = nextTop;
    }
    if (top === HEIGHT) break;
    const speed = Math.sqrt(2 * GRAVITY * (y - top)) * Math.sqrt(FLOW[id]);
    if (top === y || pushed > speed) break;

    const target = y * WIDTH + x + side * (opening + pushed);
    pushed++;
    move(column, top, x + side * (opening + pushed - 1), y);
    columnTop[column] = top + 1;
    velocityX[target] = side * Math.min(speed, MAX_SPEED) * (0.4 + 0.6 * Math.random());
    // It joins what is already falling there instead of slowing it down.
    velocityY[target] = Math.max(getFallSpeed(id, target - WIDTH), getFallSpeed(id, target + WIDTH));
  }
  return true;
}

// Liquids fall, then flow toward the nearest lower spot. Without a lower spot
// they stay still, which is why a level surface does not jitter.
function updateLiquid(x, y, material) {
  const density = material.density;
  const index = y * WIDTH + x;
  if (velocityY[index] < 0 || !isSupported(material, x, y)) {
    fall(x, y, material);
    return;
  }
  grounded[index] = 1;

  const firstSide = randomSide();
  const pushedFirst = pushSideways(x, y, firstSide, material);
  const pushedSecond = pushSideways(x, y, -firstSide, material);
  if (pushedFirst || pushedSecond) {
    wake(x, y);
    return;
  }

  let side = 0;
  let stepsLeft = Math.round(material.spread * UNIT);
  while (stepsLeft > 0 && !canEnter(density, x, y + 1)) {
    // Run down a slope if there is one.
    let downhill = side || randomSide();
    if (!canStep(density, x, y, x + downhill, y + 1)) downhill = -downhill;
    if (canStep(density, x, y, x + downhill, y + 1)) {
      side = downhill;
      move(x, y, x + side, y + 1);
      x += side;
      y++;
      stepsLeft--;
      continue;
    }

    // Otherwise flow along the surface to the nearest drop.
    const left = distanceToDrop(density, x, y, -1);
    const right = distanceToDrop(density, x, y, 1);
    if (left === 0 && right === 0) break;
    if (left === right) side = randomSide();
    else side = right === 0 || (left !== 0 && left < right) ? -1 : 1;
    const distance = Math.min(side < 0 ? left : right, stepsLeft);
    for (let i = 0; i < distance; i++) {
      move(x, y, x + side, y);
      x += side;
    }
    stepsLeft -= distance;
  }

  const end = y * WIDTH + x;
  velocityX[end] = side * UNIT; // Carries it over an edge in a small arc.
  velocityY[end] = 0;
  grounded[end] = isGrounded(x, y) ? 1 : 0;
  if (side !== 0) wake(x, y);
}

// --- Leveling pools --------------------------------------------------------

// Single particles only flow to the next lower spot, so a wide pool would keep
// long, flat steps for a long time. This moves particles from the highest columns
// of a pool straight to its lowest ones, like pressure does in real liquids.
const LEVEL_RATE = 0.05; // Part of the difference that is evened out per step.
const poolSurface = new Uint16Array(WIDTH); // Row of the surface in each column.
const COVERED = 65535; // Marks columns that end below a wall.
const checkedRow = new Int16Array(WIDTH); // Surface that was already leveled in this step.
const highColumns = new Uint16Array(CELL_COUNT / 4);
const lowColumns = new Uint16Array(CELL_COUNT / 4);

function isRestingLiquid(x, y, id) {
  return cells[y * WIDTH + x] === id && grounded[y * WIDTH + x] !== 0;
}

// Starts at every moving surface. Pools that are completely still are skipped.
function levelPools() {
  checkedRow.fill(-1);
  for (let chunk = 0; chunk < awakeNext.length; chunk++) {
    if (awakeNext[chunk] === 0) continue;
    const left = (chunk % CHUNKS_X) * CHUNK_SIZE;
    const top = ((chunk / CHUNKS_X) | 0) * CHUNK_SIZE;
    const right = Math.min(left + CHUNK_SIZE, WIDTH);
    const bottom = Math.min(top + CHUNK_SIZE, HEIGHT);
    for (let x = left; x < right; x += 4) {
      for (let y = Math.max(top, 1); y < bottom; y++) {
        const id = cells[y * WIDTH + x];
        if (IS_LIQUID[id] === 0 || cells[(y - 1) * WIDTH + x] !== EMPTY) continue;
        if (!isRestingLiquid(x, y, id)) continue;
        // Every pool only once per step. Its surface may have moved a little since.
        if (checkedRow[x] < 0 || Math.abs(checkedRow[x] - y) > 4) levelPool(x, y, id);
        break;
      }
    }
  }
}

// Finds the surface in the next column of the same pool, or returns -1 at its end.
// The columns must touch somewhere below the surface. So water on top of a wall is
// not connected to water below it, but both sides of a wall that hangs into a pool are.
function findSurface(x, y, side, id) {
  const nextX = x + side;
  if (nextX < 0 || nextX >= WIDTH) return -1;
  for (; y < HEIGHT && isRestingLiquid(x, y, id); y++) {
    if (!isRestingLiquid(nextX, y, id)) continue;
    while (y > 0 && isRestingLiquid(nextX, y - 1, id)) y--;
    return y;
  }
  return -1;
}

function levelPool(startX, startY, id) {
  let first = startX;
  let last = startX;
  poolSurface[startX] = startY;
  for (const side of [-1, 1]) {
    let x = startX;
    for (;;) {
      const next = findSurface(x, poolSurface[x], side, id);
      if (next < 0) break;
      x += side;
      poolSurface[x] = next;
    }
    if (side < 0) first = x;
    else last = x;
  }

  let sum = 0;
  let open = 0;
  for (let x = first; x <= last; x++) {
    checkedRow[x] = poolSurface[x];
    // Below a wall there is no surface that could rise or fall.
    if (poolSurface[x] > 0 && IS_FIXED[cells[(poolSurface[x] - 1) * WIDTH + x]] !== 0 &&
      cells[(poolSurface[x] - 1) * WIDTH + x] !== EMPTY) {
      poolSurface[x] = COVERED;
      continue;
    }
    sum += poolSurface[x];
    open++;
  }
  if (open === 0) return;
  const level = sum / open;

  // Columns that are clearly too high or too low exchange particles. If only one
  // kind exists, the other side is any column on the far side of the level.
  let high = 0;
  let low = 0;
  for (let x = first; x <= last; x++) {
    if (poolSurface[x] === COVERED) continue;
    const difference = poolSurface[x] - level; // Positive if the column is too low.
    if (Math.abs(difference) < 1) continue;
    const count = randomRound(Math.max(Math.abs(difference) * LEVEL_RATE, 0.1) * FLOW[id]);
    for (let i = 0; i < count; i++) {
      if (difference < 0) highColumns[high++] = x;
      else lowColumns[low++] = x;
    }
  }
  const moves = Math.max(high, low);
  for (let i = 0; i < moves; i++) {
    const from = pickColumn(highColumns, high, i, first, last, level, -1);
    const to = pickColumn(lowColumns, low, i, first, last, level, 1);
    if (from < 0 || to < 0 || poolSurface[to] - poolSurface[from] < 2) continue;
    // A thin layer can be used up, and what is below it must stay in place.
    if (!isRestingLiquid(from, poolSurface[from], id)) continue;
    if (isCrust(id, poolSurface[from] * WIDTH + from)) continue;
    const target = poolSurface[to] - 1;
    if (target < 0 || cells[target * WIDTH + to] !== EMPTY) continue;
    move(from, poolSurface[from], to, target);
    grounded[target * WIDTH + to] = 1;
    poolSurface[from]++;
    poolSurface[to]--;
  }
}

function pickColumn(columns, count, position, first, last, level, side) {
  if (position < count) return columns[position];
  for (let tries = 0; tries < 8; tries++) {
    const x = first + ((Math.random() * (last - first + 1)) | 0);
    if (poolSurface[x] !== COVERED && (poolSurface[x] - level) * side > 0) return x;
  }
  return -1;
}

// --- Simulation step -------------------------------------------------------

// True if a resting particle is enclosed: nothing below or beside it can be
// pushed aside, so it cannot move in any direction. This is the case for most
// particles in a pool or a pile and saves running their movement rule.
function isStuck(x, y, index) {
  if (grounded[index] === 0) return false;
  if (velocityY[index] !== 0 || velocityX[index] !== 0) return false;
  const id = cells[index];
  const density = DENSITY[id];
  if (x > 0 && DENSITY[cells[index - 1]] < density) return false;
  if (x < WIDTH - 1 && DENSITY[cells[index + 1]] < density) return false;
  // Liquid can push away what is falling past it, see findOpening().
  if (IS_LIQUID[id] !== 0 &&
    ((x > 0 && cells[index - 1] === id && grounded[index - 1] === 0) ||
    (x < WIDTH - 1 && cells[index + 1] === id && grounded[index + 1] === 0))) return false;
  return isSupported(MATERIALS[cells[index]], x, y);
}

let stepCount = 0;

function step() {
  stepCount++;
  searchedLeft.fill(WIDTH);
  columnBottom.fill(-1);
  [awake, awakeNext] = [awakeNext, awake];
  for (let i = 0; i < redraw.length; i++) redraw[i] |= awake[i];
  awakeNext.fill(0);
  moved.fill(0);

  // Bottom to top, so a falling column moves together.
  for (let y = HEIGHT - 1; y >= 0; y--) {
    const chunkRow = (y >> CHUNK_SHIFT) * CHUNKS_X;
    // A random scan direction per row avoids a left/right bias.
    const leftToRight = Math.random() < 0.5;
    for (let i = 0; i < CHUNKS_X; i++) {
      const chunkX = leftToRight ? i : CHUNKS_X - 1 - i;
      if (awake[chunkRow + chunkX] === 0) continue;

      const first = chunkX * CHUNK_SIZE;
      const last = Math.min(first + CHUNK_SIZE, WIDTH) - 1;
      for (let j = 0; j <= last - first; j++) {
        const x = leftToRight ? first + j : last - j;
        const index = y * WIDTH + x;
        const id = cells[index];
        if (id === EMPTY || moved[index] !== 0) continue;
        const turns = TURNS[id]; // 0 if it does not react.
        if (turns !== 0) {
          if (((x + y * 2 + stepCount) & (turns - 1)) === 0) {
            if (react(x, y, index, id)) continue;
          } else if (BURNS[id] !== 0) {
            awakeNext[chunkRow + chunkX] = 1; // Not its turn yet.
            continue;
          } else if (heat[index] < 1 || (grounded[index] !== 0 && touchesWater(id, x, y, index))) {
            awakeNext[chunkRow + chunkX] = 1;
          }
        }
        if (isStuck(x, y, index)) continue;
        if (FLOW[id] < 1 && grounded[index] !== 0 && Math.random() > getFlow(id, index)) {
          wake(x, y); // Thick liquids skip most of their turns.
          continue;
        }
        const material = MATERIALS[id];
        if (material.update) material.update(x, y, material);
      }
    }
  }
  levelPools();
  coolStones();
  updatePuffs();
  updateSparks();
}

// --- Reactions between cells -----------------------------------------------

// The table above, prepared for quick access: the reactions of each pair of materials,
// those with a reach and those that need no other material.
const BURNS = Uint8Array.from(MATERIALS, ({ lifetime, air }) => (lifetime && !air ? 1 : 0));
// Big fires and a lot of lava have very many cells, so these only react in every fourth
// step. Must be a power of two.
const SLOW_TURNS = 4;
const TURNS = Uint8Array.from(MATERIALS, ({ name }, id) => {
  const isSlow = BURNS[id] !== 0 || REACTIONS.some(({ when, cools }) => when === name && cools);
  if (isSlow) return SLOW_TURNS;
  return REACTIONS.some(({ when }) => when === name) ? 1 : 0;
});
const reactionsOfPair = new Array(MATERIALS.length ** 2).fill(null);
const farReactions = MATERIALS.map(() => ({ reach: 0, byOther: MATERIALS.map(() => null) }));
const ownReactions = MATERIALS.map(() => []);
const coolingReactions = MATERIALS.map(() => null);
for (const entry of REACTIONS) {
  const names = [entry.when, entry.meets, entry.turnsInto, entry.otherInto, entry.adds];
  const [id, other, turnsInto, otherInto, adds] = names.map((name) => {
    if (name !== undefined && findMaterial(name) < 0) throw new Error(`Unknown material: ${name}`);
    return name === undefined ? -1 : findMaterial(name);
  });
  // The number of cells along an edge depends on the grid, the number of puffs must not.
  const chance = entry.chance * Math.max(TURNS[id], 1) / (adds >= 0 ? UNIT : 1);
  const reach = (entry.reach ?? 0) * UNIT;
  const reaction = { ...entry, id, other, turnsInto, otherInto, adds, chance, area: Math.round((entry.area ?? 0) * UNIT) };
  if (entry.cools) coolingReactions[id] = { ...reaction, reach };
  else if (other < 0) ownReactions[id].push(reaction);
  else if (reach > 0) {
    farReactions[id].reach = Math.max(farReactions[id].reach, reach);
    farReactions[id].byOther[other] = reaction;
  }
  else (reactionsOfPair[id * MATERIALS.length + other] ??= []).push(reaction);
}
const COOLED_BY = Uint8Array.from(coolingReactions, (reaction) => (reaction ? reaction.other : 255));
const LIFETIME = Float32Array.from(MATERIALS, ({ lifetime = 0 }) => lifetime * 60); // Steps.
const NEIGHBOR_X = [0, -1, 1, 0];
const NEIGHBOR_Y = [-1, 0, 0, 1];

// Checks everything a cell can react with. Returns true if it has become something else.
// Burning wood stores its age in "heat": 0 when it catches fire, 1 at its end.
function react(x, y, index, id) {
  const hasEnded = LIFETIME[id] === 0 || heat[index] >= 1;
  const strength = IS_MOLTEN[id] !== 0 ? heat[index] ** 2 : 1; // Cool lava does less.
  if (LIFETIME[id] !== 0) {
    wake(x, y);
    heat[index] += (SLOW_TURNS * getBurnSpeed(x, y)) / LIFETIME[id];
    for (const reaction of ownReactions[id]) {
      if (reaction.ends && !hasEnded || Math.random() >= reaction.chance) continue;
      applyReaction(reaction, x, y, x, y);
      return true;
    }
  }
  for (let i = 0; i < 4; i++) {
    const nextX = x + NEIGHBOR_X[i];
    const nextY = y + NEIGHBOR_Y[i];
    if (!isInside(nextX, nextY)) continue;
    const reactions = reactionsOfPair[id * MATERIALS.length + cells[nextY * WIDTH + nextX]];
    if (reactions === null) continue;
    for (const reaction of reactions) {
      if (reaction.ends && !hasEnded) continue;
      wake(x, y); // Stay awake until it happens.
      if (Math.random() >= reaction.chance * strength) continue;
      applyReaction(reaction, x, y, nextX, nextY);
      if (cells[index] !== id) return true;
      break; // The other cell may have changed too.
    }
  }
  reactFar(x, y, id);
  return coolingReactions[id] !== null && coolDown(x, y, index, coolingReactions[id]);
}

// For reactions with a reach, one random cell nearby is checked per turn. This gives fire
// a natural, uneven front.
function reactFar(x, y, id) {
  const { reach, byOther } = farReactions[id];
  if (reach === 0) return;
  const otherX = Math.round(x + randomSpread() * reach);
  const otherY = Math.round(y + randomSpread() * reach);
  if (!isInside(otherX, otherY)) return;
  const reaction = byOther[cells[otherY * WIDTH + otherX]];
  if (reaction !== null && Math.random() < reaction.chance) applyReaction(reaction, x, y, otherX, otherY);
}

function applyReaction({ id, other, turnsInto, otherInto, adds, area, sizzles }, x, y, otherX, otherY) {
  // What spreads from one cell to the next gets weaker on the way: it starts older.
  let age = -1;
  if (other >= 0 && turnsInto === other) {
    age = heat[otherY * WIDTH + otherX] + Math.hypot(otherX - x, otherY - y) / SPREAD_DISTANCE;
    if (age >= 1) return;
  }
  if (sizzles) sizzle(x, y, otherX, otherY);
  if (otherInto >= 0) transform(otherX, otherY, otherInto);
  // Fewer flames start below the wood, because they would hide it.
  if (adds >= 0 && (otherY <= y || Math.random() < 0.25)) addPuff(adds, otherX, otherY);
  if (turnsInto < 0) return;
  for (let areaY = Math.max(y - area, 0); areaY <= Math.min(y + area, HEIGHT - 1); areaY++) {
    for (let areaX = Math.max(x - area, 0); areaX <= Math.min(x + area, WIDTH - 1); areaX++) {
      if (cells[areaY * WIDTH + areaX] !== id) continue;
      if ((areaX - x) ** 2 + (areaY - y) ** 2 <= area * area) transform(areaX, areaY, turnsInto);
    }
  }
  if (age >= 0) heat[y * WIDTH + x] = age;
}

const SPREAD_DISTANCE = 45 * UNIT;

// Turns a cell into another material. A puff stands for several cells.
const CELLS_PER_PUFF = 0.9 * UNIT_AREA;

function transform(x, y, id) {
  const index = y * WIDTH + x;
  if (id === EMPTY || MATERIALS[id].air) {
    removeCell(x, y);
    if (id !== EMPTY && Math.random() * CELLS_PER_PUFF < 1) addPuff(id, x, y);
    return;
  }
  const burn = IS_WOOD[cells[index]] !== 0 ? getBurn(index) : 0;
  const grain = colorIndex[index] & 1;
  setCell(x, y, id);
  if (IS_WOOD[id] === 0) return;
  // Wood keeps the direction of its grain and how far it is charred, see getBurn().
  colorIndex[index] = id * COLORS_PER_ROW + (Math.round(Math.min(burn, 0.5) * 254) << 1) + grain;
  if (id === EMBERS) heat[index] = burn * CATCHING;
}

// How burnt a cell of wood looks: up to 0.5 it is charred, above that it glows. New
// embers take a while to get there, and get a little darker again before they fall apart.
// Wood that does not burn holds the value next to the direction of its grain.
const CATCHING = 0.2; // Part of the lifetime until embers glow fully.

function getBurn(index) {
  if (cells[index] !== EMBERS) return ((colorIndex[index] & 255) >> 1) / 254;
  const age = heat[index];
  return Math.min(age / CATCHING, 1) - 0.22 * Math.min(Math.max(age - 0.6, 0) * 2.5, 1);
}

// Some parts burn faster than others, so wood breaks up unevenly. Calculated once, with one
// value for each square of 4x4 cells.
const burnSpeedWidth = (WIDTH >> 2) + 1;
const burnSpeed = Float32Array.from({ length: burnSpeedWidth * ((HEIGHT >> 2) + 1) }, (_, i) => {
  const x = ((i % burnSpeedWidth) * 4) / UNIT;
  const y = (Math.floor(i / burnSpeedWidth) * 4) / UNIT;
  return 1 + 0.35 * Math.sin(x * 0.11 + Math.sin(y * 0.09) * 2) + 0.25 * Math.sin(x * 0.043 + 1.7);
});

function getBurnSpeed(x, y) {
  return burnSpeed[(y >> 2) * burnSpeedWidth + (x >> 2)];
}

// --- Cooling lava ----------------------------------------------------------

// Lava keeps its temperature in "heat". Near water it falls from 1 to SET_HEAT, and then the
// lava turns into stone. New stone starts at 1 again and glows until it has reached 0.
const SET_HEAT = 0.25; // Must be exact in a Float32Array.
const CRUST_HEAT = 0.7; // Below this, lava is too stiff to be pushed around.
const COOL_SAMPLES = 2; // Places that are checked for water in each turn.
const COOL_SHARE = 0.08; // Lava that is surrounded by less water than this gets hot again.
// Random places in a circle with a radius of 1, calculated once.
const COOL_PLACES = 512;
const placeX = new Float32Array(COOL_PLACES);
const placeY = new Float32Array(COOL_PLACES);
for (let i = 0; i < COOL_PLACES; i++) {
  const angle = i * 2.4; // Spreads them evenly, like the seeds of a sunflower.
  placeX[i] = Math.cos(angle) * Math.sqrt((i + 0.5) / COOL_PLACES);
  placeY[i] = Math.sin(angle) * Math.sqrt((i + 0.5) / COOL_PLACES);
}
const STONE_GLOW = 6.5; // Seconds until new stone looks like any other.

function getFlow(id, index) {
  if (IS_MOLTEN[id] === 0) return FLOW[id];
  const warmth = Math.max((heat[index] - SET_HEAT) / (1 - SET_HEAT), 0);
  return FLOW[id] * (0.04 + 0.96 * warmth * warmth);
}

function isCrust(id, index) {
  return IS_MOLTEN[id] !== 0 && heat[index] < CRUST_HEAT;
}

// Cooling starts where water touches the lava and goes on from there, one cell after the
// other. Looking at random places around the cell makes it slower the deeper it is, and
// ends it at some depth. So there is a crust, and the inside stays liquid.
function coolDown(x, y, index, { id, other, turnsInto, cools, reach }) {
  const warmth = heat[index];
  if (warmth === 1 && !touchesCold(x, y, id, other, turnsInto)) return false;
  wake(x, y);

  let found = 0;
  for (let i = 0; i < COOL_SAMPLES; i++) {
    const sample = (Math.random() * COOL_PLACES) | 0;
    const sampleX = x + Math.round(placeX[sample] * reach);
    const sampleY = y + Math.round(placeY[sample] * reach);
    if (isInside(sampleX, sampleY) && cells[sampleY * WIDTH + sampleX] === other) found++;
  }
  // What is cool already goes on more easily, so nothing stays half way for long.
  const share = COOL_SHARE * (warmth > CRUST_HEAT ? 1.6 : 0.6);
  // Half of the places are water at a flat surface. Every cell has its own pace.
  const pace = (0.75 + (colorIndex[index] & 255) / 512) * getBurnSpeed(x, y);
  const change = (SLOW_TURNS * (1 - SET_HEAT) * pace) / (cools * 60 * (0.5 - COOL_SHARE));
  heat[index] = Math.min(Math.max(warmth - (found / COOL_SAMPLES - share) * change, SET_HEAT), 1);
  if (heat[index] > SET_HEAT || grounded[index] === 0) return false;

  // It sets together with its neighbors. Tiny drops boil away, so no crumbs are left.
  const firm = countFirm(x, y, id, 1);
  if (firm >= 6 || (firm === 5 && Math.random() < 0.05)) { // Including itself.
    setNewStone(x, y, turnsInto, 1);
    return true;
  }
  if (Math.random() > 0.04 || countFirm(x, y, id, 2, 2) > 10) return false;
  transform(x, y, STEAM);
  return true;
}

// How many cells in a square around this one are solid, or lava "id" that is about to be.
// "limit" is the temperature up to which it counts.
function countFirm(centerX, centerY, id, radius, limit = 0.5) {
  let count = 0;
  for (let y = centerY - radius; y <= centerY + radius; y++) {
    for (let x = centerX - radius; x <= centerX + radius; x++) {
      const index = y * WIDTH + x;
      if (!isInside(x, y) || isSolid(cells[index]) || (cells[index] === id && heat[index] < limit)) count++;
    }
  }
  return count;
}

function isSolid(id) {
  return id !== EMPTY && IS_FIXED[id] !== 0;
}

// Lava at rest must not fall asleep between two turns if there is water next to it.
function touchesWater(id, x, y, index) {
  const other = COOLED_BY[id];
  return (y > 0 && cells[index - WIDTH] === other) || (x > 0 && cells[index - 1] === other) ||
    (x < WIDTH - 1 && cells[index + 1] === other);
}

// Whether the cell touches water, a crust or new stone.
function touchesCold(x, y, id, other, stone) {
  for (let i = 0; i < 4; i++) {
    const nextX = x + NEIGHBOR_X[i];
    const nextY = y + NEIGHBOR_Y[i];
    if (!isInside(nextX, nextY)) continue;
    const next = nextY * WIDTH + nextX;
    if (cells[next] === other) return true;
    if (cells[next] === id && heat[next] < CRUST_HEAT) return true;
    if (cells[next] === stone && heat[next] > 0) return true;
  }
  return false;
}

// The glow of new stone fades out. This takes much longer than anything moves there, so it
// has its own list of chunks and does not keep them awake.
const newStone = new Uint8Array(CHUNKS_X * CHUNKS_Y);

function setNewStone(x, y, id, warmth) {
  setCell(x, y, id);
  heat[y * WIDTH + x] = warmth;
  newStone[(y >> CHUNK_SHIFT) * CHUNKS_X + (x >> CHUNK_SHIFT)] = 1;
}

function coolStones() {
  for (let chunk = stepCount % SLOW_TURNS; chunk < newStone.length; chunk += SLOW_TURNS) {
    if (newStone[chunk] === 0) continue;
    newStone[chunk] = 0;
    redraw[chunk] = 1;
    const left = (chunk % CHUNKS_X) * CHUNK_SIZE;
    const top = ((chunk / CHUNKS_X) | 0) * CHUNK_SIZE;
    for (let y = top; y < Math.min(top + CHUNK_SIZE, HEIGHT); y++) {
      for (let x = left; x < Math.min(left + CHUNK_SIZE, WIDTH); x++) {
        const index = y * WIDTH + x;
        if (IS_STONE[cells[index]] === 0 || heat[index] === 0) continue;
        coolStone(x, y, index);
        newStone[chunk] = 1;
      }
    }
  }
}

// Now and then, hot lava that presses on it from above breaks through to the water and
// flows on.
const BREAK_CHANCE = 0.003 / UNIT_AREA;

function coolStone(x, y, index) {
  const pace = 0.85 + (colorIndex[index] & 255) / 850;
  heat[index] = Math.max(heat[index] - (SLOW_TURNS * pace) / (STONE_GLOW * 60), 0);
  if (Math.random() < 0.12) smoothStone(x, y, index);
  if (heat[index] < 0.4 || Math.random() > BREAK_CHANCE) return;

  const reach = Math.round(4 * UNIT);
  const above = (y - reach) * WIDTH + x;
  if (y < reach || cells[above] !== LAVA || heat[above] < 0.9) return;
  const side = randomSide();
  for (const [waterX, waterY] of [[x + side * reach, y], [x - side * reach, y], [x, y + reach]]) {
    if (!isInside(waterX, waterY) || cells[waterY * WIDTH + waterX] !== WATER) continue;
    breakOpen(x, y, reach);
    return;
  }
}

// Rounds off new stone: crumbs disappear, and small holes and notches close.
function smoothStone(x, y, index) {
  const warmth = heat[index];
  if (warmth < 0.6) {
    // Thin tips, and small pieces that are left behind when the lava has flowed away.
    if (countFirm(x, y, LAVA, 3, 2) < 18) transform(x, y, STEAM);
    else if (isCrumb(index)) meltStone(x, y);
    return;
  }
  if (countFirm(x, y, LAVA, 2) < 10) {
    meltStone(x, y);
    return;
  }
  const i = (Math.random() * 4) | 0;
  const nextX = x + NEIGHBOR_X[i];
  const nextY = y + NEIGHBOR_Y[i];
  if (!isInside(nextX, nextY)) return;
  const next = nextY * WIDTH + nextX;
  if (IS_LIQUID[cells[next]] === 0 || countFirm(nextX, nextY, -1, 1) < 5) return;
  setNewStone(nextX, nextY, cells[index], warmth);
}

// Back to cool lava. That gets hot again inside of lava, and sets or boils away in water.
function meltStone(x, y) {
  setCell(x, y, LAVA);
  heat[y * WIDTH + x] = SET_HEAT;
}

// Whether the cell belongs to a small piece that is not connected to other stone.
const CRUMB_SIZE = 12 * UNIT_AREA;
const piece = new Int32Array(CRUMB_SIZE);
const visited = new Uint32Array(CELL_COUNT); // The number of the last search that was here.
let searches = 0;

function isCrumb(start) {
  let size = 1;
  piece[0] = start;
  visited[start] = ++searches;
  for (let i = 0; i < size; i++) {
    const x = piece[i] % WIDTH;
    const y = (piece[i] / WIDTH) | 0;
    for (let side = 0; side < 4; side++) {
      const nextX = x + NEIGHBOR_X[side];
      const nextY = y + NEIGHBOR_Y[side];
      if (!isInside(nextX, nextY)) return false;
      const next = nextY * WIDTH + nextX;
      if (visited[next] === searches || !isSolid(cells[next])) continue;
      if (size === CRUMB_SIZE) return false;
      visited[next] = searches;
      piece[size++] = next;
    }
  }
  return true;
}

function breakOpen(centerX, centerY, radius) {
  for (let y = centerY - radius; y <= centerY + radius; y++) {
    for (let x = centerX - radius; x <= centerX + radius; x++) {
      if ((x - centerX) ** 2 + (y - centerY) ** 2 > radius * radius || !isInside(x, y)) continue;
      const index = y * WIDTH + x;
      // Only new stone. Walls that were drawn have no heat.
      if (IS_STONE[cells[index]] === 0 || heat[index] === 0) continue;
      setCell(x, y, LAVA);
      heat[index] = 0.85;
    }
  }
}

// What can be seen where lava and water meet, besides the steam.
function sizzle(x, y, waterX, waterY) {
  const warmth = heat[y * WIDTH + x];
  addLight(lightPulses, waterX, waterY, (LAVA * COLORS_PER_ROW + 200) * 3, 0.1 * warmth / UNIT_AREA);
  if (Math.random() < 0.10 / UNIT) addBubble(waterX, waterY, 2, 2, 0.6);
  if (Math.random() > 0.05 / UNIT) return;
  // Sparks need air above them.
  let top = Math.min(y, waterY);
  const highest = Math.max(top - 7 * UNIT, 0);
  while (top > highest && cells[top * WIDTH + x] !== EMPTY) top--;
  if (cells[top * WIDTH + x] === EMPTY) addSpark(x, top, 0.6);
}

// --- Fire, steam and smoke -------------------------------------------------

// Soft puffs that rise through the air. They are not part of the grid, so they never
// get in the way of sand or water, but they react with the cells they touch.
const MAX_PUFFS = MATERIALS.reduce((sum, { air }) => sum + (air ? air.limit : 0), 0);
const puffKind = new Uint8Array(MAX_PUFFS); // Index of the material.
const puffX = new Float32Array(MAX_PUFFS);
const puffY = new Float32Array(MAX_PUFFS);
const puffSpeedX = new Float32Array(MAX_PUFFS); // Cells per step.
const puffSpeedY = new Float32Array(MAX_PUFFS);
const puffAge = new Float32Array(MAX_PUFFS); // 0 to 1.
const puffPace = new Float32Array(MAX_PUFFS); // Added to the age in each step.
const puffPhase = new Float32Array(MAX_PUFFS);
let puffCount = 0;
const puffsOfKind = new Uint16Array(MATERIALS.length);

function addPuff(id, x, y) {
  const { air } = MATERIALS[id];
  if (puffsOfKind[id] >= air.limit) return;
  puffsOfKind[id]++;
  const i = puffCount++;
  puffKind[i] = id;
  puffX[i] = x + Math.random();
  puffY[i] = y + Math.random();
  puffSpeedX[i] = randomSpread() * air.sway * UNIT;
  puffSpeedY[i] = -air.speed * (0.3 + Math.random() * 0.3) * UNIT;
  puffAge[i] = 0;
  puffPace[i] = 1 / (LIFETIME[id] * (0.7 + Math.random() * 0.6));
  puffPhase[i] = Math.random() * Math.PI * 2;
}

function removePuff(i) {
  puffsOfKind[puffKind[i]]--;
  puffCount--;
  // The last one takes its place.
  for (const array of [puffKind, puffX, puffY, puffSpeedX, puffSpeedY, puffAge, puffPace, puffPhase]) {
    array[i] = array[puffCount];
  }
}

function updatePuffs() {
  for (let i = puffCount - 1; i >= 0; i--) {
    const id = puffKind[i];
    const { speed, sway } = MATERIALS[id].air;
    puffAge[i] += puffPace[i];
    puffPhase[i] += 0.05;
    puffSpeedY[i] += (-speed * UNIT - puffSpeedY[i]) * 0.06;
    puffSpeedX[i] += (Math.sin(puffPhase[i]) * sway * UNIT - puffSpeedX[i]) * 0.05;
    if (puffAge[i] >= 1 || puffY[i] < 0) {
      endPuff(i, id);
      continue;
    }
    if (!movePuff(i)) {
      removePuff(i);
      continue;
    }
    const x = puffX[i] | 0;
    const y = puffY[i] | 0;
    if (touchCell(id, x, y)) {
      removePuff(i);
      continue;
    }
    if (LIGHT[id] !== 0) {
      addLight(lightPulses, x, y, (id * COLORS_PER_ROW + 150) * 3, LIGHT[id] * (1 - puffAge[i]));
    }
  }
}

function isOpenForPuffs(x, y) {
  if (!isInside(x, y)) return false;
  const id = cells[y * WIDTH + x];
  return id === EMPTY || IS_LIQUID[id] !== 0;
}

// Rises, or slides along whatever is in the way. Returns false if it is enclosed.
function movePuff(i) {
  const x = puffX[i];
  const y = puffY[i];
  let nextX = x + puffSpeedX[i];
  const nextY = y + puffSpeedY[i];
  if (nextY < 0 || isOpenForPuffs(nextX | 0, nextY | 0)) {
    puffX[i] = Math.min(Math.max(nextX, 0), WIDTH - 1);
    puffY[i] = nextY;
    return nextX >= 0 && nextX < WIDTH;
  }
  const side = puffSpeedX[i] < 0 ? -1 : 1;
  nextX = x + side * 0.5 * UNIT;
  if (isOpenForPuffs(nextX | 0, y | 0)) puffX[i] = nextX;
  else puffSpeedX[i] *= -1;
  puffSpeedY[i] *= 0.7;
  puffAge[i] += 0.02; // Does not gather below a ceiling.
  return isOpenForPuffs(x | 0, y | 0);
}

// Lets a puff react with a cell. Returns true if this uses up the puff.
function touchCell(id, x, y) {
  if (!isInside(x, y)) return false;
  const reactions = reactionsOfPair[id * MATERIALS.length + cells[y * WIDTH + x]];
  if (reactions !== null) {
    for (const { chance, turnsInto, otherInto } of reactions) {
      if (Math.random() >= chance) continue;
      if (otherInto >= 0) transform(x, y, otherInto);
      if (turnsInto < 0) continue;
      if (turnsInto !== EMPTY) addPuff(turnsInto, x, y);
      return true;
    }
  }
  reactFar(x, y, id);
  return false;
}

function endPuff(i, id) {
  const x = puffX[i] | 0;
  const y = puffY[i] | 0;
  removePuff(i);
  if (!isInside(x, y)) return;
  for (const { chance, turnsInto } of ownReactions[id]) {
    if (Math.random() >= chance) continue;
    if (MATERIALS[turnsInto].air) addPuff(turnsInto, x, y);
    else addDrop(turnsInto, x, y);
    return;
  }
}

// A small, round drop, for example of steam that has cooled down.
function addDrop(id, centerX, centerY) {
  const radius = 0.8 * UNIT;
  const reach = Math.ceil(radius);
  for (let y = centerY - reach; y <= centerY + reach; y++) {
    for (let x = centerX - reach; x <= centerX + reach; x++) {
      if ((x - centerX) ** 2 + (y - centerY) ** 2 > radius * radius) continue;
      if (isInside(x, y) && cells[y * WIDTH + x] === EMPTY) setCell(x, y, id);
    }
  }
}

// A few sparks fly up from fire and boiling water. They are only drawn.
const MAX_SPARKS = 36;
const sparks = []; // { x, y, size, speedX, speedY, phase, age, pace }
const SPARK_CHANCE = 0.0007; // For each flame in each step.

function addSpark(x, y, speed = 1) {
  if (sparks.length >= MAX_SPARKS) return;
  sparks.push({ x, y, speedX: randomSpread() * 0.35 * UNIT,
    speedY: -(0.7 + Math.random() * 0.6) * speed * UNIT, phase: Math.random() * 6, age: 0,
    pace: 1 / ((60 + Math.random() * 70) * speed) });
}

function updateSparks() {
  if (Math.random() < puffsOfKind[FIRE] * SPARK_CHANCE) {
    const i = (Math.random() * puffCount) | 0;
    if (puffKind[i] === FIRE) addSpark(puffX[i], puffY[i]);
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const spark = sparks[i];
    spark.age += spark.pace;
    spark.size = Math.min(1.6 * (1 - spark.age), 1) * UNIT;
    spark.phase += 0.11;
    spark.speedY *= 0.99;
    spark.x += spark.speedX + Math.sin(spark.phase) * 0.22 * UNIT;
    spark.y += spark.speedY;
    const x = Math.floor(spark.x);
    const y = Math.floor(spark.y);
    if (spark.age >= 1 || !isInside(x, y) || cells[y * WIDTH + x] !== EMPTY) sparks.splice(i, 1);
  }
}

// --- Ripples and auto mode -------------------------------------------------

// Waves on liquid surfaces: one height and one speed per unit of width, which
// pull on their neighbors like a row of springs. They only change how liquid is
// drawn.
const WAVE_COUNT = Math.ceil(WIDTH / UNIT);
const waveHeight = new Float32Array(WAVE_COUNT);
const waveSpeed = new Float32Array(WAVE_COUNT);
const MAX_WAVE = 2.5;
let waveTime = 0;

// The push swings up and down, so a steady stream sends out one wave after
// another instead of just pressing the surface down.
function addRipple(x, strength) {
  strength *= Math.sin(waveTime * 0.13);
  const center = (x / UNIT) | 0;
  for (let i = Math.max(center - 3, 0); i <= Math.min(center + 3, WAVE_COUNT - 1); i++) {
    waveSpeed[i] -= strength * (1 - Math.abs(i - center) / 4);
  }
}

function updateWaves() {
  waveTime++;
  for (let x = 0; x < WAVE_COUNT; x++) {
    const left = waveHeight[Math.max(x - 1, 0)];
    const right = waveHeight[Math.min(x + 1, WAVE_COUNT - 1)];
    const pull = (left + right - 2 * waveHeight[x]) * 0.25 - waveHeight[x] * 0.004;
    const speed = (waveSpeed[x] + pull) * 0.985;
    waveSpeed[x] = Math.abs(speed) > 1e-6 ? speed : 0;
  }
  for (let x = 0; x < WAVE_COUNT; x++) {
    const height = waveHeight[x] + waveSpeed[x];
    waveHeight[x] = Math.abs(height) > 1e-6 ? Math.min(Math.max(height, -MAX_WAVE), MAX_WAVE) : 0;
  }
}

// Auto mode: a few streams wander from side to side. When the sand gets close
// to the top, it sinks through the floor like in an hourglass.
const AUTO_STREAM_SIZE = 6 * UNIT; // Diameter in cells.
const AUTO_STREAM_FLOW = 4 * UNIT_AREA; // Grains per step for each stream.
let autoMode = false;
let autoSteps = 0;
let isDraining = false;
let drainSpeed = 0; // Grows from 0 to 1, so draining starts gently.
let stepsSinceDrained = 0;
const drainOffset = new Float32Array(WIDTH); // Pending movement per column.

function updateAuto() {
  autoSteps++;
  const streams = Math.max(2, Math.round(WIDTH / UNIT / 160));

  if (isDraining) {
    drainFloor(streams);
    return;
  }
  for (let i = 0; i < streams; i++) {
    // Two slow waves of different length never repeat in the same way.
    const time = autoSteps / 60;
    const sway = Math.sin(time * 0.21 + i * 2.1) * 0.75 + Math.sin(time * 0.093 + i * 4) * 0.25;
    const x = (WIDTH / streams) * (i + 0.5 + sway * 0.55);
    const phase = (time / COLOR_CYCLE + i / streams) % 1;
    sprayLine(SAND, AUTO_STREAM_SIZE, x, 3 * UNIT, x, 3 * UNIT, AUTO_STREAM_FLOW, phase);
  }
  if (autoSteps % 30 === 0 && isNearlyFull()) {
    isDraining = true;
    drainSpeed = 0;
    stepsSinceDrained = 0;
    drainOffset.fill(0);
  }
}

// True if resting particles have reached the top and fill most of the screen.
function isNearlyFull() {
  const topRow = Math.floor(HEIGHT * 0.14);
  let count = 0;
  for (let index = topRow * WIDTH; index < (topRow + 1) * WIDTH; index++) {
    if (grounded[index] !== 0 && velocityY[index] < UNIT) count++;
  }
  if (count < 8 * UNIT) return false;

  let filled = 0;
  for (let index = 0; index < CELL_COUNT; index++) if (cells[index] !== EMPTY) filled++;
  return filled > CELL_COUNT * 0.5;
}

// Lowers whole columns, which keeps the color layers intact. Columns near a
// funnel sink faster, so the layers bend toward it.
function drainFloor(funnels) {
  drainSpeed = Math.min(drainSpeed + 1 / 240, 1);
  stepsSinceDrained++;
  let mostCells = 1;
  for (let x = 0; x < WIDTH; x++) {
    const funnel = 0.5 - 0.5 * Math.cos(((x + 0.5) / WIDTH) * funnels * Math.PI * 2);
    drainOffset[x] += drainSpeed * (0.22 + 0.3 * funnel) * UNIT;
    mostCells = Math.max(mostCells, drainOffset[x]);
  }
  for (; mostCells >= 1; mostCells--) lowerColumns();
  // Start again once nothing has reached the floor for a while.
  if (stepsSinceDrained > 90) isDraining = false;
}

// Moves everything that rests on the floor down by one cell, up to the first
// gap or wall, in every column that is due. Going row by row is much faster than
// column by column, because neighbors in a row are also neighbors in memory.
const sinkingColumns = new Uint16Array(WIDTH);

function lowerColumns() {
  let count = 0;
  for (let x = 0; x < WIDTH; x++) {
    if (drainOffset[x] < 1) continue;
    drainOffset[x] -= 1;
    if (IS_FIXED[cells[(HEIGHT - 1) * WIDTH + x]] === 0) sinkingColumns[count++] = x;
  }
  if (count > 0) stepsSinceDrained = 0;

  for (let y = HEIGHT - 1; count > 0; y--) {
    const row = y * WIDTH;
    const chunkRow = (y >> CHUNK_SHIFT) * CHUNKS_X;
    let remaining = 0;
    for (let i = 0; i < count; i++) {
      const x = sinkingColumns[i];
      const to = row + x;
      const from = to - WIDTH;
      redraw[chunkRow + (x >> CHUNK_SHIFT)] = 1;
      if (y === 0 || IS_FIXED[cells[from]] !== 0) {
        removeCell(x, y); // The top of this column.
        continue;
      }
      cells[to] = cells[from];
      grounded[to] = grounded[from];
      colorIndex[to] = colorIndex[from];
      heat[to] = heat[from];
      velocityX[to] = velocityX[from];
      velocityY[to] = velocityY[from];
      sinkingColumns[remaining++] = x;
    }
    count = remaining;
  }
}

// --- Rendering: grid to image ----------------------------------------------

// The grid is drawn into this image, one pixel per cell. It is scaled up without
// smoothing, so every grain keeps crisp edges. Empty cells are transparent. Liquid
// cells only hold a mark, because the shaders below draw all liquids.
const pixels = new Uint32Array(CELL_COUNT); // One number per pixel.
const pixelBytes = new Uint8Array(pixels.buffer);

function packColor(red, green, blue, alpha) {
  return ((alpha << 24) | (blue << 16) | (green << 8) | red) >>> 0;
}

// Ready-made pixels for everything that has cooled down or never glows.
const SETTLED_BRIGHTNESS = 0.94;
const TRAIL_ALPHA = 180; // Trails are never more opaque than this.
// Marks for liquid cells, stored as alpha. Trails never get this transparent. Red holds the
// material and green the temperature of lava.
const RESTING_LIQUID = 1;
const FALLING_LIQUID = 2;
// Marks for stone and wood, which are also drawn by the shaders. Next to sand they are drawn
// as full cells, so there is no gap below it. Red holds how burnt the wood is or how new the
// stone is, green the direction of the grain.
const STONE = 250;
const STONE_BELOW_SAND = 251;
const WOOD = 252;
const WOOD_BELOW_SAND = 253;

function isSolidMark(alpha) {
  return alpha >= STONE && alpha <= WOOD_BELOW_SAND;
}
const pixelTable = new Uint32Array(colorTable.length / 3);
for (let i = 0; i < pixelTable.length; i++) {
  const id = Math.min((i / COLORS_PER_ROW) | 0, MATERIALS.length);
  const material = MATERIALS[id] || MATERIALS[SAND];
  const brightness = material.glow ? SETTLED_BRIGHTNESS : 1;
  pixelTable[i] = packColor(colorTable[i * 3] * brightness, colorTable[i * 3 + 1] * brightness,
    colorTable[i * 3 + 2] * brightness, 255);
}

// Light is collected in a much smaller image, blurred and drawn behind the grains
// and on top of liquids. It has a margin around the grid, so the glow does not end at the edge
// of the picture.
const LIGHT_SCALE = 8; // Grid cells per light cell, half a chunk.
const LIGHT_MARGIN = 12; // Light cells.
const lightWidth = CHUNKS_X * 2 + LIGHT_MARGIN * 2;
const lightHeight = CHUNKS_Y * 2 + LIGHT_MARGIN * 2;
const lightBytes = new Uint8Array(lightWidth * lightHeight * 4); // Ready to be drawn.

// Red, green and blue for each light cell.
const lightSize = lightWidth * lightHeight * 3;
const lightSource = new Float32Array(lightSize); // Light of the grains in each cell.
const lightPulses = new Float32Array(lightSize); // Short flashes that fade out.
const light = new Float32Array(lightSize); // Follows both with a delay.
const lightCore = new Float32Array(lightSize); // Slightly blurred.
const lightHalo = new Float32Array(lightSize); // Strongly blurred.
const lightSpare = new Float32Array(lightSize);

function getLightCell(x, y) {
  return ((((y / LIGHT_SCALE) | 0) + LIGHT_MARGIN) * lightWidth +
    ((x / LIGHT_SCALE) | 0) + LIGHT_MARGIN) * 3;
}

function addLight(target, x, y, color, amount) {
  const index = getLightCell(x, y);
  target[index] += colorTable[color] * amount;
  target[index + 1] += colorTable[color + 1] * amount;
  target[index + 2] += colorTable[color + 2] * amount;
}

const TRAIL = 0.72; // How much of a light trail is left after one step.
const upload = new Uint8Array(CHUNKS_X * CHUNKS_Y); // Chunks with new pixels.
const reshaped = new Uint8Array(CHUNKS_X * CHUNKS_Y).fill(1); // Liquid or its limits changed.
const restoned = new Uint8Array(CHUNKS_X * CHUNKS_Y).fill(1); // Stone was added or erased.
let hasStone = false; // True if there may be stone or wood.
// Other values in "restoned": only the glow of embers or of new stone has changed.
const GLOWING = 2;
const FADING = 3; // This does not affect the outline.
const fading = new Uint8Array(CHUNKS_X * CHUNKS_Y); // One of these two, until it is drawn.
const rewarmed = new Uint8Array(CHUNKS_X * CHUNKS_Y).fill(1); // Lava or stone has cooled down.
let frameCount = 0;
const COOLING = 2; // Value in "redraw": nothing but cooling grains.
const waitedSteps = new Float32Array(CHUNKS_X * CHUNKS_Y); // Since a chunk was skipped.
let hasLava = false; // True if there may be lava.
let hasGrains = false; // True if there may be glowing grains.

// How the current frame changes heat and trails, see renderGrid().
let trailLeft = 0;
let cooling = 0;
let heating = 0;

// Draws every chunk that has changed since the last frame. Settled areas are
// skipped, because their pixels and their light are still correct. "steps" is
// the time since the last frame in physics steps.
function renderGrid(steps) {
  const simulatedSteps = paused ? 0 : steps; // Glowing stops while paused.
  trailLeft = Math.pow(TRAIL, steps);
  heating = 1 - Math.pow(0.85, simulatedSteps);
  updateTwinkles(simulatedSteps);
  frameCount++;

  for (let chunkY = 0; chunkY < CHUNKS_Y; chunkY++) {
    for (let chunkX = 0; chunkX < CHUNKS_X; chunkX++) {
      const chunk = chunkY * CHUNKS_X + chunkX;
      // This glow changes slowly, so only every fourth row of chunks is drawn in each frame.
      if (fading[chunk] !== 0 && (chunkY + frameCount) % 4 === 0) {
        if (restoned[chunk] === 0) restoned[chunk] = fading[chunk];
        fading[chunk] = 0;
      }
      if (redraw[chunk] === 0 && awakeNext[chunk] === 0) continue;
      // Slowly cooling grains that lie still are only drawn in every other frame.
      if (awakeNext[chunk] === 0 && redraw[chunk] === COOLING && waitedSteps[chunk] === 0) {
        waitedSteps[chunk] = simulatedSteps;
        continue;
      }
      cooling = Math.pow(0.986, simulatedSteps + waitedSteps[chunk]);
      waitedSteps[chunk] = 0;
      redraw[chunk] = 0;
      upload[chunk] = 1;
      drawChunk(chunkX, chunkY, chunk);
    }
  }
  drawTwinkles();

  // Copy the new pixels, at most one rectangle per row of chunks.
  for (let chunkY = 0; chunkY < CHUNKS_Y; chunkY++) {
    const row = chunkY * CHUNKS_X;
    let first = 0;
    let last = CHUNKS_X - 1;
    while (first <= last && upload[row + first] === 0) first++;
    while (last > first && upload[row + last] === 0) last--;
    if (first > last) continue;
    const left = first * CHUNK_SIZE;
    const top = chunkY * CHUNK_SIZE;
    if (renderer !== null) {
      uploadGrid(left, top, Math.min((last + 1) * CHUNK_SIZE, WIDTH) - left,
        Math.min(CHUNK_SIZE, HEIGHT - top));
    }
  }
  upload.fill(0);
  updateLight(steps);
  updatePools(steps);
}

function drawChunk(chunkX, chunkY, chunk) {
  const left = chunkX * CHUNK_SIZE;
  const top = chunkY * CHUNK_SIZE;
  const right = Math.min(left + CHUNK_SIZE, WIDTH);
  const bottom = Math.min(top + CHUNK_SIZE, HEIGHT);
  const lightCell = getLightCell(left, top);
  lightSource.fill(0, lightCell, lightCell + 6);
  lightSource.fill(0, lightCell + lightWidth * 3, lightCell + lightWidth * 3 + 6);
  let isChanging = false; // True if it has to be drawn again in the next frame.
  let isCooling = false;
  let isReshaped = false;

  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const index = y * WIDTH + x;
      const id = cells[index];
      const oldAlpha = pixels[index] >>> 24;
      if (IS_GLOWING[id] !== 0) {
        if (oldAlpha < STONE) isReshaped = true;
        if (isSolidMark(oldAlpha)) restoned[chunk] = 1;
        if (heat[index] === 0 && velocityY[index] <= FALLING_SPEED) {
          pixels[index] = pixelTable[colorIndex[index]]; // Most grains are settled.
        } else {
          drawHotGrain(x, y, index);
          if (velocityY[index] > FALLING_SPEED) isChanging = true;
          else isCooling = true;
        }
      } else if (id === EMPTY) {
        if (oldAlpha === 0) continue;
        if (oldAlpha >= STONE || oldAlpha <= FALLING_LIQUID) isReshaped = true;
        if (isSolidMark(oldAlpha)) {
          restoned[chunk] = 1;
          pixels[index] = 0; // Stone and wood leave no trail.
          continue;
        }
        // Fade out the grain or trail that was here before.
        const faded = Math.min(oldAlpha, TRAIL_ALPHA) * trailLeft;
        if (faded < 8) {
          pixels[index] = 0;
        } else {
          pixels[index] = (pixels[index] & 0xffffff) | (faded << 24);
          isChanging = true;
        }
      } else if (IS_LIQUID[id] !== 0) {
        // Drops are drawn differently, also single ones that have landed.
        const isDrop = grounded[index] === 0 || (x > 0 && x < WIDTH - 1 &&
          cells[index - 1] === EMPTY && cells[index + 1] === EMPTY);
        let mark = id | ((isDrop ? FALLING_LIQUID : RESTING_LIQUID) << 24);
        if (IS_MOLTEN[id] !== 0) mark |= (heat[index] * 255) << 8;
        const oldMark = pixels[index];
        if (oldMark === mark) continue;
        if (isSolidMark(oldAlpha)) restoned[chunk] = 1;
        pixels[index] = mark;
        if (IS_MOLTEN[id] !== 0) {
          hasLava = true;
          rewarmed[chunk] = 1;
        }
        // Another temperature does not change the shape.
        if (((oldMark ^ mark) & 0xff0000ff) !== 0) isReshaped = true;
      } else {
        if (oldAlpha < STONE) isReshaped = true;
        const isWood = IS_WOOD[id] !== 0;
        if (isWood || IS_STONE[id] !== 0) {
          hasStone = true;
          const touchesSand = (y > 0 && IS_GRAIN[cells[index - WIDTH]] !== 0) ||
            (x > 0 && IS_GRAIN[cells[index - 1]] !== 0) ||
            (x < WIDTH - 1 && IS_GRAIN[cells[index + 1]] !== 0);
          const mark = isWood ? WOOD : STONE;
          if ((oldAlpha & 254) !== mark) restoned[chunk] = 1;
          let color = 0;
          if (isWood) {
            color = ((getBurn(index) * 255) | 0) | ((colorIndex[index] & 1) << 15);
            if (id === EMBERS) fading[chunk] = GLOWING;
            else if ((pixels[index] & 0xffff) !== color) restoned[chunk] = 1;
          } else {
            color = Math.ceil(heat[index] * 255);
            if ((pixels[index] & 0xff) !== color || (oldAlpha & 254) !== mark) markFading(chunkY, chunk, y - top);
          }
          pixels[index] = ((mark + (touchesSand ? 1 : 0)) << 24) | color;
        } else {
          if (isSolidMark(oldAlpha)) restoned[chunk] = 1;
          pixels[index] = pixelTable[colorIndex[index]];
        }
      }
    }
  }
  if (isReshaped) reshaped[chunk] = 1;

  for (let y = top; y < bottom; y += LIGHT_SCALE) {
    for (let x = left; x < right; x += LIGHT_SCALE) measureLightCell(x, y);
  }

  if (isChanging) redraw[chunk] = 1;
  else if (isCooling) redraw[chunk] = COOLING;
}

// The glow of new stone reaches a little into the next chunk.
function markFading(chunkY, chunk, row) {
  rewarmed[chunk] = 1;
  if (fading[chunk] === 0) fading[chunk] = FADING;
  const next = row < 4 && chunkY > 0 ? chunk - CHUNKS_X :
    row >= CHUNK_SIZE - 4 && chunkY < CHUNKS_Y - 1 ? chunk + CHUNKS_X : chunk;
  if (fading[next] === 0) fading[next] = FADING;
}

// The light of lava and of new stone at every temperature: red, green and blue. The cooler
// it is, the weaker and the more red it gets.
const NEW_STONE_LIGHT = 0.18;
const lavaLight = new Float32Array(256 * 3);
const stoneLight = new Float32Array(256 * 3);
for (let i = 0; i < 256 * 3; i++) {
  const warmth = Math.floor(i / 3) / 255;
  const glow = Math.max((warmth - SET_HEAT) / (1 - SET_HEAT), 0) ** 2;
  const position = 150 + Math.round((1 - glow) * 105);
  lavaLight[i] = colorTable[(LAVA * COLORS_PER_ROW + position) * 3 + (i % 3)] * glow * LIGHT[LAVA];
  stoneLight[i] = colorTable[(LAVA * COLORS_PER_ROW + 255) * 3 + (i % 3)] * warmth ** 2 * NEW_STONE_LIGHT;
}

// Settled grains give off a permanent light. It depends on their average color
// and only a little on their number, so a thin layer glows too and a big pile
// does not get brighter and brighter. Looking at every other grain, like the
// black squares of a chessboard, is exact enough and saves time. Also measures how
// much of the light cell is liquid.
function measureLightCell(left, top) {
  const right = Math.min(left + LIGHT_SCALE, WIDTH);
  const bottom = Math.min(top + LIGHT_SCALE, HEIGHT);
  let red = 0;
  let green = 0;
  let blue = 0;
  let count = 0;
  let hotRed = 0;
  let hotGreen = 0;
  let hotBlue = 0;
  let hotCount = 0;
  let liquids = 0;
  let empties = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = left + ((y - top) & 1); x < right; x += 2) {
      const index = y * WIDTH + x;
      const id = cells[index];
      if (id === EMPTY) empties++;
      else if (IS_LIQUID[id] !== 0) liquids++;
      const isNewStone = IS_STONE[id] !== 0 && heat[index] !== 0;
      if (id === LAVA || isNewStone) {
        const table = isNewStone ? stoneLight : lavaLight;
        const level = ((heat[index] * 255) | 0) * 3;
        hotRed += table[level];
        hotGreen += table[level + 1];
        hotBlue += table[level + 2];
        hotCount++;
        continue;
      }
      if (LIGHT[id] !== 0) {
        const strength = LIGHT[id] * (id === EMBERS ? Math.max(getBurn(index) * 2 - 1, 0) : 1);
        const color = (id * COLORS_PER_ROW + 150) * 3;
        hotRed += colorTable[color] * strength;
        hotGreen += colorTable[color + 1] * strength;
        hotBlue += colorTable[color + 2] * strength;
        hotCount++;
        continue;
      }
      if (IS_GLOWING[id] === 0 || velocityY[index] > FALLING_SPEED) continue;
      const color = colorIndex[index] * 3;
      red += colorTable[color];
      green += colorTable[color + 1];
      blue += colorTable[color + 2];
      count++;
    }
  }
  liquidShare[(top / LIGHT_SCALE) * CHUNKS_X * 2 + left / LIGHT_SCALE] =
    liquids + empties > 0 ? liquids / (liquids + empties) : -1;
  const target = getLightCell(left, top);
  if (hotCount > 0) {
    const amount = Math.sqrt(hotCount * 2) / LIGHT_SCALE / hotCount;
    lightSource[target] += hotRed * amount;
    lightSource[target + 1] += hotGreen * amount;
    lightSource[target + 2] += hotBlue * amount;
  }
  if (count === 0) return;
  hasGrains = true;
  const coverage = Math.sqrt(count * 2) / LIGHT_SCALE; // 1 for a full light cell.
  const amount = (coverage * RESTING_GLOW) / count;
  lightSource[target] += red * amount;
  lightSource[target + 1] += green * amount;
  lightSource[target + 2] += blue * amount;
}

// Draws a grain that is falling or cooling down. It is brighter than a settled
// one, but keeps its color.
const FALLING_SPEED = 1.5 * UNIT;

// Ready-made pixels for every color at every warmth.
const HOT_LEVELS = 32;
const hotPixels = new Uint32Array(pixelTable.length * HOT_LEVELS);
for (let i = 0; i < hotPixels.length; i++) {
  const color = ((i / HOT_LEVELS) | 0) * 3;
  const brightness = mix(SETTLED_BRIGHTNESS, 1.12, (i % HOT_LEVELS) / (HOT_LEVELS - 1));
  hotPixels[i] = packColor(
    Math.min(colorTable[color] * brightness, 255),
    Math.min(colorTable[color + 1] * brightness, 255),
    Math.min(colorTable[color + 2] * brightness, 255), 255);
}

function drawHotGrain(x, y, index) {
  // Liquid cools grains down, even while they are still sinking.
  const isFalling = velocityY[index] > FALLING_SPEED &&
    (y === 0 || IS_LIQUID[cells[index - WIDTH]] === 0);
  let warmth = heat[index];
  if (isFalling) warmth += (1 - warmth) * heating;
  else warmth = warmth < 0.004 ? 0 : warmth * cooling;
  heat[index] = warmth;

  const color = colorIndex[index] * 3;
  const pixel = hotPixels[colorIndex[index] * HOT_LEVELS + ((warmth * (HOT_LEVELS - 1) + 0.5) | 0)];
  pixels[index] = pixel;
  addLight(lightSource, x, y, color, ((isFalling ? 0.6 : 0.05) / UNIT_AREA) * warmth * warmth);
  if (isFalling) drawTrail(x, y, index, pixel & 0xffffff);
}

// Fills the gap to the previous position of a falling grain, so its trail is one
// line of light instead of separate dots.
function drawTrail(x, y, index, color) {
  const speed = velocityY[index];
  const length = Math.min(Math.ceil(speed), y);
  const slope = velocityX[index] / speed;
  for (let i = 1; i <= length; i++) {
    const trailX = x - Math.round(slope * i);
    if (trailX < 0 || trailX >= WIDTH) return;
    const trailIndex = (y - i) * WIDTH + trailX;
    if (cells[trailIndex] !== EMPTY) return;
    const alpha = (TRAIL_ALPHA * (1 - i / (length + 1))) | 0;
    if (alpha <= pixels[trailIndex] >>> 24) continue;
    pixels[trailIndex] = color | (alpha << 24);
    // The trail may reach into a chunk where nothing else happens.
    const chunk = ((y - i) >> CHUNK_SHIFT) * CHUNKS_X + (trailX >> CHUNK_SHIFT);
    redraw[chunk] = 1;
    upload[chunk] = 1;
  }
}

// --- Rendering: light ------------------------------------------------------

// A few settled grains light up softly: { index, age, duration } in steps.
const twinkles = [];
const TWINKLE_CHANCE = 0.4 * UNIT; // Attempts per step at a random cell.

function redrawCell(index) {
  const y = (index / WIDTH) | 0;
  redraw[(y >> CHUNK_SHIFT) * CHUNKS_X + ((index % WIDTH) >> CHUNK_SHIFT)] = 1;
}

function updateTwinkles(steps) {
  for (let i = randomRound(TWINKLE_CHANCE * steps); i > 0; i--) {
    const index = (Math.random() * CELL_COUNT) | 0;
    if (IS_GLOWING[cells[index]] !== 0 && heat[index] < 0.1) {
      twinkles.push({ index, age: 0, duration: 90 + Math.random() * 90 });
    }
  }
  for (let i = twinkles.length - 1; i >= 0; i--) {
    const twinkle = twinkles[i];
    const { index } = twinkle;
    twinkle.age += steps;
    redrawCell(index); // Restores the grain below, also after the last frame.
    if (twinkle.age >= twinkle.duration || IS_GLOWING[cells[index]] === 0) {
      twinkles.splice(i, 1);
      continue;
    }
    twinkle.strength = Math.sin((twinkle.age / twinkle.duration) * Math.PI) ** 2;
    addLight(lightPulses, index % WIDTH, (index / WIDTH) | 0, colorIndex[index] * 3,
      twinkle.strength * 0.01 * steps);
  }
}

function drawTwinkles() {
  for (const { index, strength } of twinkles) {
    const color = colorIndex[index] * 3;
    const brighten = (value) => mix(value * SETTLED_BRIGHTNESS, value * 0.6 + 102, strength);
    pixels[index] = packColor(brighten(colorTable[color]), brighten(colorTable[color + 1]),
      brighten(colorTable[color + 2]), 255);
  }
}

// One blur pass over rows or columns. "stride" is the distance between samples
// in light cells: larger strides reach further at the same cost. The margin
// stays dark at its outer edge, so cells without neighbors are skipped.
let litStart = 0; // Only the rows that light can reach are calculated.
let litEnd = lightSize;

function blurLight(source, target, stride, alongRows) {
  const offset = (alongRows ? stride : stride * lightWidth) * 3;
  const last = Math.min(litEnd, lightSize - offset);
  target.fill(0, litStart, litEnd);
  for (let i = Math.max(litStart, offset); i < last; i++) {
    target[i] = source[i] * 0.5 + (source[i - offset] + source[i + offset]) * 0.25;
  }
}

// Values that fade out must end at zero. Otherwise they become so small that the
// processor needs a slow special mode for them, which takes several times as long.
const TINY = 0.001;

const RESTING_GLOW = 0.75; // Strength of the light of settled grains.

function updateLight(steps) {
  // Light follows its sources with a delay, so it never flickers.
  const follow = 1 - Math.pow(0.84, steps);
  const fade = Math.pow(0.95, steps);
  let firstLit = lightSize;
  let lastLit = -1;
  for (let i = 0; i < lightSize; i++) {
    const value = light[i] + (lightSource[i] + lightPulses[i] - light[i]) * follow;
    light[i] = 0;
    if (value > TINY) {
      light[i] = value;
      if (firstLit === lightSize) firstLit = i;
      lastLit = i;
    }
    lightPulses[i] = lightPulses[i] > TINY ? lightPulses[i] * fade : 0;
  }

  // Rows with light, those around them that the blur reaches, and those that were lit
  // in the last frame, so nothing old stays there.
  const rowSize = lightWidth * 3;
  const isDark = lastLit < 0;
  const start = isDark ? lightSize : Math.max(Math.floor(firstLit / rowSize) - LIGHT_MARGIN, 0) * rowSize;
  const end = isDark ? 0 : Math.min((Math.floor(lastLit / rowSize) + 1 + LIGHT_MARGIN) * rowSize, lightSize);
  litStart = Math.min(start, litStart);
  litEnd = Math.max(end, litEnd);
  if (litEnd <= litStart) return;

  // A small blur gives a bright core and a wide one a soft halo around it.
  blurLight(light, lightSpare, 1, true);
  blurLight(lightSpare, lightCore, 1, false);
  lightHalo.set(lightCore.subarray(litStart, litEnd), litStart);
  for (const stride of [1, 2, 3, 5]) {
    blurLight(lightHalo, lightSpare, stride, true);
    blurLight(lightSpare, lightHalo, stride, false);
  }

  for (let i = litStart, pixel = (litStart / 3) * 4; i < litEnd; i += 3, pixel += 4) {
    const red = lightCore[i] * 0.7 + lightHalo[i] * 1.3;
    const green = lightCore[i + 1] * 0.7 + lightHalo[i + 1] * 1.3;
    const blue = lightCore[i + 2] * 0.7 + lightHalo[i + 2] * 1.3;
    // Compresses strong light by its brightest channel, which keeps its color.
    const strength = 190 / (Math.max(red, green, blue) + 120);
    lightBytes[pixel] = red * strength;
    lightBytes[pixel + 1] = green * strength;
    lightBytes[pixel + 2] = blue * strength;
  }
  litStart = start;
  litEnd = end;
}

// --- Rendering: pools and bubbles ------------------------------------------

// Depth of the water for each light cell: { depth, thickness } in grid cells. The
// shader blends between them, which gives the water its smooth change of color.
const poolWidth = CHUNKS_X * 2;
const poolHeight = CHUNKS_Y * 2;
const liquidShare = new Float32Array(poolWidth * poolHeight); // 0 to 1, or -1 if solid.
const poolTarget = new Float32Array(poolWidth * poolHeight * 2);
const pools = new Float32Array(poolWidth * poolHeight * 2); // Follows with a delay.
const AIR_DEPTH = -LIGHT_SCALE;
let hasLiquid = false;

function updatePools(steps) {
  hasLiquid = false;
  for (let x = 0; x < poolWidth; x++) {
    // Downward: how much liquid is above each cell. Sand in the water counts too,
    // so the color does not change around it.
    let depth = 0;
    for (let y = 0; y < poolHeight; y++) {
      const cell = y * poolWidth + x;
      const share = liquidShare[cell];
      if (share > 0) hasLiquid = true;
      if (share >= 0.95 || (share < 0 && depth > 0)) depth += LIGHT_SCALE;
      else depth = Math.max(share, 0) * LIGHT_SCALE;
      poolTarget[cell * 2] = depth > 0 ? depth - LIGHT_SCALE / 2 : AIR_DEPTH;
      poolTarget[cell * 2 + 1] = depth;
    }
    // Upward: every cell learns the full thickness of its pool. The air right above
    // continues the depth with negative values, which puts zero at the surface.
    for (let y = poolHeight - 2; y >= 0; y--) {
      const cell = (y * poolWidth + x) * 2;
      const below = cell + poolWidth * 2;
      if (poolTarget[cell + 1] > 0) {
        if (poolTarget[below + 1] > poolTarget[cell + 1]) poolTarget[cell + 1] = poolTarget[below + 1];
      } else if (poolTarget[below] > 0) {
        poolTarget[cell] = poolTarget[below] - LIGHT_SCALE;
        poolTarget[cell + 1] = poolTarget[below + 1];
      }
    }
  }
  const follow = 1 - Math.pow(0.8, steps);
  for (let y = 0; y < poolHeight; y++) {
    for (let x = 0; x < poolWidth; x++) {
      const cell = y * poolWidth + x;
      const left = x > 0 ? cell - 1 : cell;
      const right = x < poolWidth - 1 ? cell + 1 : cell;
      for (let i = 0; i < 2; i++) {
        const here = poolTarget[cell * 2 + i];
        let sum = here * 2;
        // Smooth along the pool, but not across its ends.
        sum += poolTarget[left * 2 + 1] > 0 || here <= 0 ? poolTarget[left * 2 + i] : here;
        sum += poolTarget[right * 2 + 1] > 0 || here <= 0 ? poolTarget[right * 2 + i] : here;
        const value = pools[cell * 2 + i] + (sum / 4 - pools[cell * 2 + i]) * follow;
        pools[cell * 2 + i] = Math.abs(value) > TINY ? value : 0;
      }
    }
  }
}

// Small bubbles rise where grains fall into a liquid, and from lava in water. Like the
// ripples they are only drawn and do not take part in the physics.
const MAX_BUBBLES = 72;
const bubbles = []; // { x, y, size, speed, phase }
const bubbleData = new Float32Array(MAX_BUBBLES * 3);

function addBubble(x, y, spread = 5, depth = 25, scale = 1) {
  if (bubbles.length >= MAX_BUBBLES) return;
  bubbles.push({
    x: x + randomSpread() * spread * UNIT,
    y: y + Math.random() * depth * UNIT,
    size: (1 + Math.random() ** 2 * 2) * scale * UNIT,
    speed: (0.25 + Math.random() * 0.3) * UNIT,
    phase: Math.random() * Math.PI * 2,
  });
}

function updateBubbles() {
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const bubble = bubbles[i];
    bubble.y -= bubble.speed;
    bubble.phase += 0.09;
    bubble.x += Math.cos(bubble.phase) * 0.12 * UNIT;
    const x = Math.floor(bubble.x);
    const y = Math.floor(bubble.y - bubble.size / 2);
    const id = isInside(x, y) ? cells[y * WIDTH + x] : EMPTY;
    if (IS_LIQUID[id] !== 0 && IS_MOLTEN[id] === 0) continue;
    bubbles.splice(i, 1); // Reached the surface or something solid.
  }
}

// Height of the waves in units and strength of the sheen, for each unit of width.
// Gentle waves run everywhere. Ripples are added where something has fallen in.
const WAVE_RANGE = 32; // The shaders store waves of up to half this many cells.
const surfaceData = new Float32Array(WAVE_COUNT * 2);

function updateSurface() {
  const time = effectTime;
  for (let x = 0; x < WAVE_COUNT; x++) {
    surfaceData[x * 2] = waveHeight[x] + 0.55 * Math.sin(x * 0.05 + time * 0.9) +
      0.35 * Math.sin(x * 0.113 - time * 1.3) + 0.2 * Math.sin(x * 0.21 + time * 1.9);
    surfaceData[x * 2 + 1] = 0.16 +
      0.14 * Math.sin(x * 0.071 + time * 0.6 + 1.3 * Math.sin(x * 0.029 - time * 0.35));
  }
}

// --- Rendering: shaders ----------------------------------------------------

const STONE_DETAIL = 2; // Pixels per cell in the picture of the stone surface.

// The graphics card puts the picture together. All programs share this vertex
// shader, which covers the whole target with one large triangle.
const FULL_TARGET = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

const SHADER_START = `#version 300 es
precision highp float;
precision highp sampler2D;
const vec2 GRID_SIZE = vec2(${WIDTH}, ${HEIGHT});
const vec2 LIGHT_SIZE = vec2(${lightWidth}, ${lightHeight});

// How much resting and falling liquid there is, from the result of step 2. Cells
// next to something solid count as full, so no gap stays open there.
float getStill(vec3 amounts) { return amounts.r / max(1.0 - amounts.b, 0.08); }
float getDrops(vec3 amounts) { return amounts.g * 3.8 / max(1.0 - amounts.b, 0.2); }

// Falling water: 1 at the edge of a stream or drop, 0 in its middle.
float getEdge(float drops) { return 1.0 - smoothstep(0.45, 1.5, drops); }
`;

// Steps 1 and 2: count what is around each cell, first along rows and then along
// columns. Red is resting liquid, green is falling liquid, blue is solid and alpha is
// lava, which is also part of red and green. The result is smooth, so half the size of the grid is enough. This saves a lot of time.
const BLUR_ROWS = `${SHADER_START}
uniform sampler2D grid;
out vec4 result;
const float WEIGHTS[4] = float[](0.19, 0.15, 0.10, 0.06);

vec4 look(ivec2 cell) {
  if (cell.x < 0 || cell.x >= textureSize(grid, 0).x) return vec4(0.0, 0.0, 1.0, 0.0);
  vec4 found = texelFetch(grid, cell, 0) * 255.0;
  return vec4(found.a > 0.5 && found.a < 1.5, found.a > 1.5 && found.a < 2.5, found.a > 249.5,
    found.a > 0.5 && found.a < 2.5 && abs(found.r - ${LAVA}.0) < 0.5);
}

void main() {
  // The middle of this pixel lies between two columns of cells.
  ivec2 cell = ivec2(int(gl_FragCoord.x) * 2, int(gl_FragCoord.y));
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    sum += (look(cell - ivec2(i, 0)) + look(cell + ivec2(i + 1, 0))) * WEIGHTS[i];
  }
  result = sum;
}`;

const BLUR_COLUMNS = `${SHADER_START}
uniform sampler2D rows;
out vec4 result;
const float SHORT[3] = float[](0.26, 0.16, 0.08);
const float LONG[6] = float[](0.13, 0.115, 0.095, 0.075, 0.05, 0.035);

vec4 look(ivec2 cell) {
  if (cell.y >= textureSize(rows, 0).y) return vec4(0.0, 0.0, 1.0, 0.0); // The floor.
  if (cell.y < 0) return vec4(0.0);
  return texelFetch(rows, cell, 0);
}

void main() {
  ivec2 cell = ivec2(int(gl_FragCoord.x), int(gl_FragCoord.y) * 2);
  vec3 still = vec3(0.0);
  float falling = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 both = look(cell - ivec2(0, i)) + look(cell + ivec2(0, i + 1));
    if (i < 3) still += both.rba * SHORT[i];
    falling += both.g * LONG[i]; // Reaches further, so drops join into streams.
  }
  result = vec4(still.x, falling, still.yz);
}`;

// The temperature of lava in red and how new the stone is in green, each as a sum. Blue and
// alpha are the amounts of lava and stone, so a division gives smooth averages.
const WARMTH = `${SHADER_START}
uniform sampler2D grid;
out vec4 result;
void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy) * 2;
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int y = -2; y <= 3; y++) {
    for (int x = -2 + (y & 1); x <= 3; x += 2) {
      vec2 offset = vec2(x, y) - 0.5;
      float weight = 1.0 - dot(offset, offset) / 14.0;
      total += weight;
      vec4 found = texelFetch(grid, clamp(cell + ivec2(x, y), ivec2(0), ivec2(GRID_SIZE) - 1), 0);
      float kind = found.a * 255.0;
      if (kind > 0.5 && kind < 2.5 && abs(found.r * 255.0 - ${LAVA}.0) < 0.5) sum.rb += vec2(found.g, 1.0) * weight;
      else if (abs(kind - ${STONE}.5) < 0.9) sum.ga += vec2(found.r, 1.0) * weight;
    }
  }
  result = sum / total;
}`;

// Lava that is about to set and stone that has just set look the same: dark, with glowing
// cracks. After that, "fresh" goes from 1 to 0 and the cracks get thin and fade out.
const NEW_STONE = `
vec3 getNewStone(vec3 stone, vec2 p, float fresh) {
  vec4 found = texture(noise, p / vec2(64.0, 50.0) + 0.3);
  vec3 dark = mix(vec3(0.095, 0.046, 0.042), vec3(0.185, 0.080, 0.058), found.g);
  vec3 color = mix(stone, dark, smoothstep(0.0, 1.0, fresh));
  float width = mix(0.07, 0.21, fresh) * (0.5 + found.r);
  float crack = (1.0 - smoothstep(0.2 * width, width, found.b)) * smoothstep(0.02, 0.62, fresh);
  vec3 glow = mix(vec3(0.52, 0.06, 0.01), vec3(1.0, 0.44, 0.08), crack * smoothstep(0.2, 0.9, fresh));
  return mix(color, glow, crack);
}
`;

// The outline of stone and wood. Like for liquids, it runs where the amount of stone around a
// cell crosses a limit, which turns the stairs of the grid into smooth curves. Red is
// a wide average for this, green a narrow one that keeps very small pieces visible. Blue is
// the part that is wood, and alpha how burnt it is.
const STONE_WEIGHTS = "const float WEIGHTS[7] = float[](0.16, 0.145, 0.11, 0.075, 0.045, 0.03, 0.015);";

const STONE_ROWS = `${SHADER_START}
${STONE_WEIGHTS}
uniform sampler2D grid;
out vec4 result;
vec3 look(ivec2 cell) {
  cell.x = clamp(cell.x, 0, ${WIDTH - 1});
  vec4 found = texelFetch(grid, cell, 0);
  float kind = found.a * 255.0;
  if (kind < ${STONE}.0 - 0.5 || kind > ${WOOD_BELOW_SAND}.0 + 0.5) return vec3(0.0);
  return kind < ${WOOD}.0 - 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(1.0, 1.0, found.r);
}
void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  vec3 here = look(cell);
  vec3 wide = here * WEIGHTS[0];
  float narrow = here.r * 0.5;
  for (int i = 1; i < 7; i++) {
    vec3 both = look(cell - ivec2(i, 0)) + look(cell + ivec2(i, 0));
    wide += both * WEIGHTS[i];
    if (i == 1) narrow += both.r * 0.25;
  }
  result = vec4(wide.r, narrow, wide.gb);
}`;

const STONE_COLUMNS = `${SHADER_START}
${STONE_WEIGHTS}
uniform sampler2D stoneRows;
out vec4 result;
vec4 look(ivec2 cell) {
  return texelFetch(stoneRows, ivec2(cell.x, clamp(cell.y, 0, ${HEIGHT - 1})), 0);
}
void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  vec4 here = look(cell);
  vec3 wide = here.rba * WEIGHTS[0];
  float narrow = here.g * 0.5;
  for (int i = 1; i < 7; i++) {
    vec4 both = look(cell - ivec2(0, i)) + look(cell + ivec2(0, i));
    wide += both.rba * WEIGHTS[i];
    if (i == 1) narrow += both.g * 0.25;
  }
  float thin = smoothstep(0.08, 0.42, narrow) * (1.0 - smoothstep(0.28, 0.42, wide.r));
  // The share of wood and how burnt it is do not depend on the amount.
  result = vec4(max(wide.r, 0.62 * thin), wide.g / max(wide.r, 0.004), wide.b / max(wide.g, 0.004), 1.0);
}`;

const NOISE = `vec2 random(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(random(i).x, random(i + vec2(1, 0)).x, f.x),
    mix(random(i + vec2(0, 1)).x, random(i + vec2(1, 1)).x, f.x), f.y);
}

float layers(vec2 p) {
  return 0.52 * noise(p) + 0.27 * noise(p * 2.1 + 5.0) + 0.14 * noise(p * 4.3 + 11.0) +
    0.07 * noise(p * 8.9 + 23.0);
}`;

// The surface of the stone for the whole grid. It is drawn only once, so it costs no
// time later and stays fixed in place: large, soft changes of tone and a few cracks.
const STONE_SURFACE = `${SHADER_START}
uniform vec3 darkStone;
uniform vec3 brightStone;
uniform float unit;
out vec4 result;

${NOISE}
// Cracks run along the borders between large, irregular blocks.
float getCrack(vec2 p) {
  p += 9.0 * (vec2(layers(p / 26.0), layers(p / 26.0 + 40.0)) - 0.5);
  p += 1.6 * (vec2(noise(p / 3.1), noise(p / 3.1 + 70.0)) - 0.5);
  vec2 q = p / 52.0;
  vec2 i = floor(q);
  float nearest = 9.0;
  float second = 9.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 corner = i + vec2(x, y);
      float distance = length(corner + random(corner + 3.0) - q);
      if (distance < nearest) { second = nearest; nearest = distance; }
      else second = min(second, distance);
    }
  }
  // They fade in and out, so only a few stay and they end somewhere.
  float strength = smoothstep(0.52, 0.66, noise(p / 47.0 + 17.0));
  float width = 0.35 + 0.45 * strength;
  return strength * (1.0 - smoothstep(0.3 * width, width, (second - nearest) * 26.0));
}

void main() {
  vec2 p = gl_FragCoord.xy / ${STONE_DETAIL}.0 / unit;
  float tone = layers(p / 34.0 + 3.0);
  float bands = layers(vec2(p.x / 70.0, p.y / 13.0) + 60.0);
  vec3 color = mix(darkStone, brightStone, smoothstep(0.22, 0.80, 0.68 * tone + 0.32 * bands));
  // A hint of warmer and cooler areas.
  color *= 1.0 + (noise(p / 55.0 + 90.0) - 0.5) * vec3(0.12, 0.02, -0.12);
  float crack = getCrack(p);
  float edge = getCrack(p - vec2(0.0, 0.8)); // The lower side of a crack catches light.
  color *= 1.0 - 0.55 * crack + 0.16 * edge * (1.0 - crack);
  result = vec4(color, 1.0);
}`;

// The surface of wood, also drawn only once: long fibers, wavy rings and a few knots.
const WOOD_SURFACE = `${SHADER_START}
uniform vec3 darkWood;
uniform vec3 brightWood;
uniform float unit;
out vec4 result;

${NOISE}

void main() {
  vec2 p = gl_FragCoord.xy / ${STONE_DETAIL}.0 / unit;
  float y = p.y + 7.0 * (layers(vec2(p.x / 75.0, p.y / 26.0) + 9.0) - 0.5);

  // The rings bend around knots, which are spread over the wood at random.
  vec2 field = p / vec2(74.0, 23.0);
  vec2 corner = floor(field);
  vec2 chance = random(corner + 21.0);
  vec2 offset = (field - corner - 0.25 - 0.5 * random(corner + 4.0)) * vec2(74.0, 23.0) / vec2(2.6, 1.0);
  float distance = length(offset);
  float knot = chance.x > 0.62 ? exp(-distance * distance / 7.0) : 0.0;
  y += sign(offset.y) * knot * 3.2;

  float rings = 0.5 + 0.5 * sin(y * 1.15 + 3.0 * noise(vec2(p.x / 48.0, y / 9.0)));
  float wide = layers(vec2(p.x / 90.0, y / 8.0) + 31.0);
  float fibers = noise(vec2(p.x / 11.0, y * 1.9)) * 0.6 + noise(vec2(p.x / 5.0 + 8.0, y * 3.7)) * 0.4;
  float tone = 0.40 * smoothstep(0.05, 0.95, rings) + 0.42 * wide + 0.30 * fibers - 0.06;
  // Thin, dark pores along the grain.
  float pores = smoothstep(0.70, 0.86, noise(vec2(p.x / 9.0 + 50.0, y * 2.6))) * 0.22;
  vec3 color = mix(darkWood, brightWood, clamp(tone, 0.0, 1.0)) * (1.0 - pores);
  color *= 1.0 - 0.62 * knot * (0.65 + 0.35 * sin(distance * 3.4));
  result = vec4(color, 1.0);
}`;

// Noise that repeats without a seam, for everything that moves: soft clouds in red and
// green, and in blue the distance to the cracks between irregular plates.
const NOISE_SIZE = 256;
const MOVING_NOISE = `${SHADER_START}
out vec4 result;

${NOISE}

float wrapped(vec2 p, float period) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(random(mod(i, period)).x, random(mod(i + vec2(1, 0), period)).x, f.x),
    mix(random(mod(i + vec2(0, 1), period)).x, random(mod(i + vec2(1, 1), period)).x, f.x), f.y);
}

float clouds(vec2 p, float offset) {
  return 0.50 * wrapped(p * 4.0 + offset, 4.0) + 0.28 * wrapped(p * 9.0 + offset, 9.0) +
    0.15 * wrapped(p * 19.0 + offset, 19.0) + 0.07 * wrapped(p * 41.0 + offset, 41.0);
}

void main() {
  vec2 p = gl_FragCoord.xy / ${NOISE_SIZE}.0;
  vec2 q = p * 7.0 + 0.5 * (vec2(wrapped(p * 14.0, 14.0), wrapped(p * 14.0 + 0.5, 14.0)) - 0.5);
  vec2 i = floor(q);
  float nearest = 9.0;
  float second = 9.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 corner = i + vec2(x, y);
      float distance = length(corner + random(mod(corner, 7.0) + 13.0) - q);
      if (distance < nearest) { second = nearest; nearest = distance; }
      else second = min(second, distance);
    }
  }
  result = vec4(clouds(p, 0.0), clouds(p + 0.37, 0.0), min((second - nearest) * 1.6, 1.0), 1.0);
}`;

// The finished stone and wood, except for the light of sand and fire. It is only drawn again
// where something has changed. Alpha is how much it covers.
const STONE_PICTURE = `${SHADER_START}
uniform sampler2D grid;
uniform sampler2D stones; // The amount of stone and wood.
uniform sampler2D stoneSurface;
uniform sampler2D woodSurface;
uniform sampler2D warmth;
uniform sampler2D noise;
uniform float unit;
uniform float time;
out vec4 result;
${NEW_STONE}
// Wood gets dark, then glows in the cracks between small, charred blocks.
vec3 getWood(vec2 position, float burn, float shade) {
  vec2 cell = position * GRID_SIZE;
  // The grain has the direction of the closest cell of wood.
  bool isUpright = false;
  for (int i = 0; i < 5; i++) {
    vec2 offset = i == 0 ? vec2(0.0) : i == 1 ? vec2(0.0, 3.0) : i == 2 ? vec2(0.0, -3.0) :
      i == 3 ? vec2(3.0, 0.0) : vec2(-3.0, 0.0);
    vec4 found = texelFetch(grid, ivec2(clamp(cell + offset, vec2(0.0), GRID_SIZE - 1.0)), 0);
    if (abs(found.a * 255.0 - ${WOOD}.5) > 0.9) continue;
    isUpright = found.g > 0.25;
    break;
  }
  vec3 color = texture(woodSurface, (isUpright ? cell.yx : cell) / GRID_SIZE).rgb * shade;
  if (burn < 0.02) return color;

  vec2 p = cell / unit;
  vec2 q = isUpright ? p.yx : p;
  float cracks = texture(noise, q / vec2(105.0, 62.0)).b;
  float cloud = texture(noise, p / 90.0 + vec2(time * 0.012, -time * 0.017)).r;
  float char_ = smoothstep(0.05, 0.5, burn);
  color = mix(color, color * 0.16 + vec3(0.016), char_ * (0.72 + 0.28 * smoothstep(0.0, 0.3, cracks)));

  float glow = smoothstep(0.45, 1.0, burn);
  float heat = glow * (0.30 + 0.95 * smoothstep(0.30, 0.72, cloud)) *
    (0.38 + 0.95 * (1.0 - smoothstep(0.02, 0.42, cracks)));
  vec3 ember = mix(vec3(0.62, 0.07, 0.01), vec3(1.0, 0.42, 0.06), smoothstep(0.15, 0.65, heat));
  ember = mix(ember, vec3(1.0, 0.80, 0.36), smoothstep(0.65, 1.25, heat));
  return color * (1.0 - 0.6 * glow) + ember * min(heat * 1.5, 1.0);
}

void main() {
  vec2 position = gl_FragCoord.xy / ${STONE_DETAIL}.0 / GRID_SIZE;
  vec3 here = texture(stones, position).rgb;
  float amount = here.r;
  float coverage = clamp((amount - 0.42) / max(fwidth(amount), 0.01) + 0.5, 0.0, 1.0);

  // Lighter where it is open above and darker where it is open below.
  vec2 near = vec2(0.0, 1.6 * unit / GRID_SIZE.y);
  vec2 far = vec2(0.0, 5.0 * unit / GRID_SIZE.y);
  float top = 0.40 * (1.0 - texture(stones, position - near).r) + 0.28 * (1.0 - texture(stones, position - far).r);
  float bottom = 0.34 * (1.0 - texture(stones, position + near).r) + 0.30 * (1.0 - texture(stones, position + far).r);
  float shade = (1.0 + 1.1 * top) * (1.0 - bottom);
  vec3 color = texture(stoneSurface, position).rgb * shade;
  vec4 warm = texture(warmth, position);
  if (warm.g > 0.0) color = getNewStone(color, position * GRID_SIZE / unit, min(warm.g / max(warm.a, 0.02), 1.0));
  if (here.g > 0.01) color = mix(color, getWood(position, here.b, shade), smoothstep(0.35, 0.65, here.g));
  result = vec4(color, coverage);
}`;

// Step 3: the colors inside the liquid. They change slowly from pixel to pixel, so
// half the size of the grid is enough. Alpha holds the height of the waves.
const LIQUID_COLORS = `${SHADER_START}
uniform sampler2D grid;
uniform sampler2D amounts; // From steps 1 and 2.
uniform sampler2D light;
uniform sampler2D pools;
uniform sampler2D waves;
uniform vec3 surfaceColors[${MATERIALS.length}];
uniform vec3 deepColors[${MATERIALS.length}];
uniform float unit;
uniform float time;
out vec4 result;

// Finds the liquid at a cell or close to it.
int getLiquid(ivec2 cell) {
  ivec2 last = textureSize(grid, 0) - 1;
  for (int i = 0; i < 4; i++) {
    ivec2 offset = i == 0 ? ivec2(0) : i == 1 ? ivec2(0, 6) : i == 2 ? ivec2(-4, 2) : ivec2(4, 2);
    vec4 found = texelFetch(grid, clamp(cell + offset, ivec2(0), last), 0);
    if (found.a > 0.002 && found.a < 0.01) return int(found.r * 255.0 + 0.5);
  }
  return ${MATERIALS.findIndex((material) => material.liquid)};
}

// A slowly moving net of light, like at the bottom of a pool.
float net(vec2 p, float t) {
  p += 0.9 * sin(p.yx * 0.8 + vec2(t * 0.50, t * 0.37));
  p += 0.5 * sin(p.yx * 1.9 + vec2(-t * 0.41, t * 0.56));
  float a = 1.0 - abs(sin(p.x) * cos(p.y * 0.9));
  float b = 1.0 - abs(sin(p.x * 0.7 + p.y * 0.8 + t * 0.2));
  return a * a * a * 0.55 + b * b * b * b * 0.6;
}

void main() {
  vec2 cell = gl_FragCoord.xy * 2.0;
  vec2 p = cell / unit;
  vec2 pool = texture(pools, cell / ${LIGHT_SCALE}.0 / vec2(textureSize(pools, 0))).rg / unit;
  vec2 surface = texture(waves, vec2(p.x / float(textureSize(waves, 0).x), 0.5)).rg;

  // Waves move only the surface and are weaker in shallow puddles.
  vec4 here = texture(amounts, cell / GRID_SIZE);
  float wave = surface.r * smoothstep(0.0, 14.0, pool.g) * (1.0 - smoothstep(3.0, 12.0, pool.r)) *
    (1.0 - min(here.a * 1.5, 1.0)); // Lava is too thick for waves.
  float depth = max(pool.r + wave, 0.0);
  int id = getLiquid(ivec2(cell));
  vec3 color = mix(surfaceColors[id], deepColors[id], 1.0 - exp(-depth / 58.0));

  // Moving light and slanted rays, brightest a little below the surface.
  float slanted = p.x - p.y * 0.38;
  float rays =
    (0.5 + 0.5 * sin(slanted * 0.045 + time * 0.10)) *
    (0.5 + 0.5 * sin(slanted * 0.103 - time * 0.16 + 1.7)) *
    (0.7 + 0.3 * sin(slanted * 0.27 + time * 0.21 + 4.0));
  float moving = net(p * 0.055, time) * net(p * 0.041 + 7.0, time * 0.8 + 3.0);
  float fading = smoothstep(0.0, 16.0, depth) * exp(-depth / 110.0);
  color += surfaceColors[id] * (moving * 0.20 + rays * 0.24) * fading;

  // A soft sheen that comes and goes along the surface.
  color += vec3(0.45, 0.62, 0.58) * surface.g * exp(-depth / 4.0) * smoothstep(0.0, 14.0, pool.g);

  // Glowing sand lights up the water around it in its own color.
  vec3 glow = texture(light, (cell / ${LIGHT_SCALE}.0 + ${LIGHT_MARGIN}.0) / LIGHT_SIZE).rgb;
  float strength = max(glow.r, max(glow.g, glow.b));
  color = color * (1.0 - 0.85 * strength) + glow * 1.35;

  // Falling water is darker in the middle, with bright edges and moving streaks.
  vec3 moved = texture(amounts, (cell + vec2(0.0, wave * unit)) / GRID_SIZE).rgb;
  float falling = clamp(1.0 - getStill(moved.b > 0.3 ? here.rgb : moved) * 1.6, 0.0, 1.0);
  float streaks = sin(p.x * 0.9 + 2.2 * sin(p.y * 0.045 - time * 7.0 + p.x * 0.3)) *
    sin(p.y * 0.09 - time * 11.0 + p.x * 0.7);
  color *= 1.0 + falling * (0.26 * getEdge(getDrops(here.rgb)) + 0.09 * streaks - 0.14);
  result = vec4(color, wave * unit / ${WAVE_RANGE}.0 + 0.5);
}`;

// Step 4: the screen, pixel by pixel.
// There is one version for every combination, so nothing is calculated without need.
// "hasHeat" stands for lava, fire, steam and smoke.
const getScreenShader = (hasLiquid, hasStone, hasHeat, isSmall) => `${SHADER_START}
uniform sampler2D grid;
uniform sampler2D amounts; // From steps 1 and 2.
uniform sampler2D liquids; // From step 3.
uniform sampler2D light;
uniform vec2 view; // Position of the picture in pixels.
uniform vec2 cellsPerPixel;
uniform float canvasHeight;
uniform vec3 backgroundTop;
uniform vec3 backgroundBottom;
uniform sampler2D stonePicture;
uniform sampler2D noise;
uniform sampler2D pools;
uniform sampler2D airPicture; // Fire, steam and smoke.
uniform sampler2D warmth;
uniform float unit;
uniform float time;
uniform bool hasPuffs;
out vec4 result;
${NEW_STONE}
// Color and coverage of a pixel of the grid image. Marks of liquid and stone are not
// drawn here.
vec4 getGrain(vec4 grain) {
  bool isMark = grain.a < 0.02 || abs(grain.a * 255.0 - ${(STONE + WOOD_BELOW_SAND) / 2}) < 1.9;
  return isMark ? vec4(0.0) : vec4(grain.rgb * grain.a, grain.a);
}

vec4 getPixel(vec2 cell) {
  return texelFetch(grid, ivec2(clamp(cell, vec2(0.0), GRID_SIZE - 1.0)), 0);
}

// Very small window: average the cells, so thin lines stay visible.
vec4 getGrains(vec2 cell) {
  vec2 a = cellsPerPixel * 0.25;
  vec2 b = a * vec2(1.0, -1.0);
  return 0.25 * (getGrain(getPixel(cell + a)) + getGrain(getPixel(cell - a)) +
    getGrain(getPixel(cell + b)) + getGrain(getPixel(cell - b)));
}

// Returns the color of the liquid, and in alpha how much it covers.
vec4 around; // The amounts at this pixel, also used for lava.

vec4 getLiquid(vec2 cell) {
  vec2 position = cell / GRID_SIZE;
  vec4 liquid = texture(liquids, position);
  float wave = (liquid.a - 0.5) * ${WAVE_RANGE}.0;
  around = texture(amounts, position);
  vec3 here = around.rgb;
  vec3 moved = here;
  if (abs(wave) > 0.2) { // There are no waves deep below the surface.
    moved = texture(amounts, position + vec2(0.0, wave / GRID_SIZE.y)).rgb;
    if (moved.b > 0.3) moved = here; // Do not look into sand or walls.
  }

  float still = getStill(moved);
  float drops = getDrops(here);
  float amount = still + drops;
  float coverage = clamp((amount - 0.45) / max(fwidth(amount), 0.02) + 0.5, 0.0, 1.0);

  // Falling water is a little clearer, mostly in the middle.
  float falling = clamp(1.0 - still * 1.6, 0.0, 1.0);
  return vec4(liquid.rgb, coverage * (1.0 - falling * (0.30 - 0.18 * getEdge(drops))));
}

// Lava: a bright core below dark plates of crust, which drift and change slowly.
vec3 getLava(vec2 cell, vec2 position, vec4 amounts) {
  vec2 p = cell / unit;
  float still = clamp(amounts.r * 1.3, 0.0, 1.0);
  float depth = max(texture(pools, cell / ${LIGHT_SCALE}.0 / vec2(textureSize(pools, 0))).r / unit, 0.0);

  vec2 drift = texture(noise, p / 210.0 + vec2(time * 0.0050, -time * 0.0032)).rg - 0.5;
  vec4 plates = texture(noise, p / vec2(150.0, 104.0) + drift * 0.55 + vec2(time * 0.0022, 0.0));
  vec4 cloud = texture(noise, p / 88.0 - drift * 0.4 + vec2(-time * 0.0060, time * 0.0045));

  // Most of the crust is near the surface. It opens and closes as the clouds move on.
  float cover = cloud.r * 0.62 + plates.g * 0.38 + 0.13 * exp(-depth / 9.0) - 0.05 * smoothstep(20.0, 70.0, depth);
  float crust = smoothstep(0.44, 0.60, cover) * smoothstep(0.03, 0.30, plates.b);
  // In a falling stream, streaks move down instead of drifting plates.
  float streaks = still > 0.99 ? 0.5 : texture(noise, vec2(p.x / 46.0, (p.y - time * 95.0) / 240.0)).r;
  crust = mix(0.75 * smoothstep(0.52, 0.66, streaks), crust, still);
  float heat = 0.62 + 0.75 * (mix(streaks, cloud.g, still) - 0.5) + 0.22 * smoothstep(0.0, 26.0, depth) +
    0.10 * (1.0 - still);
  vec3 core = mix(vec3(0.93, 0.27, 0.03), vec3(1.0, 0.55, 0.08), smoothstep(0.35, 0.68, heat));
  core = mix(core, vec3(1.0, 0.84, 0.36), smoothstep(0.68, 1.02, heat));
  vec3 dark = mix(vec3(0.20, 0.045, 0.03), vec3(0.42, 0.09, 0.025), cloud.g + 0.35 * (plates.r - 0.5));
  // Plates glow a little at their edges, where they are thin.
  vec3 color = mix(core, dark, crust * 0.90);

  // Cooling: first deep red, then as dark as new stone.
  vec4 warm = texture(warmth, position);
  // New stone counts too, or the color of the hot lava below would show at its edge.
  float cold = min(warm.a, warm.g * 6.0) * 2.0;
  float cooled = clamp((1.0 - (warm.r + ${SET_HEAT} * cold) / max(warm.b + cold, 0.02)) / ${1 - SET_HEAT}, 0.0, 1.0);
  if (warm.b + cold < 0.004 || cooled < 0.02) return color;
  vec3 red = mix(vec3(0.42, 0.055, 0.015), vec3(0.86, 0.17, 0.025), smoothstep(0.25, 0.75, cloud.g));
  color = mix(color, red, smoothstep(0.03, 0.48, cooled));
  if (cooled < 0.3) return color;
  // It gets the same light from outside as stone, so nothing changes when it sets.
  vec3 stone = getNewStone(vec3(0.0), p, 1.0);
  stone += texture(light, (cell / ${LIGHT_SCALE}.0 + ${LIGHT_MARGIN}.0) / LIGHT_SIZE).rgb * (1.5 * stone + 0.10);
  return mix(color, stone, smoothstep(0.3, 0.95, cooled));
}

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, canvasHeight - gl_FragCoord.y);
  vec2 cell = (pixel - view.xy) * cellsPerPixel;

  vec4 liquid = vec4(0.0);
  vec4 stone = vec4(0.0);
  vec4 grain = vec4(0.0);
  if (all(greaterThanEqual(cell, vec2(0.0))) && all(lessThan(cell, GRID_SIZE))) {
    vec4 here = texelFetch(grid, ivec2(cell), 0);
    grain = ${isSmall ? "getGrains(cell)" : "getGrain(here)"};
    ${hasLiquid ? "liquid = getLiquid(cell);" : ""}
    ${hasLiquid && hasHeat ? `float lava = around.a / max(around.r + around.g, 0.01);
    if (liquid.a > 0.0 && lava > 0.02) {
      lava = smoothstep(0.42, 0.58, lava);
      vec3 molten = getLava(cell, cell / GRID_SIZE, around);
      // Dark at the rim, where it cools down first.
      float rim = smoothstep(0.45, 0.85, getStill(around.rgb) + getDrops(around.rgb));
      liquid.rgb = mix(liquid.rgb, molten * (0.62 + 0.38 * rim), lava);
      liquid.a = mix(liquid.a, min(liquid.a * 1.5, 1.0), lava);
    }` : ""}
    ${hasStone ? `stone = texture(stonePicture, cell / GRID_SIZE);
    if (abs(here.a * 255.0 - ${STONE_BELOW_SAND}.0) < 0.5 ||
      abs(here.a * 255.0 - ${WOOD_BELOW_SAND}.0) < 0.5) stone.a = 1.0;` : ""}
  }

  // Background and glow also fill the space around the picture. They are only
  // calculated where they can be seen, which saves time on large screens.
  vec3 color = liquid.rgb;
  if ((liquid.a < 1.0 || stone.a > 0.0) && grain.a < 1.0) {
    vec3 glow = texture(light, (cell / ${LIGHT_SCALE}.0 + ${LIGHT_MARGIN}.0) / LIGHT_SIZE).rgb;
    vec3 behind = mix(backgroundTop, backgroundBottom, clamp(cell.y / GRID_SIZE.y, 0.0, 1.0)) + glow;
    color = mix(behind, liquid.rgb, liquid.a);
    // Sand close by lights the stone up in its color.
    color = mix(color, stone.rgb + glow * (1.5 * stone.rgb + 0.10), stone.a);
  }
  color = color * (1.0 - grain.a) + grain.rgb;
  ${hasHeat ? `if (hasPuffs) {
    vec4 puffs = textureLod(airPicture, cell / GRID_SIZE, 0.0);
    color = color * (1.0 - puffs.a) + puffs.rgb;
  }` : ""}

  // A little noise hides the steps between similar dark colors.
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  result = vec4(color + (noise - 0.5) / 255.0, 1.0);
}`;

// Step 5: the outline of the brush, a dark line under a light one. It is visible on
// every material.
const OUTLINE = `${SHADER_START}
uniform vec3 circle; // Center and radius in pixels, y counted from the bottom.
out vec4 result;
void main() {
  float distance = abs(length(gl_FragCoord.xy - circle.xy) - circle.z);
  float dark = 0.25 * clamp(2.0 - distance, 0.0, 1.0);
  float bright = 0.5 * clamp(1.12 - distance, 0.0, 1.0);
  result = vec4(vec3(bright), 1.0 - (1.0 - dark) * (1.0 - bright));
}`;

// Step 6: bubbles, one square per bubble.
const BUBBLE_CORNERS = `#version 300 es
in vec3 bubble; // Position and size in cells.
uniform vec4 view;
uniform vec2 canvasSize;
uniform vec2 gridSize;
out float size;
void main() {
  size = bubble.z;
  vec2 pixel = view.xy + bubble.xy / gridSize * view.zw;
  gl_Position = vec4(pixel / canvasSize * vec2(2, -2) + vec2(-1, 1), 0.0, 1.0);
  gl_PointSize = max(bubble.z * view.z / gridSize.x, 3.0) + 2.0;
}`;

const BUBBLES = `${SHADER_START}
out vec4 result;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float distance = length(p);
  float edge = fwidth(distance);
  float inside = 1.0 - smoothstep(1.0 - 2.0 * edge, 1.0, distance);
  float ring = smoothstep(0.45, 0.95, distance);
  float shine = 1.0 - smoothstep(0.1, 0.35, length(p - vec2(-0.35, -0.4)));
  float alpha = inside * (0.10 + 0.40 * ring + 0.45 * shine);
  result = vec4(vec3(0.80, 0.97, 1.0) * alpha, alpha);
}`;

// Sparks are small, bright points. Their size stands for their brightness.
const SPARKS = `${SHADER_START}
in float size;
uniform float unit;
out vec4 result;
void main() {
  float distance = length(gl_PointCoord * 2.0 - 1.0);
  float shine = clamp(size / unit, 0.0, 1.0) * (1.0 - smoothstep(0.25, 1.0, distance));
  result = vec4(mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.82, 0.45), shine) * shine, shine * 0.5);
}`;

// Fire, steam and smoke: every puff is a soft spot. Where many overlap, they add up to
// one shape. The last step turns the result into flames and clouds.
const PUFF_CORNERS = `#version 300 es
in vec4 puff; // Position, radius in cells and strength.
in float kind;
flat out vec3 color;
flat out float shift;
void main() {
  shift = float(gl_VertexID) * 0.618;
  gl_Position = vec4(puff.xy / vec2(${WIDTH}, ${HEIGHT}) * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = puff.z; // The target has half the size of the grid.
  color = puff.w * vec3(kind == ${FIRE}.0, kind == ${STEAM}.0, kind == ${findMaterial("Smoke")}.0);
}`;

const PUFFS = `${SHADER_START}
flat in vec3 color;
flat in float shift; // Every puff has different noise, so it does not add up to a pattern.
out vec4 result;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  // Flames are tall, narrow and pointed. The target is upside down, so y grows upward.
  if (color.r > 0.0) p.x *= 1.7 + 1.1 * p.y;
  float inside = max(1.0 - dot(p, p), 0.0);
  // A little noise hides the steps between the few levels of such faint colors.
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + shift);
  result = vec4(color * inside * inside + (noise - 0.5) / 255.0 * sign(color), 1.0);
}`;

// Turns the puffs into flames and clouds. This picture is as large as the grid, which is
// enough for such soft shapes and much faster than doing it for every pixel of the screen.
const AIR_PICTURE = `${SHADER_START}
uniform sampler2D air; // Red is fire, green is steam, blue is smoke.
uniform sampler2D light;
uniform sampler2D noise;
uniform float unit;
uniform float time;
out vec4 result;

// Puts a color on top of what is already there.
void add(vec3 color, float alpha) {
  result = result * (1.0 - alpha) + vec4(color * alpha, alpha);
}

void main() {
  vec2 cell = gl_FragCoord.xy;
  vec2 p = cell / unit;
  vec2 position = cell / GRID_SIZE;
  vec2 sway = texture(noise, vec2(p.x, p.y + time * 30.0) / 90.0).rg - 0.5;
  vec3 puffs = texture(air, position).rgb;
  vec3 swaying = texture(air, position + sway * 8.0 * unit / GRID_SIZE).rgb;
  vec3 glow = texture(light, (cell / ${LIGHT_SCALE}.0 + ${LIGHT_MARGIN}.0) / LIGHT_SIZE).rgb;

  // Steam and smoke are lit by what glows close by.
  result = vec4(0.0);
  vec2 soft = 0.5 * (puffs.gb + swaying.gb);
  add(vec3(0.105, 0.105, 0.125) + 0.55 * glow, 0.34 * (1.0 - exp(-1.5 * soft.y)));
  add(vec3(0.60, 0.67, 0.72) + 0.40 * glow, 0.58 * (1.0 - exp(-1.5 * soft.x)));

  // Tall patterns that rise through the fire cut it into tongues.
  float tongues = texture(noise, vec2(p.x / 60.0, (p.y + time * 62.0) / 190.0) + sway * 0.12).r;
  float licks = texture(noise, vec2(p.x / 31.0 + 0.4, (p.y + time * 88.0) / 105.0)).g;
  float shape = smoothstep(0.22, 0.78, 0.62 * tongues + 0.38 * licks);
  float heat = (0.25 * puffs.r + 0.75 * swaying.r) * (0.22 + 1.15 * shape);
  float flame = smoothstep(0.02, 0.36, heat);
  vec3 fire = mix(vec3(0.80, 0.13, 0.02), vec3(1.0, 0.42, 0.05), smoothstep(0.06, 0.36, heat));
  fire = mix(fire, vec3(1.0, 0.80, 0.36), 0.92 * smoothstep(0.30, 0.95, heat));
  add(fire, flame * 0.86);
  result.rgb += fire * 0.10 * flame;

  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  result += (dither - 0.5) / 255.0 * step(0.002, result.a);
}`;

// --- Rendering: graphics card ----------------------------------------------

const canvas = document.getElementById("canvas");
const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false });
let renderer = null; // Everything that lives on the graphics card.
let effectTime = 0; // Seconds, stands still while paused.

function createProgram(vertexSource, fragmentSource) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    const logs = gl.getAttachedShaders(program).map((shader) => gl.getShaderInfoLog(shader));
    throw new Error(`Shader error: ${gl.getProgramInfoLog(program)} ${logs.join(" ")}`);
  }
  // Collect the positions of all uniforms by name.
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(program, i);
    uniforms[name.replace("[0]", "")] = gl.getUniformLocation(program, name);
  }
  return { program, uniforms };
}

function createTexture(unit, format, width, height, filter, wrap = gl.CLAMP_TO_EDGE) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return texture;
}

function createTarget(texture) {
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  return target;
}

// Every texture keeps its own unit, so nothing has to be bound again later.
const UNITS = { grid: 0, rows: 1, amounts: 2, liquids: 3, light: 4, pools: 5, waves: 6,
  stoneRows: 7, stones: 8, stoneSurface: 9, stonePicture: 10, woodSurface: 11, noise: 12, air: 13,
  airPicture: 14, warmth: 15 };
const halfWidth = Math.ceil(WIDTH / 2);
const halfHeight = Math.ceil(HEIGHT / 2);

function toShader(colors) {
  return new Float32Array(colors.flat().map((value) => value / 255));
}

function setTextures(program, uniforms) {
  gl.useProgram(program);
  for (const [name, unit] of Object.entries(UNITS)) {
    if (uniforms[name]) gl.uniform1i(uniforms[name], unit);
  }
}

// Returns the version of the last step that fits the current picture.
function getScreen(liquid, stone, heat) {
  const isSmall = view.scale < 1;
  const key = `${liquid} ${stone} ${heat} ${isSmall}`;
  let screen = renderer.screens.get(key);
  if (!screen) {
    screen = createProgram(FULL_TARGET, getScreenShader(liquid, stone, heat, isSmall));
    setTextures(screen.program, screen.uniforms);
    gl.uniform1f(screen.uniforms.unit ?? null, UNIT);
    gl.uniform3fv(screen.uniforms.backgroundTop, toShader([[13, 14, 24]]));
    gl.uniform3fv(screen.uniforms.backgroundBottom, toShader([[6, 6, 12]]));
    renderer.screens.set(key, screen);
  }
  return screen;
}

function createRenderer() {
  createTexture(UNITS.grid, gl.RGBA8, WIDTH, HEIGHT, gl.NEAREST);
  createTexture(UNITS.light, gl.RGBA8, lightWidth, lightHeight, gl.LINEAR);
  createTexture(UNITS.pools, gl.RG16F, poolWidth, poolHeight, gl.LINEAR);
  createTexture(UNITS.waves, gl.RG16F, WAVE_COUNT, 1, gl.LINEAR);
  const rows = createTexture(UNITS.rows, gl.RGBA8, halfWidth, HEIGHT, gl.NEAREST);
  const amounts = createTexture(UNITS.amounts, gl.RGBA8, halfWidth, halfHeight, gl.LINEAR);
  const liquids = createTexture(UNITS.liquids, gl.RGBA8, halfWidth, halfHeight, gl.LINEAR);

  const stoneRows = createTexture(UNITS.stoneRows, gl.RGBA8, WIDTH, HEIGHT, gl.NEAREST);
  const stones = createTexture(UNITS.stones, gl.RGBA8, WIDTH, HEIGHT, gl.LINEAR);
  const surface = createTexture(UNITS.stoneSurface, gl.RGBA8, WIDTH * STONE_DETAIL,
    HEIGHT * STONE_DETAIL, gl.LINEAR);
  // Wood with an upright grain reads its surface sideways, which can reach over the edge.
  const woodSurface = createTexture(UNITS.woodSurface, gl.RGBA8, WIDTH * STONE_DETAIL,
    HEIGHT * STONE_DETAIL, gl.LINEAR, gl.MIRRORED_REPEAT);
  const noise = createTexture(UNITS.noise, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, gl.LINEAR, gl.REPEAT);
  const warmth = createTexture(UNITS.warmth, gl.RGBA8, halfWidth, halfHeight, gl.LINEAR);
  const air = createTexture(UNITS.air, gl.RGBA8, halfWidth, halfHeight, gl.LINEAR);
  const airPicture = createTexture(UNITS.airPicture, gl.RGBA8, WIDTH, HEIGHT, gl.LINEAR);
  const picture = createTexture(UNITS.stonePicture, gl.RGBA8, WIDTH * STONE_DETAIL,
    HEIGHT * STONE_DETAIL, gl.LINEAR);

  renderer = {
    targets: {
      rows: createTarget(rows),
      amounts: createTarget(amounts),
      liquids: createTarget(liquids),
      warmth: createTarget(warmth),
      stoneRows: createTarget(stoneRows),
      stones: createTarget(stones),
      stonePicture: createTarget(picture),
      air: createTarget(air),
      airPicture: createTarget(airPicture),
    },
    stoneRows: createProgram(FULL_TARGET, STONE_ROWS),
    stoneColumns: createProgram(FULL_TARGET, STONE_COLUMNS),
    stonePicture: createProgram(FULL_TARGET, STONE_PICTURE),
    blurRows: createProgram(FULL_TARGET, BLUR_ROWS),
    blurColumns: createProgram(FULL_TARGET, BLUR_COLUMNS),
    liquids: createProgram(FULL_TARGET, LIQUID_COLORS),
    warmth: createProgram(FULL_TARGET, WARMTH),
    screens: new Map(), // Versions of the last step, see getScreen().
    outline: createProgram(FULL_TARGET, OUTLINE),
    bubbles: createProgram(BUBBLE_CORNERS, BUBBLES),
    sparks: createProgram(BUBBLE_CORNERS, SPARKS),
    puffs: createProgram(PUFF_CORNERS, PUFFS),
    airPicture: createProgram(FULL_TARGET, AIR_PICTURE),
    puffShape: gl.createVertexArray(),
    puffBuffer: gl.createBuffer(),
    emptyShape: gl.createVertexArray(),
    bubbleShape: gl.createVertexArray(),
    bubbleBuffer: gl.createBuffer(),
  };

  // Values that never change.
  for (const { program, uniforms } of [
    renderer.blurRows, renderer.blurColumns, renderer.liquids, renderer.warmth,
    renderer.stoneRows, renderer.stoneColumns, renderer.stonePicture, renderer.airPicture]) {
    setTextures(program, uniforms);
    if (uniforms.unit) gl.uniform1f(uniforms.unit, UNIT);
  }
  const getColors = (position) => toShader(MATERIALS.map(({ colors }) => (colors ? colors[position] : [0, 0, 0])));
  gl.useProgram(renderer.liquids.program);
  gl.uniform3fv(renderer.liquids.uniforms.surfaceColors, getColors(0));
  gl.uniform3fv(renderer.liquids.uniforms.deepColors, getColors(1));
  // Prepare the usual versions now, so nothing stutters later.
  updateView();
  for (const liquid of [false, true]) {
    for (const stone of [false, true]) for (const heat of [false, true]) getScreen(liquid, stone, heat);
  }
  for (const { program, uniforms } of [renderer.bubbles, renderer.sparks]) {
    gl.useProgram(program);
    gl.uniform2f(uniforms.gridSize, WIDTH, HEIGHT);
    if (uniforms.unit) gl.uniform1f(uniforms.unit, UNIT);
  }

  // The surfaces of stone and wood and the noise are drawn here once and never again.
  const drawOnce = (shader, texture, width, height, [dark, bright]) => {
    const { program, uniforms } = createProgram(FULL_TARGET, shader);
    gl.useProgram(program);
    gl.uniform3fv(uniforms.darkStone ?? uniforms.darkWood ?? null, toShader([dark]));
    gl.uniform3fv(uniforms.brightStone ?? uniforms.brightWood ?? null, toShader([bright]));
    gl.uniform1f(uniforms.unit ?? null, UNIT);
    gl.bindVertexArray(renderer.emptyShape);
    runProgram({ program, uniforms }, createTarget(texture), width, height);
    gl.deleteProgram(program);
  };
  const { colors: stoneColors } = MATERIALS.find((material) => material.stone);
  const { colors: woodColors } = MATERIALS.find((material) => material.wood);
  drawOnce(STONE_SURFACE, surface, WIDTH * STONE_DETAIL, HEIGHT * STONE_DETAIL, stoneColors);
  drawOnce(WOOD_SURFACE, woodSurface, WIDTH * STONE_DETAIL, HEIGHT * STONE_DETAIL, woodColors);
  drawOnce(MOVING_NOISE, noise, NOISE_SIZE, NOISE_SIZE, [[0, 0, 0], [0, 0, 0]]);

  gl.bindVertexArray(renderer.puffShape);
  gl.bindBuffer(gl.ARRAY_BUFFER, renderer.puffBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, puffData.byteLength, gl.DYNAMIC_DRAW);
  for (const [name, size, offset] of [["puff", 4, 0], ["kind", 1, 16]]) {
    const attribute = gl.getAttribLocation(renderer.puffs.program, name);
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, 20, offset);
  }

  gl.bindVertexArray(renderer.bubbleShape);
  gl.bindBuffer(gl.ARRAY_BUFFER, renderer.bubbleBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, bubbleData.byteLength, gl.DYNAMIC_DRAW);
  // Bubbles and sparks share this shape, so "bubble" has the same position in both programs.
  const position = gl.getAttribLocation(renderer.bubbles.program, "bubble");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  uploadGrid(0, 0, WIDTH, HEIGHT);
  stoneStep = 0;
  reshaped.fill(1);
  restoned.fill(1);
  rewarmed.fill(1);
}

// Copies a rectangle of the grid image to the graphics card.
function uploadGrid(x, y, width, height) {
  gl.activeTexture(gl.TEXTURE0 + UNITS.grid);
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH, WIDTH);
  gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x);
  gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixelBytes);
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
  gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
  gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
}

function uploadTexture(unit, width, height, format, type, data) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, format, type, data);
}

// The graphics card can lose everything, for example after a driver restart.
canvas.addEventListener("webglcontextlost", (event) => {
  event.preventDefault(); // Ask the browser to restore it.
  renderer = null;
});
canvas.addEventListener("webglcontextrestored", createRenderer);

// Position of the picture on the canvas, in canvas pixels.
const view = { x: 0, y: 0, width: 0, height: 0, scale: 1 };

// Fits the picture into the window: as large as possible, centered, and with
// its proportions unchanged. Runs before every frame, so the canvas is always
// redrawn right after its size has changed. The grid itself is never touched.
function updateView() {
  // One canvas pixel for each screen pixel, so the browser never rescales it.
  const width = Math.max(1, Math.round(canvas.clientWidth * window.devicePixelRatio));
  const height = Math.max(1, Math.round(canvas.clientHeight * window.devicePixelRatio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  view.scale = Math.min(width / WIDTH, height / HEIGHT);
  view.width = Math.round(WIDTH * view.scale);
  view.height = Math.round(HEIGHT * view.scale);
  view.x = Math.floor((width - view.width) / 2);
  view.y = Math.floor((height - view.height) / 2);
}

function runProgram({ program, uniforms }, target, width, height) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.viewport(0, 0, width, height);
  gl.useProgram(program);
  if (uniforms.time) gl.uniform1f(uniforms.time, effectTime);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function drawScreen() {
  updateView();
  if (renderer === null) return;
  const { targets } = renderer;
  gl.bindVertexArray(renderer.emptyShape);

  uploadTexture(UNITS.light, lightWidth, lightHeight, gl.RGBA, gl.UNSIGNED_BYTE, lightBytes);
  if (hasLiquid) {
    uploadTexture(UNITS.pools, poolWidth, poolHeight, gl.RG, gl.FLOAT, pools);
    updateSurface();
    uploadTexture(UNITS.waves, WAVE_COUNT, 1, gl.RG, gl.FLOAT, surfaceData);
    // Steps 1 and 2, only where the shape of a liquid has changed.
    runOnChunks(renderer.blurRows, targets.rows, reshaped, 0, 2, 1);
    runOnChunks(renderer.blurColumns, targets.amounts, reshaped, 1, 2, 2);
    reshaped.fill(0);
    runProgram(renderer.liquids, targets.liquids, halfWidth, halfHeight);
  }

  if (rewarmed.includes(1)) {
    runOnChunks(renderer.warmth, targets.warmth, rewarmed, 1, 2, 2);
    rewarmed.fill(0);
  }
  if (hasStone) updateStone();

  const hasHeat = hasLava || puffCount > 0;
  if (puffCount > 0) drawPuffs();
  const screenProgram = getScreen(hasLiquid, hasStone, hasHeat);
  const { uniforms } = screenProgram;
  gl.useProgram(screenProgram.program);
  if (hasHeat) gl.uniform1i(uniforms.hasPuffs, puffCount > 0 ? 1 : 0);
  gl.uniform2f(uniforms.view, view.x, view.y);
  gl.uniform2f(uniforms.cellsPerPixel, WIDTH / view.width, HEIGHT / view.height);
  gl.uniform1f(uniforms.canvasHeight, canvas.height);
  runProgram(screenProgram, null, canvas.width, canvas.height);

  const hasOutline = cursor !== null && (!isIdle || drawingPointer !== null) &&
    isInside(Math.floor(cursor.x), Math.floor(cursor.y));
  if (hasOutline) drawOutline();
  if (bubbles.length > 0) drawBubbles(renderer.bubbles, bubbles);
  if (sparks.length > 0) drawBubbles(renderer.sparks, sparks);
}

// Brings the picture of stone and wood up to date. Normally this happens at once. If very
// much has changed, for example in a big fire, its three steps are spread over three frames.
const MAX_STONE_CHUNKS = 160;
const stoneMarks = new Uint8Array(CHUNKS_X * CHUNKS_Y); // What is being drawn right now.
let stoneStep = 0;

function updateStone() {
  const { targets } = renderer;
  let isSpread = true;
  if (stoneStep === 0) {
    let count = 0;
    for (const mark of restoned) if (mark !== 0) count++;
    if (count === 0) return;
    stoneMarks.set(restoned);
    restoned.fill(0);
    isSpread = count > MAX_STONE_CHUNKS;
  }
  do {
    const cells = 1 / STONE_DETAIL;
    if (stoneStep === 0) runOnChunks(renderer.stoneRows, targets.stoneRows, stoneMarks, 0, 1, 1, FADING);
    if (stoneStep === 1) runOnChunks(renderer.stoneColumns, targets.stones, stoneMarks, 1, 1, 1, FADING);
    if (stoneStep === 2) runOnChunks(renderer.stonePicture, targets.stonePicture, stoneMarks, 2, cells, cells);
    stoneStep = (stoneStep + 1) % 3;
  } while (!isSpread && stoneStep !== 0);
}

// Draws only the square around the circle, not the whole screen.
function drawOutline() {
  const x = view.x + cursor.x * view.scale;
  const y = canvas.height - (view.y + cursor.y * view.scale);
  const radius = Math.max((brushSize / 2) * view.scale, 4);
  const reach = Math.ceil(radius + 3);
  gl.bindVertexArray(renderer.emptyShape);
  gl.useProgram(renderer.outline.program);
  gl.uniform3f(renderer.outline.uniforms.circle, x, y, radius);
  gl.enable(gl.BLEND);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(Math.floor(x) - reach, Math.floor(y) - reach, 2 * reach + 1, 2 * reach + 1);
  runProgram(renderer.outline, null, canvas.width, canvas.height);
  gl.disable(gl.SCISSOR_TEST);
  gl.disable(gl.BLEND);
}

// Runs a program only on the marked chunks. "reach" is how many chunks further up and
// down it is affected by a change. A target may be smaller than the grid: one of its pixels
// stands for "cellsX" by "cellsY" cells. Chunks with the mark "skipped" are left out.
function runOnChunks({ program, uniforms }, target, marks, reach, cellsX, cellsY, skipped = 0) {
  const width = CHUNK_SIZE / cellsX;
  const height = CHUNK_SIZE / cellsY;
  const isNeeded = (x, y) => {
    for (let row = Math.max(y - reach, 0); row <= Math.min(y + reach, CHUNKS_Y - 1); row++) {
      const mark = marks[row * CHUNKS_X + x];
      if (mark === 1 || (mark !== 0 && mark !== skipped && row === y)) return true;
    }
    return false;
  };
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.viewport(0, 0, Math.ceil(WIDTH / cellsX), Math.ceil(HEIGHT / cellsY));
  gl.useProgram(program);
  if (uniforms.time) gl.uniform1f(uniforms.time, effectTime);
  gl.enable(gl.SCISSOR_TEST);
  for (let y = 0; y < CHUNKS_Y; y++) {
    for (let x = 0; x < CHUNKS_X; x++) {
      if (!isNeeded(x, y)) continue;
      const first = x;
      while (x + 1 < CHUNKS_X && isNeeded(x + 1, y)) x++;
      // A little more on both sides, because the first step looks up to 6 cells far.
      const margin = 6 / cellsX;
      gl.scissor(first * width - margin, y * height, (x - first + 1) * width + 2 * margin, height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }
  gl.disable(gl.SCISSOR_TEST);
}

// Draws all puffs into a small picture, and from that the picture of flames and clouds.
const puffData = new Float32Array(MAX_PUFFS * 5);

function drawPuffs() {
  let left = WIDTH;
  let right = 0;
  let top = HEIGHT;
  let bottom = 0;
  for (let i = 0; i < puffCount; i++) {
    const { size, strength } = MATERIALS[puffKind[i]].air;
    const age = puffAge[i];
    // Fades in quickly and out slowly, so nothing pops up or disappears suddenly.
    const visible = Math.min(age * 7, 1) * (1 - age) ** 1.2;
    // Below water there are only bubbles.
    const isWet = IS_LIQUID[cells[(puffY[i] | 0) * WIDTH + (puffX[i] | 0)]] !== 0;
    puffData[i * 5] = puffX[i];
    puffData[i * 5 + 1] = puffY[i];
    puffData[i * 5 + 2] = mix(size[0], size[1], age) * UNIT;
    puffData[i * 5 + 3] = isWet ? 0 : visible * strength;
    puffData[i * 5 + 4] = puffKind[i];
    left = Math.min(left, puffX[i]);
    right = Math.max(right, puffX[i]);
    top = Math.min(top, puffY[i]);
    bottom = Math.max(bottom, puffY[i]);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, renderer.targets.air);
  gl.viewport(0, 0, halfWidth, halfHeight);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(renderer.puffs.program);
  gl.bindVertexArray(renderer.puffShape);
  gl.bindBuffer(gl.ARRAY_BUFFER, renderer.puffBuffer);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, puffData, 0, puffCount * 5);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.drawArrays(gl.POINTS, 0, puffCount);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.BLEND);
  gl.bindVertexArray(renderer.emptyShape);

  // Only the area with puffs, and a little more for their size.
  gl.bindFramebuffer(gl.FRAMEBUFFER, renderer.targets.airPicture);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  const margin = 24 * UNIT;
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(left - margin, top - margin, right - left + 2 * margin, bottom - top + 2 * margin);
  runProgram(renderer.airPicture, renderer.targets.airPicture, WIDTH, HEIGHT);
  gl.disable(gl.SCISSOR_TEST);
}

function drawBubbles({ program, uniforms }, list) {
  list.forEach(({ x, y, size }, i) => bubbleData.set([x, y, size], i * 3));
  gl.useProgram(program);
  gl.uniform4f(uniforms.view, view.x, view.y, view.width, view.height);
  gl.uniform2f(uniforms.canvasSize, canvas.width, canvas.height);
  gl.bindVertexArray(renderer.bubbleShape);
  gl.bindBuffer(gl.ARRAY_BUFFER, renderer.bubbleBuffer);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, bubbleData);
  gl.enable(gl.BLEND);
  gl.drawArrays(gl.POINTS, 0, list.length);
  gl.disable(gl.BLEND);
}

// --- Drawing ---------------------------------------------------------------

const COLOR_CYCLE = 36; // Seconds of pouring for one trip through a palette.

let selectedMaterial = SAND;
let brushSize = 0; // Diameter in cells, set by the slider.
let liquidLeft = 0; // Liquid that may still be poured in this step.
let pourPhase = 0; // Position in the palette, 0 to 1.
let cursor = null; // { x, y } in cells while the pointer is over the canvas.
let drawingPointer = null; // Id of the pointer that is drawing.

// Scatters particles around random points on a line, denser near its center.
// They never replace anything heavier, so pouring sand cannot destroy a wall. Puffs react
// with what is already there.
function sprayLine(id, size, x1, y1, x2, y2, count, colorPhase) {
  for (let i = randomRound(count); i > 0; i--) {
    const position = Math.random();
    const angle = Math.random() * Math.PI * 2;
    const distance = (size / 2) * Math.random();
    const x = Math.floor(mix(x1, x2, position) + Math.cos(angle) * distance);
    const y = Math.floor(mix(y1, y2, position) + Math.sin(angle) * distance);
    if (MATERIALS[id].air) {
      if (!touchCell(id, x, y) && isOpenForPuffs(x, y)) addPuff(id, x, y);
      continue;
    }
    if (!canEnter(DENSITY[id], x, y)) continue;
    setCell(x, y, id, colorPhase);
    velocityX[y * WIDTH + x] = randomSpread() * 0.15 * UNIT;
    velocityY[y * WIDTH + x] = (1.6 + Math.random() * 0.6) * UNIT;
  }
}

// The grain of wood follows the brush: along the beam, no matter how it was drawn. The
// direction is an average, so small movements of the hand do not change it.
let strokeIsUpright = false;
let strokeX = 0;
let strokeY = 0;
let strokeStart = []; // Cells that were drawn before the direction was clear.

function startStroke() {
  strokeIsUpright = false;
  strokeX = 0;
  strokeY = 0;
  strokeStart = [];
}

function followStroke(dx, dy) {
  const keep = 0.98 ** (Math.hypot(dx, dy) / UNIT);
  strokeX = strokeX * keep + Math.abs(dx);
  strokeY = strokeY * keep + Math.abs(dy);
  if (strokeX + strokeY < 3 * UNIT) return;
  if (strokeY > strokeX * 1.4) strokeIsUpright = true;
  if (strokeX > strokeY * 1.4) strokeIsUpright = false;
  for (const index of strokeStart) {
    if (IS_WOOD[cells[index]] === 0) continue;
    colorIndex[index] = (colorIndex[index] & ~1) | (strokeIsUpright ? 1 : 0);
    redrawCell(index);
  }
  strokeStart = [];
}

// Fills a circle and replaces everything in it.
function fillCircle(centerX, centerY) {
  const radius = brushSize / 2;
  const middleX = Math.floor(centerX);
  const middleY = Math.floor(centerY);
  const reach = Math.ceil(radius);
  for (let y = middleY - reach; y <= middleY + reach; y++) {
    for (let x = middleX - reach; x <= middleX + reach; x++) {
      const dx = x + 0.5 - centerX;
      const dy = y + 0.5 - centerY;
      const isMiddle = x === middleX && y === middleY; // Always fill one cell.
      if (!isMiddle && dx * dx + dy * dy > radius * radius) continue;
      // Leave matching cells alone, so they keep their shade.
      if (isInside(x, y) && cells[y * WIDTH + x] !== selectedMaterial) {
        setCell(x, y, selectedMaterial, pourPhase);
        if (IS_WOOD[selectedMaterial] !== 0) {
          colorIndex[y * WIDTH + x] = selectedMaterial * COLORS_PER_ROW + (strokeIsUpright ? 1 : 0);
          if (strokeX + strokeY < 3 * UNIT) strokeStart.push(y * WIDTH + x);
        }
      }
    }
  }
  if (selectedMaterial !== EMPTY) return;
  for (let i = puffCount - 1; i >= 0; i--) {
    if (Math.hypot(puffX[i] - centerX, puffY[i] - centerY) < radius) removePuff(i);
  }
}

// Draws along a line, so fast mouse moves leave no gaps.
function drawLine(x1, y1, x2, y2) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const { spray, air } = MATERIALS[selectedMaterial];
  followStroke(x2 - x1, y2 - y1);
  if (spray) {
    let count = length * brushSize * 0.12 * spray;
    if (air) count /= UNIT_AREA; // The number of puffs does not depend on the grid.
    if (IS_LIQUID[selectedMaterial] !== 0) {
      // Spread a limited amount along the line, no matter how fast the mouse is.
      count = Math.min(count, liquidLeft);
      liquidLeft -= count;
    }
    sprayLine(selectedMaterial, brushSize, x1, y1, x2, y2, count, pourPhase);
    return;
  }
  const steps = Math.ceil(length / Math.max(brushSize / 8, 1)) || 1;
  for (let i = 0; i <= steps; i++) {
    fillCircle(mix(x1, x2, i / steps), mix(y1, y2, i / steps));
  }
}

// Called once per step while the pointer is down, even if it does not move.
function pour() {
  const { spray, air } = MATERIALS[selectedMaterial];
  const { x, y } = cursor;
  const amount = (brushSize * UNIT * spray) / (air ? UNIT_AREA : 1);
  liquidLeft = amount * 1.5;
  if (spray) sprayLine(selectedMaterial, brushSize, x, y, x, y, amount, pourPhase);
  else fillCircle(x, y);
  pourPhase = (pourPhase + 1 / (COLOR_CYCLE * 60)) % 1;
}

// Converts window coordinates to cells. Measuring the canvas each time keeps this
// exact at every window size and zoom level.
function pointerToCell(event) {
  updateView();
  const bounds = canvas.getBoundingClientRect();
  const canvasX = ((event.clientX - bounds.left) / bounds.width) * canvas.width;
  const canvasY = ((event.clientY - bounds.top) / bounds.height) * canvas.height;
  return { x: (canvasX - view.x) / view.scale, y: (canvasY - view.y) / view.scale };
}

// Pointer events cover mouse, touch and pen.
canvas.addEventListener("pointerdown", (event) => {
  if (drawingPointer !== null || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId); // Keep tracking outside the canvas.
  drawingPointer = event.pointerId;
  cursor = pointerToCell(event);
  startStroke();
  pour();
});

canvas.addEventListener("pointermove", (event) => {
  if (drawingPointer !== null && event.pointerId !== drawingPointer) return;
  const next = pointerToCell(event);
  if (drawingPointer !== null) drawLine(cursor.x, cursor.y, next.x, next.y);
  cursor = next;
});

// Fires on release and on cancel, because both end the pointer capture.
canvas.addEventListener("lostpointercapture", (event) => {
  if (event.pointerId !== drawingPointer) return;
  drawingPointer = null;
  // Hide the outline if the pointer is gone: fingers do not hover, and a mouse
  // may have been released outside the canvas.
  const isOverCanvas = document.elementFromPoint(event.clientX, event.clientY) === canvas;
  if (event.pointerType === "touch" || !isOverCanvas) cursor = null;
});

canvas.addEventListener("pointerleave", () => {
  if (drawingPointer === null) cursor = null;
});

// --- Controls --------------------------------------------------------------

const materialButtons = document.getElementById("materials");
const brushInput = document.getElementById("brush-size");
const brushValue = document.getElementById("brush-value");
const pauseButton = document.getElementById("pause");
const clearButton = document.getElementById("clear");
const autoButton = document.getElementById("auto");
const fullscreenButton = document.getElementById("fullscreen");
const paletteButtons = document.getElementById("palettes");
const paletteName = document.getElementById("palette-name");
const fpsCounter = document.getElementById("fps");

let paused = false;

// Marks one button of a group as selected.
function selectButton(selected) {
  for (const button of selected.parentElement.children) {
    button.setAttribute("aria-pressed", button === selected);
  }
}

function toCssGradient(colors) {
  return `linear-gradient(135deg, ${colors.map((color) => `rgb(${color.join(", ")})`).join(", ")})`;
}

function createSwatch(background) {
  const swatch = document.createElement("span");
  swatch.className = "swatch";
  swatch.style.background = background;
  return swatch;
}

function addMaterialButton(id) {
  const { name, colors } = MATERIALS[id];
  const button = document.createElement("button");
  button.type = "button";
  // Materials without their own colors show the palette, see style.css.
  button.append(createSwatch(colors ? toCssGradient(colors) : "var(--palette)"), name);
  button.addEventListener("click", () => {
    selectedMaterial = id;
    selectButton(button);
  });
  materialButtons.append(button);
  if (id === selectedMaterial) selectButton(button);
}

function addPaletteButton(index) {
  const { name, colors } = PALETTES[index];
  const button = document.createElement("button");
  button.type = "button";
  button.title = name;
  button.setAttribute("aria-label", name);
  button.append(createSwatch(toCssGradient(colors)));
  button.addEventListener("click", () => {
    selectedPalette = index;
    paletteName.textContent = name;
    document.body.style.setProperty("--palette", toCssGradient(colors));
    selectButton(button);
  });
  paletteButtons.append(button);
  if (index === selectedPalette) button.click();
}

// The eraser is first in the list, but its button goes last.
for (let id = 1; id < MATERIALS.length; id++) if (!MATERIALS[id].hidden) addMaterialButton(id);
addMaterialButton(EMPTY);
for (let index = 0; index < PALETTES.length; index++) addPaletteButton(index);

function updateBrushSize() {
  brushSize = Number(brushInput.value) * UNIT;
  brushValue.textContent = brushInput.value;
}
brushInput.addEventListener("input", updateBrushSize);
updateBrushSize(); // Browsers may restore the old slider position on reload.

pauseButton.addEventListener("click", () => {
  paused = !paused;
  pauseButton.textContent = paused ? "Resume" : "Pause";
});

clearButton.addEventListener("click", clearGrid);

autoButton.addEventListener("click", () => {
  autoMode = !autoMode;
  isDraining = false;
  autoButton.setAttribute("aria-pressed", autoMode);
});

window.addEventListener("keydown", (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key.toLowerCase() === "f") fpsCounter.hidden = !fpsCounter.hidden;
});

// Hidden where the browser does not allow it, for example on iPhones.
fullscreenButton.hidden = !document.fullscreenEnabled;
fullscreenButton.addEventListener("click", () => {
  const change = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
  change.catch(() => {}); // The browser may refuse. Nothing else depends on it.
});
document.addEventListener("fullscreenchange", () => {
  const label = document.fullscreenElement ? "Exit fullscreen" : "Fullscreen";
  fullscreenButton.title = label;
  fullscreenButton.setAttribute("aria-label", label);
});

// The toolbar and the cursor fade out when nobody uses them.
const IDLE_DELAY = 3000; // Milliseconds.
let isIdle = false;
let idleTimer = 0;

function setIdle(value) {
  isIdle = value;
  document.body.classList.toggle("idle", value);
}

function showControls() {
  setIdle(false);
  clearTimeout(idleTimer);
  idleTimer = setTimeout(setIdle, IDLE_DELAY, true);
}

for (const type of ["pointermove", "pointerdown", "keydown", "focusin"]) {
  window.addEventListener(type, showControls);
}
showControls();

// --- Main loop -------------------------------------------------------------

const STEP_TIME = 1000 / 60; // Milliseconds per physics step.
const MAX_STEPS_PER_FRAME = 3;
const STEP_BUDGET = 9; // Milliseconds. Leaves enough time to draw the frame.

let lastFrame = performance.now();
let unsimulatedTime = 0;
let quietFrames = 0;
let fpsFrames = 0;
let fpsStart = lastFrame;

function updateFps(now) {
  fpsFrames++;
  if (now - fpsStart < 500) return;
  fpsCounter.textContent = `${Math.round((fpsFrames * 1000) / (now - fpsStart))} FPS`;
  fpsFrames = 0;
  fpsStart = now;
}

function frame(now) {
  requestAnimationFrame(frame);
  let elapsed = Math.max(now - lastFrame, 0);
  lastFrame = now;
  updateFps(now);

  // On 60 Hz screens, ignore timing noise so every frame gets exactly one step.
  if (Math.abs(elapsed - STEP_TIME) < 2) elapsed = STEP_TIME;

  // Physics runs in fixed steps, no matter how fast the screen refreshes.
  unsimulatedTime = Math.min(unsimulatedTime + elapsed, STEP_TIME * MAX_STEPS_PER_FRAME);
  const start = performance.now();
  while (unsimulatedTime >= STEP_TIME) {
    unsimulatedTime -= STEP_TIME;
    const stepStart = performance.now();
    if (drawingPointer !== null) pour();
    if (paused) continue;
    if (autoMode) updateAuto();
    step();
    updateWaves();
    updateBubbles();
    effectTime += STEP_TIME / 1000;
    // Another step has to fit into the budget too. Otherwise one late frame would
    // cause two steps in the next one, which is then late again, and so on. Rather
    // run in slow motion for a moment.
    const end = performance.now();
    if (end - start + (end - stepStart) > STEP_BUDGET) unsimulatedTime = 0;
  }

  // Keep the last image while nothing changes. Settled grains still twinkle.
  const isActive = awakeNext.includes(1) || newStone.includes(1) || (hasGrains && !paused);
  quietFrames = isActive || drawingPointer !== null ? 0 : quietFrames + 1;
  if (quietFrames < 180) renderGrid(elapsed / STEP_TIME);
  drawScreen();
}

if (gl) {
  createRenderer();
  requestAnimationFrame(frame);
} else {
  document.body.textContent = "This simulation needs a browser with WebGL 2.";
}
