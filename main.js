"use strict";

// --- Materials -------------------------------------------------------------

// A cell stores the index of its material in this list. To add a material,
// add an entry at the end; its button is created automatically.
//
//   name     Button label.
//   colors   Two colors to blend between, as [red, green, blue].
//            Grains and solids: each particle gets its own random blend.
//            Liquids: the first is the surface, the second is deep down.
//            Leave out to use the selected palette instead.
//   density  Particles push aside anything less dense than themselves.
//   glow     true makes particles shine while they fall and cool down later.
//   liquid   true draws the material as one soft, continuous body.
//   spray    Brush output. Leave out to draw a solid shape instead.
//   splash   Chance (0 to 1) that a particle bounces after a hard landing.
//   spread   Liquids only: how many cells they can flow sideways per step.
//   update   Movement rule, called once per step. Leave out if it never moves.
const MATERIALS = [
  // Empty space must stay first: a cell value of 0 means "empty".
  { name: "Eraser", colors: [[12, 14, 22], [12, 14, 22]], density: 0 },
  { name: "Sand", density: 2, glow: true, spray: 0.7, splash: 0.2, update: updatePowder },
  {
    name: "Water",
    colors: [[112, 186, 226], [16, 48, 110]],
    density: 1,
    liquid: true,
    spray: 1.6,
    splash: 0.1,
    spread: 12,
    update: updateLiquid,
  },
  { name: "Wall", colors: [[62, 68, 88], [72, 79, 100]], density: Infinity },
];

const EMPTY = 0;
const SAND = 1;

// Typed copies of the properties that are read for every cell.
const DENSITY = Float32Array.from(MATERIALS, (material) => material.density);
const IS_FIXED = Uint8Array.from(MATERIALS, (material) => (material.update ? 0 : 1));
const IS_LIQUID = Uint8Array.from(MATERIALS, (material) => (material.liquid ? 1 : 0));
const IS_GLOWING = Uint8Array.from(MATERIALS, (material) => (material.glow ? 1 : 0));

// --- Palettes --------------------------------------------------------------

// Poured sand moves slowly through these colors and back again. To add a
// palette, add an entry; its button is created automatically.
const PALETTES = [
  {
    name: "Aurora",
    colors: [[72, 232, 170], [44, 196, 214], [88, 128, 245], [164, 102, 240], [238, 118, 204]],
  },
  {
    name: "Sunset",
    colors: [[255, 198, 112], [255, 150, 88], [246, 102, 104], [208, 78, 144], [122, 76, 178]],
  },
  {
    name: "Ocean",
    colors: [[190, 246, 234], [88, 214, 212], [40, 158, 216], [44, 106, 208], [72, 76, 182]],
  },
  {
    name: "Candy",
    colors: [[255, 158, 200], [255, 198, 150], [255, 240, 176], [160, 234, 202], [152, 190, 255],
      [204, 166, 255]],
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

MATERIALS.forEach(({ colors, liquid }, id) => {
  if (!colors) return;
  for (let i = 0; i < COLORS_PER_ROW; i++) {
    // Liquids change color quickly near the surface, then slowly.
    const blend = liquid ? Math.sqrt(i / 255) : i / 255;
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
    // Thin lighter and darker layers inside the wide color bands.
    const layer = 1 + 0.09 * Math.sin((i / COLORS_PER_ROW) * Math.PI * 2 * 14);
    setTableColor(row, i, colors[stop], colors[stop + 1], blend * blend * (3 - 2 * blend), layer);
  }
});

let selectedPalette = 0;

// --- Grid ------------------------------------------------------------------

// The grid is created once and never changes. It has the shape of the screen, so
// it fits exactly in fullscreen. In other windows the picture is only scaled.
const TARGET_CELLS = 480 * 270;

function getScreenRatio() {
  const longSide = Math.max(screen.width, screen.height);
  const shortSide = Math.min(screen.width, screen.height);
  // Some phones report the same width and height no matter how they are held.
  const isPortrait = screen.orientation
    ? screen.orientation.type.startsWith("portrait")
    : screen.height > screen.width;
  return isPortrait ? shortSide / longSide : longSide / shortSide;
}

const WIDTH = Math.round(Math.sqrt(TARGET_CELLS * getScreenRatio()));
const HEIGHT = Math.round(TARGET_CELLS / WIDTH);
const CELL_COUNT = WIDTH * HEIGHT;

// One entry per cell, stored row by row: index = y * WIDTH + x.
const cells = new Uint8Array(CELL_COUNT); // Material index.
const colorIndex = new Uint16Array(CELL_COUNT); // Position in colorTable.
const heat = new Float32Array(CELL_COUNT); // 1 for falling grains, 0 once cooled down.
const velocityX = new Float32Array(CELL_COUNT); // Cells per step.
const velocityY = new Float32Array(CELL_COUNT);
const moved = new Uint8Array(CELL_COUNT); // 1 if the particle had its turn this step.

// The grid is split into chunks, and chunks where nothing happens are skipped.
const CHUNK_SIZE = 16;
const CHUNKS_X = Math.ceil(WIDTH / CHUNK_SIZE);
const CHUNKS_Y = Math.ceil(HEIGHT / CHUNK_SIZE);
let awake = new Uint8Array(CHUNKS_X * CHUNKS_Y); // Chunks to update this step.
let awakeNext = new Uint8Array(CHUNKS_X * CHUNKS_Y); // Chunks to update next step.

function isInside(x, y) {
  return x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT;
}

// Makes sure a cell and its direct neighbors are updated in the next step.
function wake(x, y) {
  const left = x > 0 ? ((x - 1) / CHUNK_SIZE) | 0 : 0;
  const right = x < WIDTH - 1 ? ((x + 1) / CHUNK_SIZE) | 0 : CHUNKS_X - 1;
  const top = (y > 0 ? ((y - 1) / CHUNK_SIZE) | 0 : 0) * CHUNKS_X;
  const bottom = (y < HEIGHT - 1 ? ((y + 1) / CHUNK_SIZE) | 0 : CHUNKS_Y - 1) * CHUNKS_X;
  awakeNext[top + left] = 1;
  awakeNext[top + right] = 1;
  awakeNext[bottom + left] = 1;
  awakeNext[bottom + right] = 1;
}

// "colorPhase" (0 to 1) is the position in the palette. A little randomness
// blends the layers of sand into each other.
function setCell(x, y, id, colorPhase = 0) {
  const index = y * WIDTH + x;
  const { colors, glow } = MATERIALS[id];
  const row = colors ? id : MATERIALS.length + selectedPalette;
  const position = colors
    ? (Math.random() + Math.random()) * 0.5 * COLORS_PER_ROW
    : (colorPhase + randomSpread() * 0.018 + 1) * COLORS_PER_ROW;
  cells[index] = id;
  colorIndex[index] = row * COLORS_PER_ROW + (position & 255);
  heat[index] = glow ? 1 : 0;
  velocityX[index] = 0;
  velocityY[index] = 0;
  wake(x, y);
}

function removeCell(x, y) {
  const index = y * WIDTH + x;
  cells[index] = EMPTY;
  heat[index] = 0;
  velocityX[index] = 0;
  velocityY[index] = 0;
  wake(x, y);
}

function clearGrid() {
  for (const array of [cells, heat, velocityX, velocityY]) array.fill(0);
  awakeNext.fill(1);
}

// --- Movement helpers ------------------------------------------------------

const GRAVITY = 0.15; // Speed gained per step.
const MAX_SPEED = 5.5; // Cells per step.
const SINK_SPEED = 2.4; // Top speed inside a liquid.
const RESTING_SPEED = 1; // Anything falling slower still supports what is above it.
const SPLASH_SPEED = 2.5; // Slowest landing that can splash.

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
  moved[from] = cells[from] === EMPTY ? 0 : 1;
  moved[to] = 1;
  wake(x1, y1);
  wake(x2, y2);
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
  trip.blocked = false;

  for (let i = 1; i <= steps; i++) {
    const nextX = x + signX * ((distanceX * i / steps + 0.5) | 0);
    const nextY = y + signY * ((distanceY * i / steps + 0.5) | 0);
    if (!canStep(density, currentX, currentY, nextX, nextY)) {
      trip.blocked = true;
      break;
    }
    if (cells[nextY * WIDTH + nextX] !== EMPTY) {
      // Swap with liquid cell by cell, so it is only pushed aside by one cell.
      if (currentX !== startX || currentY !== startY) move(startX, startY, currentX, currentY);
      move(currentX, currentY, nextX, nextY);
      startX = nextX;
      startY = nextY;
      liquidCells++;
    }
    currentX = nextX;
    currentY = nextY;
    if (liquidCells === 3) break; // Liquid slows particles down.
  }

  if (currentX !== startX || currentY !== startY) move(startX, startY, currentX, currentY);
  trip.x = currentX;
  trip.y = currentY;
  trip.wet = liquidCells > 0;
}

// --- Movement rules --------------------------------------------------------

// True if the particle rests on something that is not falling away itself.
function isSupported(density, x, y) {
  if (y === HEIGHT - 1) return true;
  const below = (y + 1) * WIDTH + x;
  if (DENSITY[cells[below]] < density) return false;
  if (IS_FIXED[cells[below]] || y + 2 === HEIGHT) return true;
  return velocityY[below] < RESTING_SPEED && cells[below + WIDTH] !== EMPTY;
}

// Free fall: accelerate, move along the velocity and react to what was hit.
function fall(x, y, material) {
  const density = material.density;
  const index = y * WIDTH + x;
  let vx = velocityX[index] * 0.99; // A little air drag.
  let vy = Math.min(velocityY[index] + GRAVITY, MAX_SPEED);

  travel(x, y, randomRound(vx), randomRound(vy));
  x = trip.x;
  y = trip.y;

  if (trip.wet) {
    // Faster than anything can sink, so it has just come from the air.
    if (vy > SINK_SPEED + 2 * GRAVITY) {
      addRipple(x, 0.04);
      if (material.glow) addLight(lightPulses, x, y, colorIndex[y * WIDTH + x] * 3, 0.2);
    }
    vx *= 0.85;
    vy = Math.min(vy, SINK_SPEED);
  }
  if (trip.blocked) {
    if (vy > 0 && !canEnter(density, x, y + 1)) {
      const below = (y + 1) * WIDTH + x;
      if (isSupported(density, x, y)) {
        // Landed. Hard landings may splash, the rest keep some sideways speed.
        if (material.liquid && vy > SPLASH_SPEED) addRipple(x, 0.012);
        const splashes = vy > SPLASH_SPEED && Math.random() < material.splash;
        vx = splashes ? randomSpread() * vy * 0.3 : vx * 0.6 + randomSpread() * vy * 0.2;
        vy = splashes ? -vy * (0.1 + Math.random() * 0.2) : 0;
      } else {
        // Caught up with a falling particle: pass speed on to it, but never stop
        // completely, because that would cause a traffic jam in mid-air.
        const speedBelow = velocityY[below];
        velocityY[below] = Math.max(speedBelow, vy);
        vy = Math.max(speedBelow, vy * 0.7);
      }
    } else {
      vx *= -0.3; // Bounced off something at the side or above.
      vy = Math.max(vy, 0);
    }
  }

  const end = y * WIDTH + x;
  velocityX[end] = vx;
  velocityY[end] = vy;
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
  if (velocityY[index] < 0 || !isSupported(density, x, y)) {
    fall(x, y, material);
    return;
  }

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
    speed = 1;
  }

  for (let steps = randomRound(speed); steps > 0; steps--) {
    if (canStep(density, x, y, x + side, y + 1)) {
      move(x, y, x + side, y + 1);
      x += side;
      y++;
      speed = Math.min(speed + 0.25, 3);
    } else if (canEnter(density, x + side, y)) {
      move(x, y, x + side, y);
      x += side;
      speed *= 0.7;
    } else {
      speed = 0;
      break;
    }
    if (canEnter(density, x, y + 1)) {
      // Rolled over an edge. Grains scatter, so they don't block each other.
      speed += Math.random() * 1.5;
      break;
    }
  }

  const end = y * WIDTH + x;
  velocityX[end] = side * Math.max(speed - 0.05, 0);
  velocityY[end] = 0;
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

// Pressure: pushes liquid out of an open side, faster the higher the liquid
// stands. The particles are taken from the surface further back, because that is
// where the level drops. This makes tall columns collapse and pools level out.
const pressingColumns = new Uint16Array(WIDTH);

function pushSideways(x, y, side, material) {
  const density = material.density;
  if (!canEnter(density, x + side, y)) return false;

  // Follow this liquid back from the opening and collect the columns that stand
  // higher. Liquid that is still falling does not press on what is below it.
  const id = cells[y * WIDTH + x];
  const isPressing = (column, row) =>
    row >= 0 && cells[row * WIDTH + column] === id &&
    velocityY[row * WIDTH + column] < RESTING_SPEED;
  let count = 0;
  let isFallingAbove = false;
  for (let column = x; isInside(column, y) && cells[y * WIDTH + column] === id; column -= side) {
    if (isPressing(column, y - 1)) pressingColumns[count++] = column;
    else if (y > 0 && cells[(y - 1) * WIDTH + column] === id) isFallingAbove = true;
  }
  // Stay awake while liquid is still landing further back.
  if (isFallingAbove) wake(x, y);
  if (count === 0) return false;

  let pushed = 0;
  while (pushed < MAX_SPEED && canEnter(density, x + side * (pushed + 1), y)) {
    const column = pressingColumns[(Math.random() * count) | 0];
    let top = y;
    while (isPressing(column, top - 1)) top--;
    const speed = Math.sqrt(2 * GRAVITY * (y - top));
    if (top === y || pushed > speed || moved[top * WIDTH + column] !== 0) break;

    pushed++;
    move(column, top, x + side * pushed, y);
    velocityX[y * WIDTH + x + side * pushed] = side * Math.min(speed, MAX_SPEED);
  }
  return true;
}

// Liquids fall, then flow toward the nearest lower spot. Without a lower spot
// they stay still, which is why a level surface does not jitter.
function updateLiquid(x, y, material) {
  const density = material.density;
  const index = y * WIDTH + x;
  if (velocityY[index] < 0 || !isSupported(density, x, y)) {
    fall(x, y, material);
    return;
  }

  const firstSide = randomSide();
  const pushedFirst = pushSideways(x, y, firstSide, material);
  const pushedSecond = pushSideways(x, y, -firstSide, material);
  if (pushedFirst || pushedSecond) {
    wake(x, y);
    return;
  }

  let side = 0;
  let stepsLeft = material.spread;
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
  velocityX[end] = side; // Carries it over an edge in a small arc.
  velocityY[end] = 0;
  if (side !== 0) wake(x, y);
}

// --- Simulation step -------------------------------------------------------

function step() {
  [awake, awakeNext] = [awakeNext, awake];
  awakeNext.fill(0);
  moved.fill(0);

  // Bottom to top, so a falling column moves together.
  for (let y = HEIGHT - 1; y >= 0; y--) {
    const chunkRow = ((y / CHUNK_SIZE) | 0) * CHUNKS_X;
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
        if (cells[index] === EMPTY || moved[index] !== 0) continue;
        const material = MATERIALS[cells[index]];
        if (material.update) material.update(x, y, material);
      }
    }
  }
}

// --- Ripples and auto mode -------------------------------------------------

// Waves on liquid surfaces: one height and one speed per column, which pull on
// their neighbors like a row of springs. They only change how liquid is drawn.
const waveHeight = new Float32Array(WIDTH);
const waveSpeed = new Float32Array(WIDTH);
const MAX_WAVE = 2.5;
let waveTime = 0;

// The push swings up and down, so a steady stream sends out one wave after
// another instead of just pressing the surface down.
function addRipple(x, strength) {
  strength *= Math.sin(waveTime * 0.13);
  for (let i = Math.max(x - 3, 0); i <= Math.min(x + 3, WIDTH - 1); i++) {
    waveSpeed[i] -= strength * (1 - Math.abs(i - x) / 4);
  }
}

function updateWaves() {
  waveTime++;
  for (let x = 0; x < WIDTH; x++) {
    const left = waveHeight[Math.max(x - 1, 0)];
    const right = waveHeight[Math.min(x + 1, WIDTH - 1)];
    const pull = (left + right - 2 * waveHeight[x]) * 0.25 - waveHeight[x] * 0.004;
    waveSpeed[x] = (waveSpeed[x] + pull) * 0.985;
  }
  for (let x = 0; x < WIDTH; x++) {
    const height = waveHeight[x] + waveSpeed[x];
    waveHeight[x] = Math.min(Math.max(height, -MAX_WAVE), MAX_WAVE);
  }
}

// Auto mode: a few streams wander from side to side. When the sand gets close
// to the top, it sinks through the floor like in an hourglass.
const AUTO_STREAM_SIZE = 6; // Diameter in cells.
const AUTO_STREAM_FLOW = 4; // Grains per step for each stream.
let autoMode = false;
let autoSteps = 0;
let isDraining = false;
let drainSpeed = 0; // Grows from 0 to 1, so draining starts gently.
let stepsSinceDrained = 0;
const drainOffset = new Float32Array(WIDTH); // Pending movement per column.

function updateAuto() {
  autoSteps++;
  const streams = Math.max(2, Math.round(WIDTH / 160));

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
    sprayLine(SAND, AUTO_STREAM_SIZE, x, 3, x, 3, AUTO_STREAM_FLOW, phase);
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
  let resting = 0;
  for (let index = topRow * WIDTH; index < (topRow + 1) * WIDTH; index++) {
    if (IS_FIXED[cells[index]] === 0 && velocityY[index] < RESTING_SPEED) resting++;
  }
  if (resting < 8) return false;

  let filled = 0;
  for (let index = 0; index < CELL_COUNT; index++) if (cells[index] !== EMPTY) filled++;
  return filled > CELL_COUNT * 0.5;
}

// Lowers whole columns, which keeps the color layers intact. Columns near a
// funnel sink faster, so the layers bend toward it.
function drainFloor(funnels) {
  drainSpeed = Math.min(drainSpeed + 1 / 240, 1);
  stepsSinceDrained++;
  for (let x = 0; x < WIDTH; x++) {
    const funnel = 0.5 - 0.5 * Math.cos(((x + 0.5) / WIDTH) * funnels * Math.PI * 2);
    drainOffset[x] += drainSpeed * (0.22 + 0.3 * funnel);
    if (drainOffset[x] < 1) continue;
    drainOffset[x] -= 1;
    if (lowerColumn(x)) stepsSinceDrained = 0;
  }
  // Start again once nothing has reached the floor for a while.
  if (stepsSinceDrained > 90) isDraining = false;
}

// Moves everything that rests on the floor down by one cell, up to the first
// gap or wall. Returns false if there is nothing to move.
function lowerColumn(x) {
  let y = HEIGHT - 1;
  if (IS_FIXED[cells[y * WIDTH + x]] !== 0) return false;
  for (; y > 0 && IS_FIXED[cells[(y - 1) * WIDTH + x]] === 0; y--) {
    const to = y * WIDTH + x;
    const from = to - WIDTH;
    cells[to] = cells[from];
    colorIndex[to] = colorIndex[from];
    heat[to] = heat[from];
    velocityX[to] = velocityX[from];
    velocityY[to] = velocityY[from];
  }
  removeCell(x, y);
  return true;
}

// --- Rendering: grid to image ----------------------------------------------

// The grid is drawn into this small image, which is then scaled up smoothly.
const gridCanvas = document.createElement("canvas");
gridCanvas.width = WIDTH;
gridCanvas.height = HEIGHT;
const gridContext = gridCanvas.getContext("2d");
const image = gridContext.createImageData(WIDTH, HEIGHT);
image.data.fill(255);
const imageBytes = new Uint8Array(image.data.buffer); // Faster, does not clamp.

// A vertical gradient. A little noise hides the steps between dark colors.
const BACKGROUND_TOP = [13, 15, 29];
const BACKGROUND_BOTTOM = [6, 7, 15];
const background = new Uint8Array(CELL_COUNT * 3);
for (let i = 0; i < background.length; i++) {
  const channel = i % 3;
  const blend = i / background.length;
  background[i] = mix(BACKGROUND_TOP[channel], BACKGROUND_BOTTOM[channel], blend) + Math.random();
}

// Colors without light: red, green and blue for each cell. They stay from frame
// to frame, because trails fade out slowly.
const pixels = Uint8ClampedArray.from(background);

// Light is collected in an even smaller image, blurred and added on top. It has
// a margin around the grid, so the glow does not end at the edge of the picture.
const LIGHT_SCALE = 4; // Grid cells per light cell.
const LIGHT_MARGIN = 12; // Light cells.
const lightWidth = Math.ceil(WIDTH / LIGHT_SCALE) + LIGHT_MARGIN * 2;
const lightHeight = Math.ceil(HEIGHT / LIGHT_SCALE) + LIGHT_MARGIN * 2;
const lightCanvas = document.createElement("canvas");
lightCanvas.width = lightWidth;
lightCanvas.height = lightHeight;
const lightContext = lightCanvas.getContext("2d");
const lightImage = lightContext.createImageData(lightWidth, lightHeight);
lightImage.data.fill(255);

// Red, green and blue for each light cell.
const lightSize = lightWidth * lightHeight * 3;
const lightInput = new Float32Array(lightSize); // Collected in the current frame.
const lightPulses = new Float32Array(lightSize); // Fading light from grains that hit liquid.
const restingLight = new Float32Array(lightSize); // Sum of the settled grain colors.
const restingCount = new Uint8Array(lightWidth * lightHeight); // Number of settled grains.
const light = new Float32Array(lightSize); // Follows the input with a delay.
const lightCore = new Float32Array(lightSize); // Slightly blurred.
const lightHalo = new Float32Array(lightSize); // Strongly blurred.
const lightSpare = new Float32Array(lightSize);
const lightFinal = new Float32Array(lightSize); // Ready to be added, 0 to 255.

function getLightCell(x, y) {
  return (((y / LIGHT_SCALE) | 0) + LIGHT_MARGIN) * lightWidth +
    ((x / LIGHT_SCALE) | 0) + LIGHT_MARGIN;
}

function addLight(target, x, y, color, amount) {
  const index = getLightCell(x, y) * 3;
  target[index] += colorTable[color] * amount;
  target[index + 1] += colorTable[color + 1] * amount;
  target[index + 2] += colorTable[color + 2] * amount;
}

function addRestingLight(x, y, color) {
  const cell = getLightCell(x, y);
  restingCount[cell]++;
  restingLight[cell * 3] += colorTable[color];
  restingLight[cell * 3 + 1] += colorTable[color + 1];
  restingLight[cell * 3 + 2] += colorTable[color + 2];
}

const blurredRows = new Float32Array(CELL_COUNT);
const liquidAmount = new Float32Array(CELL_COUNT); // Blurred, 0 to 1.
let depthAbove = new Float32Array(WIDTH);
let depthHere = new Float32Array(WIDTH);

// Blurs the liquid cells, which turns separate particles into one soft shape.
// Weights are 1-4-6-4-1, first along rows and then along columns.
function blurLiquid() {
  if (!MATERIALS.some((material, id) => material.liquid && cells.includes(id))) {
    liquidAmount.fill(0);
    return;
  }
  for (let y = 0; y < HEIGHT; y++) {
    const row = y * WIDTH;
    let a = IS_LIQUID[cells[row]];
    let b = a;
    let c = a;
    let d = IS_LIQUID[cells[row + 1]];
    for (let x = 0; x < WIDTH; x++) {
      const e = x + 2 < WIDTH ? IS_LIQUID[cells[row + x + 2]] : d;
      blurredRows[row + x] = (a + e + 4 * (b + d) + 6 * c) / 16;
      a = b;
      b = c;
      c = d;
      d = e;
    }
  }
  for (let y = 0; y < HEIGHT; y++) {
    const above2 = Math.max(y - 2, 0) * WIDTH;
    const above1 = Math.max(y - 1, 0) * WIDTH;
    const row = y * WIDTH;
    const below1 = Math.min(y + 1, HEIGHT - 1) * WIDTH;
    const below2 = Math.min(y + 2, HEIGHT - 1) * WIDTH;
    for (let x = 0; x < WIDTH; x++) {
      liquidAmount[row + x] =
        (blurredRows[above2 + x] + blurredRows[below2 + x] +
          4 * (blurredRows[above1 + x] + blurredRows[below1 + x]) +
          6 * blurredRows[row + x]) / 16;
    }
  }
}

// Finds a liquid next to an empty cell, to color the soft edge around it.
function findLiquidNear(x, y) {
  const index = y * WIDTH + x;
  if (y < HEIGHT - 1 && IS_LIQUID[cells[index + WIDTH]]) return cells[index + WIDTH];
  if (x > 0 && IS_LIQUID[cells[index - 1]]) return cells[index - 1];
  if (x < WIDTH - 1 && IS_LIQUID[cells[index + 1]]) return cells[index + 1];
  if (y > 0 && IS_LIQUID[cells[index - WIDTH]]) return cells[index - WIDTH];
  return EMPTY;
}

// The amount of liquid at a cell, moved up or down by the waves.
function wavyLiquidAmount(x, y) {
  const index = y * WIDTH + x;
  const here = liquidAmount[index];
  const wave = waveHeight[x];
  if (wave > -0.05 && wave < 0.05) return here;

  // Look below for a raised surface and above for a lowered one.
  const shift = Math.abs(wave);
  const whole = shift | 0;
  const direction = wave > 0 ? WIDTH : -WIDTH;
  const near = index + direction * whole;
  const far = near + direction;
  if (far < 0 || far >= CELL_COUNT) return here;
  const shifted = mix(liquidAmount[near], liquidAmount[far], shift - whole);
  return wave > 0 ? Math.max(here, shifted) : Math.min(here, shifted);
}

let hasGrains = false; // True if the last image contained glowing grains.
const SETTLED_BRIGHTNESS = 0.8;
const TRAIL = 0.8; // How much of a light trail is left after one step.

// Colors every cell and collects the light. "steps" is the time since the last
// frame in physics steps.
function renderGrid(steps) {
  blurLiquid();
  depthAbove.fill(0);
  lightInput.fill(0);
  restingLight.fill(0);
  restingCount.fill(0);
  const trail = Math.pow(TRAIL, steps);
  const liquidTrail = Math.pow(0.5, steps);
  const simulatedSteps = paused ? 0 : steps; // Glowing stops while paused.
  const cooling = Math.pow(0.986, simulatedSteps);
  const heating = 1 - Math.pow(0.85, simulatedSteps);
  hasGrains = false;

  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const index = y * WIDTH + x;
      const pixel = index * 3;
      let id = cells[index];

      if (id !== EMPTY && IS_LIQUID[id] === 0) {
        depthHere[x] = depthAbove[x];
        if (IS_GLOWING[id] !== 0) {
          drawGrain(x, y, index, cooling, heating);
          hasGrains = true;
          continue;
        }
        const color = colorIndex[index] * 3;
        pixels[pixel] = colorTable[color];
        pixels[pixel + 1] = colorTable[color + 1];
        pixels[pixel + 2] = colorTable[color + 2];
        continue;
      }

      const amount = wavyLiquidAmount(x, y);
      const backgroundRed = background[index * 3];
      const backgroundGreen = background[index * 3 + 1];
      const backgroundBlue = background[index * 3 + 2];

      // Most cells are empty: show the background and fade out light trails.
      // "| 0" rounds toward the new color, so old colors fade out completely.
      if (id === EMPTY && amount <= 0.08) {
        pixels[pixel] = backgroundRed + ((pixels[pixel] - backgroundRed) * trail | 0);
        pixels[pixel + 1] = backgroundGreen + ((pixels[pixel + 1] - backgroundGreen) * trail | 0);
        pixels[pixel + 2] = backgroundBlue + ((pixels[pixel + 2] - backgroundBlue) * trail | 0);
        depthHere[x] = 0;
        continue;
      }

      // Depth below the surface, averaged with the neighbors above.
      let depth = 0;
      let opacity = Math.min(Math.max((amount - 0.08) / 0.42, 0), 1);
      opacity = opacity * opacity * (3 - 2 * opacity);
      if (id !== EMPTY) {
        const above = depthAbove[x];
        const aboveLeft = x > 0 ? depthAbove[x - 1] : above;
        const aboveRight = x < WIDTH - 1 ? depthAbove[x + 1] : above;
        depth = (aboveLeft + 2 * above + aboveRight) / 4 + 1;
        // Keep single drops visible.
        if (liquidAmount[index] < 0.45) opacity = Math.max(opacity, 0.5);
      } else {
        id = findLiquidNear(x, y);
      }
      depthHere[x] = depth;

      const color = (id * COLORS_PER_ROW + Math.min(depth * 2, 255) | 0) * 3;
      const red = mix(backgroundRed, colorTable[color], opacity) | 0;
      const green = mix(backgroundGreen, colorTable[color + 1], opacity) | 0;
      const blue = mix(backgroundBlue, colorTable[color + 2], opacity) | 0;
      pixels[pixel] = red + ((pixels[pixel] - red) * liquidTrail | 0);
      pixels[pixel + 1] = green + ((pixels[pixel + 1] - green) * liquidTrail | 0);
      pixels[pixel + 2] = blue + ((pixels[pixel + 2] - blue) * liquidTrail | 0);
      if (opacity > 0.5) addLight(lightInput, x, y, color, 0.003);
      if (velocityY[index] > 1.5 && liquidAmount[index] < 0.45 && cells[index] !== EMPTY) {
        drawTrail(x, y, index, red * 0.8, green * 0.8, blue * 0.8);
      }
    }
    [depthAbove, depthHere] = [depthHere, depthAbove];
  }

  drawTwinkles(simulatedSteps);
  updateLight(steps);
  combineImage();
}

// Draws one glowing grain: bright while it falls, softer once it has settled.
function drawGrain(x, y, index, cooling, heating) {
  const speed = velocityY[index];
  let warmth = heat[index];
  // Liquid cools grains down, even while they are still sinking.
  const isFalling = speed > 1.5 && (y === 0 || IS_LIQUID[cells[index - WIDTH]] === 0);
  if (isFalling) warmth += (1 - warmth) * heating;
  else warmth = warmth < 0.004 ? 0 : warmth * cooling;
  heat[index] = warmth;

  const color = colorIndex[index] * 3;
  const pixel = index * 3;
  if (!isFalling) addRestingLight(x, y, color);
  if (warmth === 0) {
    // Most grains have cooled down completely and need no further work.
    pixels[pixel] = colorTable[color] * SETTLED_BRIGHTNESS;
    pixels[pixel + 1] = colorTable[color + 1] * SETTLED_BRIGHTNESS;
    pixels[pixel + 2] = colorTable[color + 2] * SETTLED_BRIGHTNESS;
    return;
  }
  const brightness = SETTLED_BRIGHTNESS + (1 - SETTLED_BRIGHTNESS) * warmth;
  const white = 35 * warmth * warmth;
  const red = colorTable[color] * brightness + white;
  const green = colorTable[color + 1] * brightness + white;
  const blue = colorTable[color + 2] * brightness + white;
  pixels[pixel] = red;
  pixels[pixel + 1] = green;
  pixels[pixel + 2] = blue;
  addLight(lightInput, x, y, color, (isFalling ? 0.6 : 0.05) * warmth * warmth);
  if (isFalling) drawTrail(x, y, index, red * 0.85, green * 0.85, blue * 0.85);
}

// Fills the gap to the previous position of a falling particle, so its trail is
// one soft line instead of separate dots.
function drawTrail(x, y, index, red, green, blue) {
  const speed = velocityY[index];
  const length = Math.min(Math.ceil(speed), y);
  const slope = velocityX[index] / speed;
  for (let i = 1; i <= length; i++) {
    const trailX = x - Math.round(slope * i);
    if (trailX < 0 || trailX >= WIDTH) return;
    const trailIndex = (y - i) * WIDTH + trailX;
    if (cells[trailIndex] !== EMPTY) return;
    const strength = 1 - i / (length + 1);
    const pixel = trailIndex * 3;
    pixels[pixel] = Math.max(pixels[pixel], red * strength);
    pixels[pixel + 1] = Math.max(pixels[pixel + 1], green * strength);
    pixels[pixel + 2] = Math.max(pixels[pixel + 2], blue * strength);
  }
}

// A few settled grains light up softly: { index, age, duration } in steps.
const twinkles = [];
const TWINKLE_CHANCE = 0.4; // Attempts per step at a random cell.

function drawTwinkles(steps) {
  if (Math.random() < TWINKLE_CHANCE * steps) {
    const index = (Math.random() * CELL_COUNT) | 0;
    if (IS_GLOWING[cells[index]] !== 0 && heat[index] < 0.1) {
      twinkles.push({ index, age: 0, duration: 90 + Math.random() * 90 });
    }
  }
  for (let i = twinkles.length - 1; i >= 0; i--) {
    const twinkle = twinkles[i];
    const { index } = twinkle;
    twinkle.age += steps;
    if (twinkle.age >= twinkle.duration || IS_GLOWING[cells[index]] === 0) {
      twinkles.splice(i, 1);
      continue;
    }
    const strength = Math.sin((twinkle.age / twinkle.duration) * Math.PI) ** 2;
    const color = colorIndex[index] * 3;
    for (let channel = 0; channel < 3; channel++) {
      const bright = colorTable[color + channel] * 0.6 + 102;
      pixels[index * 3 + channel] = mix(pixels[index * 3 + channel], bright, strength);
    }
    addLight(lightInput, index % WIDTH, (index / WIDTH) | 0, color, strength * 0.3);
  }
}

// One blur pass over rows or columns. "stride" is the distance between samples
// in light cells: larger strides reach further at the same cost. The margin
// stays dark at its outer edge, so cells without neighbors are skipped.
function blurLight(source, target, stride, alongRows) {
  const offset = (alongRows ? stride : stride * lightWidth) * 3;
  target.fill(0);
  for (let i = offset; i < lightSize - offset; i++) {
    target[i] = source[i] * 0.5 + (source[i - offset] + source[i + offset]) * 0.25;
  }
}

// Settled grains give off a permanent light. It depends on the average color of
// a light cell and only a little on the number of grains, so a thin layer glows
// too and a big pile does not get brighter and brighter.
const RESTING_GLOW = 0.75;

function updateLight(steps) {
  for (let cell = 0; cell < restingCount.length; cell++) {
    const count = restingCount[cell];
    if (count === 0) continue;
    const coverage = Math.sqrt(count) / LIGHT_SCALE; // 1 for a full light cell.
    const amount = (coverage * RESTING_GLOW) / count;
    for (let i = cell * 3; i < cell * 3 + 3; i++) lightInput[i] += restingLight[i] * amount;
  }

  // Light follows its sources with a delay, so it never flickers.
  const follow = 1 - Math.pow(0.84, steps);
  const fade = Math.pow(0.95, steps);
  for (let i = 0; i < lightSize; i++) {
    light[i] += (lightInput[i] + lightPulses[i] - light[i]) * follow;
    lightPulses[i] *= fade;
  }

  // A small blur gives a bright core and a wide one a soft halo around it.
  blurLight(light, lightSpare, 1, true);
  blurLight(lightSpare, lightCore, 1, false);
  lightHalo.set(lightCore);
  for (const stride of [1, 2, 3, 5]) {
    blurLight(lightHalo, lightSpare, stride, true);
    blurLight(lightSpare, lightHalo, stride, false);
  }

  const data = lightImage.data;
  for (let i = 0, pixel = 0; i < lightSize; i += 3, pixel += 4) {
    const red = lightCore[i] * 0.7 + lightHalo[i] * 1.3;
    const green = lightCore[i + 1] * 0.7 + lightHalo[i + 1] * 1.3;
    const blue = lightCore[i + 2] * 0.7 + lightHalo[i + 2] * 1.3;
    // Compresses strong light by its brightest channel, which keeps its color.
    const strength = 190 / (Math.max(red, green, blue) + 120);
    data[pixel] = lightFinal[i] = red * strength;
    data[pixel + 1] = lightFinal[i + 1] = green * strength;
    data[pixel + 2] = lightFinal[i + 2] = blue * strength;
  }
  lightContext.putImageData(lightImage, 0, 0);
}

// How much of the light reaches a cell. Grains and solids take less, because
// blurred light on top of them would wash out the color bands.
const LIGHT_ON_GRAINS = 0.22;
const lightReceived = Float32Array.from(MATERIALS, (material, id) =>
  (id === EMPTY || material.liquid ? 1 : LIGHT_ON_GRAINS));

// For each column: the light cell to the left and the position between it and
// the next one. Blending them scales the light up smoothly.
const lightColumn = new Uint16Array(WIDTH);
const lightBlend = new Float32Array(WIDTH);
for (let x = 0; x < WIDTH; x++) {
  const position = (x + 0.5) / LIGHT_SCALE - 0.5 + LIGHT_MARGIN;
  lightColumn[x] = position | 0;
  lightBlend[x] = position - lightColumn[x];
}
const lightRow = new Float32Array(lightWidth * 3);
const COLOR_SCALE = 1 / 255; // Turns 0 to 255 into 0 to 1.

// Adds the light to the colors and writes the result into the final image.
function combineImage() {
  for (let y = 0; y < HEIGHT; y++) {
    const position = (y + 0.5) / LIGHT_SCALE - 0.5 + LIGHT_MARGIN;
    const above = (position | 0) * lightWidth * 3;
    const below = above + lightWidth * 3;
    const rowBlend = position - (position | 0);
    for (let i = 0; i < lightRow.length; i++) {
      lightRow[i] = mix(lightFinal[above + i], lightFinal[below + i], rowBlend);
    }

    for (let x = 0; x < WIDTH; x++) {
      const index = y * WIDTH + x;
      const amount = lightReceived[cells[index]];
      const left = lightColumn[x] * 3;
      const blend = lightBlend[x];
      const red = pixels[index * 3];
      const green = pixels[index * 3 + 1];
      const blue = pixels[index * 3 + 2];
      const addedRed = mix(lightRow[left], lightRow[left + 3], blend) * amount;
      const addedGreen = mix(lightRow[left + 1], lightRow[left + 4], blend) * amount;
      const addedBlue = mix(lightRow[left + 2], lightRow[left + 5], blend) * amount;
      // The brighter the color, the less light is added, so nothing clips.
      imageBytes[index * 4] = red + addedRed * (1 - red * COLOR_SCALE);
      imageBytes[index * 4 + 1] = green + addedGreen * (1 - green * COLOR_SCALE);
      imageBytes[index * 4 + 2] = blue + addedBlue * (1 - blue * COLOR_SCALE);
    }
  }
  gridContext.putImageData(image, 0, 0);
}

// --- Rendering: image to screen --------------------------------------------

const canvas = document.getElementById("canvas");
const context = canvas.getContext("2d", { alpha: false });

// Position of the picture on the canvas, in canvas pixels.
const view = { x: 0, y: 0, width: 0, height: 0, scale: 1 };

// Fits the picture into the window: as large as possible, centered, and with
// its proportions unchanged. Runs before every frame, so the canvas is always
// redrawn right after its size has changed. The grid itself is never touched.
function updateView() {
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  const width = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
  const height = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  view.scale = Math.min(width / WIDTH, height / HEIGHT);
  view.width = WIDTH * view.scale;
  view.height = HEIGHT * view.scale;
  view.x = (width - view.width) / 2;
  view.y = (height - view.height) / 2;
}

function drawScreen() {
  updateView();
  if (view.x >= 1 || view.y >= 1) drawSurroundings();
  context.drawImage(gridCanvas, view.x, view.y, view.width, view.height);
  if (cursor && isInside(Math.floor(cursor.x), Math.floor(cursor.y)) &&
    (!isIdle || drawingPointer !== null)) drawBrushOutline();
}

// Fills the space around the picture with the same background and lets the glow
// fade out into it.
function drawSurroundings() {
  const gradient = context.createLinearGradient(0, view.y, 0, view.y + view.height);
  gradient.addColorStop(0, `rgb(${BACKGROUND_TOP.join(", ")})`);
  gradient.addColorStop(1, `rgb(${BACKGROUND_BOTTOM.join(", ")})`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.save();
  context.beginPath();
  context.rect(0, 0, canvas.width, canvas.height);
  context.rect(view.x, view.y, view.width, view.height);
  context.clip("evenodd"); // Everything except the picture.
  context.globalCompositeOperation = "screen";
  const cellSize = LIGHT_SCALE * view.scale;
  context.drawImage(lightCanvas,
    view.x - LIGHT_MARGIN * cellSize, view.y - LIGHT_MARGIN * cellSize,
    lightWidth * cellSize, lightHeight * cellSize);
  context.restore();
}

function drawBrushOutline() {
  const radius = Math.max((brushSize / 2) * view.scale, 4);
  context.beginPath();
  context.arc(view.x + cursor.x * view.scale, view.y + cursor.y * view.scale,
    radius, 0, Math.PI * 2);
  // A dark line under a light one is visible on every material.
  context.lineWidth = 3;
  context.strokeStyle = "rgba(0, 0, 0, 0.25)";
  context.stroke();
  context.lineWidth = 1.25;
  context.strokeStyle = "rgba(255, 255, 255, 0.5)";
  context.stroke();
}

// --- Drawing ---------------------------------------------------------------

const COLOR_CYCLE = 36; // Seconds of pouring for one trip through a palette.

let selectedMaterial = SAND;
let brushSize = 8; // Diameter in cells.
let pourPhase = 0; // Position in the palette, 0 to 1.
let cursor = null; // { x, y } in cells while the pointer is over the canvas.
let drawingPointer = null; // Id of the pointer that is drawing.

// Scatters particles around random points on a line, denser near its center.
// They never replace anything heavier, so pouring sand cannot destroy a wall.
function sprayLine(id, size, x1, y1, x2, y2, count, colorPhase) {
  for (let i = randomRound(count); i > 0; i--) {
    const position = Math.random();
    const angle = Math.random() * Math.PI * 2;
    const distance = (size / 2) * Math.random();
    const x = Math.floor(mix(x1, x2, position) + Math.cos(angle) * distance);
    const y = Math.floor(mix(y1, y2, position) + Math.sin(angle) * distance);
    if (!canEnter(DENSITY[id], x, y)) continue;
    setCell(x, y, id, colorPhase);
    velocityX[y * WIDTH + x] = randomSpread() * 0.15;
    velocityY[y * WIDTH + x] = 1.6 + Math.random() * 0.6;
  }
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
      }
    }
  }
}

// Draws along a line, so fast mouse moves leave no gaps.
function drawLine(x1, y1, x2, y2) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const { spray } = MATERIALS[selectedMaterial];
  if (spray) {
    const count = length * brushSize * 0.12 * spray;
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
  const { spray } = MATERIALS[selectedMaterial];
  const { x, y } = cursor;
  if (spray) sprayLine(selectedMaterial, brushSize, x, y, x, y, brushSize * spray, pourPhase);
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
for (let id = 1; id < MATERIALS.length; id++) addMaterialButton(id);
addMaterialButton(EMPTY);
for (let index = 0; index < PALETTES.length; index++) addPaletteButton(index);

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
const MAX_STEPS_PER_FRAME = 3; // Slow down instead of freezing when overloaded.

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
  while (unsimulatedTime >= STEP_TIME) {
    unsimulatedTime -= STEP_TIME;
    if (drawingPointer !== null) pour();
    if (paused) continue;
    if (autoMode) updateAuto();
    step();
    updateWaves();
  }

  // Keep the last image while nothing changes. Settled grains still twinkle.
  const isActive = awakeNext.includes(1) || (hasGrains && !paused);
  quietFrames = isActive || drawingPointer !== null ? 0 : quietFrames + 1;
  if (quietFrames < 180) renderGrid(elapsed / STEP_TIME);
  drawScreen();
}

requestAnimationFrame(frame);
