"use strict";

// --- Materials -------------------------------------------------------------

// A cell stores the index of its material in this list. To add a material,
// add an entry at the end; its button is created automatically.
//
//   name     Button label.
//   colors   Two colors to blend between, as [red, green, blue].
//            Grains and solids: each particle gets its own random blend.
//            Liquids: the first is the thin surface line, the second the body.
//            Leave out to use the selected palette instead.
//   density  Particles push aside anything less dense than themselves.
//   glow     true makes particles shine while they fall and cool down later.
//   liquid   true draws the material as one continuous, slightly clear body.
//   spray    Brush output. Leave out to draw a solid shape instead.
//   splash   Chance (0 to 1) that a particle bounces after a hard landing.
//   spread   Liquids only: how far they can flow sideways per step.
//   update   Movement rule, called once per step. Leave out if it never moves.
const MATERIALS = [
  // Empty space must stay first: a cell value of 0 means "empty".
  { name: "Eraser", colors: [[12, 14, 22], [12, 14, 22]], density: 0 },
  { name: "Sand", density: 2, glow: true, spray: 0.7, splash: 0.2, update: updatePowder },
  {
    name: "Water",
    colors: [[120, 205, 255], [14, 62, 190]],
    density: 1,
    liquid: true,
    spray: 1.6,
    splash: 0.1,
    spread: 12,
    update: updateLiquid,
  },
  { name: "Wall", colors: [[70, 70, 80], [82, 82, 92]], density: Infinity },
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

MATERIALS.forEach(({ colors, liquid }, id) => {
  if (!colors) return;
  for (let i = 0; i < COLORS_PER_ROW; i++) {
    const blend = i / 255;
    if (!liquid) setTableColor(id, i, colors[0], colors[1], blend);
    // Liquids: the surface line comes first, then the body from top to bottom.
    else if (i === 0) setTableColor(id, i, colors[0], colors[0], 0);
    else setTableColor(id, i, colors[1], colors[1], 0, 1.15 - 0.4 * blend);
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
const heat = new Float32Array(CELL_COUNT); // 1 for falling grains, 0 once cooled down.
const velocityX = new Float32Array(CELL_COUNT); // Cells per step.
const velocityY = new Float32Array(CELL_COUNT);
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

const GRAVITY = 0.15 * UNIT; // Speed gained per step.
const MAX_SPEED = 5.5 * UNIT; // Cells per step.
const SINK_SPEED = 2.4 * UNIT; // Top speed inside a liquid.
const RESTING_SPEED = UNIT; // Anything falling slower still supports what is above it.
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
    if (liquidCells === SINK_CELLS) break; // Liquid slows particles down.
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
      addRipple(x, 0.04 / UNIT_AREA);
      if (material.glow) addLight(lightPulses, x, y, colorIndex[y * WIDTH + x] * 3, 0.2 / UNIT_AREA);
    }
    vx *= 0.85;
    vy = Math.min(vy, SINK_SPEED);
  }
  if (trip.blocked) {
    if (vy > 0 && !canEnter(density, x, y + 1)) {
      const below = (y + 1) * WIDTH + x;
      if (isSupported(density, x, y)) {
        // Landed. Hard landings may splash, the rest keep some sideways speed.
        if (material.liquid && vy > SPLASH_SPEED) addRipple(x, 0.012 / UNIT_AREA);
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
  if (side !== 0) wake(x, y);
}

// --- Simulation step -------------------------------------------------------

// True if a resting particle is enclosed: nothing below or beside it can be
// pushed aside, so it cannot move in any direction. This is the case for most
// particles in a pool or a pile and saves running their movement rule.
function isStuck(x, y, index) {
  if (velocityY[index] !== 0 || velocityX[index] !== 0) return false;
  const density = DENSITY[cells[index]];
  if (x > 0 && DENSITY[cells[index - 1]] < density) return false;
  if (x < WIDTH - 1 && DENSITY[cells[index + 1]] < density) return false;
  if (y === HEIGHT - 1) return true;
  const below = index + WIDTH;
  return DENSITY[cells[below]] >= density && velocityY[below] < RESTING_SPEED;
}

function step() {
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
        if (cells[index] === EMPTY || moved[index] !== 0 || isStuck(x, y, index)) continue;
        const material = MATERIALS[cells[index]];
        if (material.update) material.update(x, y, material);
      }
    }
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
    waveSpeed[x] = (waveSpeed[x] + pull) * 0.985;
  }
  for (let x = 0; x < WAVE_COUNT; x++) {
    const height = waveHeight[x] + waveSpeed[x];
    waveHeight[x] = Math.min(Math.max(height, -MAX_WAVE), MAX_WAVE);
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
  let resting = 0;
  for (let index = topRow * WIDTH; index < (topRow + 1) * WIDTH; index++) {
    if (IS_FIXED[cells[index]] === 0 && velocityY[index] < RESTING_SPEED) resting++;
  }
  if (resting < 8 * UNIT) return false;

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
// smoothing, so every grain keeps crisp edges. Empty cells are transparent and
// show the glow behind the grains. The image changes in every frame, which is much
// faster in normal memory ("willReadFrequently") than on the graphics card.
const gridCanvas = document.createElement("canvas");
gridCanvas.width = WIDTH;
gridCanvas.height = HEIGHT;
const gridContext = gridCanvas.getContext("2d", { willReadFrequently: true });
const image = gridContext.createImageData(WIDTH, HEIGHT);
const pixels = new Uint32Array(image.data.buffer); // One number per pixel.

function packColor(red, green, blue, alpha) {
  return ((alpha << 24) | (blue << 16) | (green << 8) | red) >>> 0;
}

// Ready-made pixels for everything that has cooled down or never glows.
const SETTLED_BRIGHTNESS = 0.94;
const TRAIL_ALPHA = 180; // Trails are never more opaque than this.
const LIQUID_ALPHA = 200; // Slightly transparent.
const SURFACE_ALPHA = 240; // The thin line on top of liquids.
const pixelTable = new Uint32Array(colorTable.length / 3);
for (let i = 0; i < pixelTable.length; i++) {
  const id = Math.min((i / COLORS_PER_ROW) | 0, MATERIALS.length);
  const material = MATERIALS[id] || MATERIALS[SAND];
  const brightness = material.glow ? SETTLED_BRIGHTNESS : 1;
  const liquidAlpha = i % COLORS_PER_ROW === 0 ? SURFACE_ALPHA : LIQUID_ALPHA;
  pixelTable[i] = packColor(colorTable[i * 3] * brightness, colorTable[i * 3 + 1] * brightness,
    colorTable[i * 3 + 2] * brightness, material.liquid ? liquidAlpha : 255);
}

// Light is collected in a much smaller image, blurred and drawn behind the
// grains, together with the dark background. It has a margin around the grid, so the glow does not end at the edge
// of the picture.
const LIGHT_SCALE = 8; // Grid cells per light cell, half a chunk.
const LIGHT_MARGIN = 12; // Light cells.
const lightWidth = CHUNKS_X * 2 + LIGHT_MARGIN * 2;
const lightHeight = CHUNKS_Y * 2 + LIGHT_MARGIN * 2;
const lightCanvas = document.createElement("canvas");
lightCanvas.width = lightWidth;
lightCanvas.height = lightHeight;
const lightContext = lightCanvas.getContext("2d", { willReadFrequently: true });
const lightImage = lightContext.createImageData(lightWidth, lightHeight);
lightImage.data.fill(255);

const BACKGROUND_TOP = [13, 14, 24];
const BACKGROUND_BOTTOM = [6, 6, 12];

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
const hasLiquid = new Uint8Array(CHUNKS_X * CHUNKS_Y); // Chunks with liquid in them.
const hasSurface = new Uint8Array(CHUNKS_X * CHUNKS_Y); // Chunks where waves are visible.
const upload = new Uint8Array(CHUNKS_X * CHUNKS_Y); // Chunks with new pixels.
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
  cooling = Math.pow(0.986, simulatedSteps);
  heating = 1 - Math.pow(0.85, simulatedSteps);
  redrawMovingSurfaces();
  updateTwinkles(simulatedSteps);

  for (let chunkY = 0; chunkY < CHUNKS_Y; chunkY++) {
    for (let chunkX = 0; chunkX < CHUNKS_X; chunkX++) {
      const chunk = chunkY * CHUNKS_X + chunkX;
      if (redraw[chunk] === 0 && awakeNext[chunk] === 0) continue;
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
    gridContext.putImageData(image, 0, 0, first * CHUNK_SIZE, chunkY * CHUNK_SIZE,
      (last - first + 1) * CHUNK_SIZE, CHUNK_SIZE);
  }
  upload.fill(0);
  updateLight(steps);
}

function drawChunk(chunkX, chunkY, chunk) {
  const left = chunkX * CHUNK_SIZE;
  const top = chunkY * CHUNK_SIZE;
  const right = Math.min(left + CHUNK_SIZE, WIDTH);
  const bottom = Math.min(top + CHUNK_SIZE, HEIGHT);
  const lightCell = getLightCell(left, top);
  lightSource.fill(0, lightCell, lightCell + 6);
  lightSource.fill(0, lightCell + lightWidth * 3, lightCell + lightWidth * 3 + 6);
  let liquids = 0;
  let empties = 0;
  let isChanging = false; // True if it has to be drawn again in the next frame.

  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const index = y * WIDTH + x;
      const id = cells[index];
      if (IS_GLOWING[id] !== 0) {
        if (heat[index] === 0 && velocityY[index] <= FALLING_SPEED) {
          pixels[index] = pixelTable[colorIndex[index]]; // Most grains are settled.
        } else {
          drawHotGrain(x, y, index);
          isChanging = true;
        }
      } else if (id === EMPTY) {
        empties++;
        const pixel = pixels[index];
        if (pixel === 0) continue;
        // Fade out what was here before. Liquids keep a sharp edge instead.
        const alpha = pixel >>> 24;
        const wasLiquid = alpha > TRAIL_ALPHA && alpha < 255;
        const faded = Math.min(alpha, TRAIL_ALPHA) * trailLeft;
        if (wasLiquid || faded < 8) {
          pixels[index] = 0;
        } else {
          pixels[index] = (pixel & 0xffffff) | (faded << 24);
          isChanging = true;
        }
      } else if (IS_LIQUID[id] !== 0) {
        liquids++;
      } else {
        pixels[index] = pixelTable[colorIndex[index]];
      }
    }
  }

  for (let y = top; y < bottom; y += LIGHT_SCALE) {
    for (let x = left; x < right; x += LIGHT_SCALE) addRestingLight(x, y);
  }

  hasLiquid[chunk] = liquids > 0 ? 1 : 0;
  hasSurface[chunk] = liquids > 0 && (empties > 0 || isBelowAir(left, right, top)) ? 1 : 0;
  if (liquids > 0 && hasSurface[chunk] === 0) drawLiquidBody(left, top, right, bottom);
  else if (isNearLiquid(chunkX, chunkY)) drawLiquidSurface(left, top, right, bottom);
  if (isChanging) redraw[chunk] = 1;
}

// Settled grains give off a permanent light. It depends on their average color
// and only a little on their number, so a thin layer glows too and a big pile
// does not get brighter and brighter. Looking at every other grain, like the
// black squares of a chessboard, is exact enough and saves time.
function addRestingLight(left, top) {
  const right = Math.min(left + LIGHT_SCALE, WIDTH);
  const bottom = Math.min(top + LIGHT_SCALE, HEIGHT);
  let red = 0;
  let green = 0;
  let blue = 0;
  let count = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = left + ((y - top) & 1); x < right; x += 2) {
      const index = y * WIDTH + x;
      if (IS_GLOWING[cells[index]] === 0 || velocityY[index] > FALLING_SPEED) continue;
      const color = colorIndex[index] * 3;
      red += colorTable[color];
      green += colorTable[color + 1];
      blue += colorTable[color + 2];
      count++;
    }
  }
  if (count === 0) return;
  hasGrains = true;
  const coverage = Math.sqrt(count * 2) / LIGHT_SCALE; // 1 for a full light cell.
  const amount = (coverage * RESTING_GLOW) / count;
  const target = getLightCell(left, top);
  lightSource[target] += red * amount;
  lightSource[target + 1] += green * amount;
  lightSource[target + 2] += blue * amount;
}

// Draws a grain that is falling or cooling down. It is brighter than a settled
// one, but keeps its color.
const FALLING_SPEED = 1.5 * UNIT;

function drawHotGrain(x, y, index) {
  // Liquid cools grains down, even while they are still sinking.
  const isFalling = velocityY[index] > FALLING_SPEED &&
    (y === 0 || IS_LIQUID[cells[index - WIDTH]] === 0);
  let warmth = heat[index];
  if (isFalling) warmth += (1 - warmth) * heating;
  else warmth = warmth < 0.004 ? 0 : warmth * cooling;
  heat[index] = warmth;

  const color = colorIndex[index] * 3;
  const brightness = mix(SETTLED_BRIGHTNESS, 1.12, warmth);
  const pixel = packColor(
    Math.min(colorTable[color] * brightness, 255),
    Math.min(colorTable[color + 1] * brightness, 255),
    Math.min(colorTable[color + 2] * brightness, 255), 255);
  pixels[index] = pixel;
  addLight(lightSource, x, y, color, ((isFalling ? 0.6 : 0.05) / UNIT_AREA) * warmth * warmth);
  if (isFalling) drawTrail(x, y, index, pixel & 0xffffff, false);
}

// Fills the gap to the previous position of a falling particle. The trail of a
// grain is a line of light that fades out. The trail of a drop is solid, so
// falling drops join into one stream.
function drawTrail(x, y, index, color, isSolid) {
  const speed = velocityY[index];
  const length = Math.min(Math.ceil(speed), y);
  const slope = velocityX[index] / speed;
  for (let i = 1; i <= length; i++) {
    const trailX = x - Math.round(slope * i);
    if (trailX < 0 || trailX >= WIDTH) return;
    const trailIndex = (y - i) * WIDTH + trailX;
    if (cells[trailIndex] !== EMPTY) return;
    const alpha = isSolid ? LIQUID_ALPHA : (TRAIL_ALPHA * (1 - i / (length + 1))) | 0;
    if (alpha <= pixels[trailIndex] >>> 24) continue;
    pixels[trailIndex] = color | (alpha << 24);
    // The trail may reach into a chunk where nothing else happens.
    const chunk = ((y - i) >> CHUNK_SHIFT) * CHUNKS_X + (trailX >> CHUNK_SHIFT);
    redraw[chunk] = 1;
    upload[chunk] = 1;
  }
}

// --- Rendering: liquids ----------------------------------------------------

// Position of the body color for each row: lighter at the top of the screen and
// deeper at the bottom. It does not depend on the surface, so nothing below a
// moving surface has to be drawn again.
const bodyColor = Uint8Array.from({ length: HEIGHT }, (_, y) => 1 + (y / HEIGHT) * 254);

function drawLiquidBody(left, top, right, bottom) {
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const id = cells[y * WIDTH + x];
      if (IS_LIQUID[id] === 0) continue;
      pixels[y * WIDTH + x] = pixelTable[id * COLORS_PER_ROW + bodyColor[y]];
    }
  }
}

// True if there is an empty cell within reach of a wave above a chunk.
const WAVE_REACH = Math.ceil(MAX_WAVE * UNIT);

function isBelowAir(left, right, top) {
  for (let y = Math.max(top - WAVE_REACH, 0); y < top; y++) {
    if (cells.subarray(y * WIDTH + left, y * WIDTH + right).includes(EMPTY)) return true;
  }
  return false;
}

// Waves reach into the chunk above and below, single drops only to the next one.
function isNearLiquid(chunkX, chunkY) {
  for (let y = Math.max(chunkY - 1, 0); y <= Math.min(chunkY + 1, CHUNKS_Y - 1); y++) {
    for (let x = Math.max(chunkX - 1, 0); x <= Math.min(chunkX + 1, CHUNKS_X - 1); x++) {
      if (hasLiquid[y * CHUNKS_X + x] !== 0) return true;
    }
  }
  return false;
}

// Height of the waves in whole cells for each column, as drawn.
const waveShift = new Int8Array(WIDTH);

// Draws the chunks at the surface again where a wave has moved it.
function redrawMovingSurfaces() {
  for (let chunkX = 0; chunkX < CHUNKS_X; chunkX++) {
    let hasMoved = false;
    for (let x = chunkX * CHUNK_SIZE; x < Math.min((chunkX + 1) * CHUNK_SIZE, WIDTH); x++) {
      const position = x / UNIT;
      const wave = position | 0;
      const next = Math.min(wave + 1, WAVE_COUNT - 1);
      const height = mix(waveHeight[wave], waveHeight[next], position - wave) * UNIT;
      const shift = Math.round(height);
      // Wait for a clear change, so a surface between two cells does not flicker.
      if (shift === waveShift[x] || Math.abs(height - waveShift[x]) < 0.7) continue;
      waveShift[x] = shift;
      hasMoved = true;
    }
    if (!hasMoved) continue;
    for (let chunk = chunkX; chunk < hasLiquid.length; chunk += CHUNKS_X) {
      if (hasSurface[chunk] === 0) continue;
      const above = chunk - CHUNKS_X;
      redraw[chunk] = 1;
      if (above >= 0) redraw[above] = 1;
    }
  }
}

// Returns the liquid to show at a cell, or EMPTY. Cells hold separate particles.
// This closes small gaps between them and moves the surface with the waves, so
// they look like one body with a clean edge.
function getVisibleLiquid(x, y) {
  const index = y * WIDTH + x;
  const id = cells[index];
  const shift = waveShift[x];
  if (id !== EMPTY) {
    if (IS_LIQUID[id] === 0) return EMPTY;
    // Lowered surface: hide what is less than one wave below the air.
    const aboveY = y + shift;
    const isHidden = shift < 0 && aboveY >= 0 && velocityY[index] < RESTING_SPEED &&
      cells[aboveY * WIDTH + x] === EMPTY;
    return isHidden ? EMPTY : id;
  }

  if (shift > 0 && y + shift < HEIGHT) {
    // Raised surface: show the liquid from below.
    const below = index + shift * WIDTH;
    if (IS_LIQUID[cells[below]] !== 0 && velocityY[below] < RESTING_SPEED) return cells[below];
  }
  if (x === 0 || x === WIDTH - 1 || y === 0 || y === HEIGHT - 1) return EMPTY;
  const above = index - WIDTH;
  const below = index + WIDTH;
  const neighbors =
    IS_LIQUID[cells[above - 1]] + IS_LIQUID[cells[above]] + IS_LIQUID[cells[above + 1]] +
    IS_LIQUID[cells[index - 1]] + IS_LIQUID[cells[index + 1]] +
    IS_LIQUID[cells[below - 1]] + IS_LIQUID[cells[below]] + IS_LIQUID[cells[below + 1]];
  if (neighbors < 5) return EMPTY;
  for (const neighbor of [above, below, index - 1, index + 1]) {
    if (IS_LIQUID[cells[neighbor]] !== 0) return cells[neighbor];
  }
  return EMPTY;
}

// True if the liquid shown at a cell rests on something. Only calm liquid gets a
// surface line, drops and streams do not.
function isCalm(x, y) {
  let index = y * WIDTH + x;
  if (cells[index] === EMPTY) index += Math.max(waveShift[x], 1) * WIDTH;
  if (index >= CELL_COUNT || velocityY[index] >= RESTING_SPEED || velocityY[index] < 0) return false;
  return index + WIDTH >= CELL_COUNT || cells[index + WIDTH] !== EMPTY;
}

const visibleAbove = new Uint8Array(CHUNK_SIZE);

function drawLiquidSurface(left, top, right, bottom) {
  for (let x = left; x < right; x++) {
    visibleAbove[x - left] = top > 0 ? getVisibleLiquid(x, top - 1) : 1;
  }
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const index = y * WIDTH + x;
      const id = getVisibleLiquid(x, y);
      const hasLiquidAbove = visibleAbove[x - left] !== EMPTY;
      visibleAbove[x - left] = id;
      if (id === EMPTY) {
        if (IS_LIQUID[cells[index]] !== 0) pixels[index] = 0; // Hidden by a wave.
        continue;
      }
      const isSurface = !hasLiquidAbove && isCalm(x, y) &&
        (y === 0 || cells[index - WIDTH] === EMPTY || IS_LIQUID[cells[index - WIDTH]] !== 0);
      const pixel = pixelTable[id * COLORS_PER_ROW + (isSurface ? 0 : bodyColor[y])];
      pixels[index] = pixel;
      if (cells[index] !== EMPTY && velocityY[index] > FALLING_SPEED) {
        drawTrail(x, y, index, pixel & 0xffffff, true);
      }
    }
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
function blurLight(source, target, stride, alongRows) {
  const offset = (alongRows ? stride : stride * lightWidth) * 3;
  target.fill(0);
  for (let i = offset; i < lightSize - offset; i++) {
    target[i] = source[i] * 0.5 + (source[i - offset] + source[i + offset]) * 0.25;
  }
}

const RESTING_GLOW = 0.75; // Strength of the light of settled grains.

function updateLight(steps) {
  // Light follows its sources with a delay, so it never flickers.
  const follow = 1 - Math.pow(0.84, steps);
  const fade = Math.pow(0.95, steps);
  for (let i = 0; i < lightSize; i++) {
    light[i] += (lightSource[i] + lightPulses[i] - light[i]) * follow;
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
  for (let y = 0; y < lightHeight; y++) {
    const position = ((y - LIGHT_MARGIN + 0.5) * LIGHT_SCALE) / HEIGHT;
    const down = Math.min(Math.max(position, 0), 1);
    const backgroundRed = mix(BACKGROUND_TOP[0], BACKGROUND_BOTTOM[0], down);
    const backgroundGreen = mix(BACKGROUND_TOP[1], BACKGROUND_BOTTOM[1], down);
    const backgroundBlue = mix(BACKGROUND_TOP[2], BACKGROUND_BOTTOM[2], down);
    for (let x = 0; x < lightWidth; x++) {
      const pixel = (y * lightWidth + x) * 4;
      const i = (y * lightWidth + x) * 3;
      const red = lightCore[i] * 0.7 + lightHalo[i] * 1.3;
      const green = lightCore[i + 1] * 0.7 + lightHalo[i + 1] * 1.3;
      const blue = lightCore[i + 2] * 0.7 + lightHalo[i + 2] * 1.3;
      // Compresses strong light by its brightest channel, which keeps its color.
      const strength = 190 / (Math.max(red, green, blue) + 120);
      data[pixel] = backgroundRed + red * strength;
      data[pixel + 1] = backgroundGreen + green * strength;
      data[pixel + 2] = backgroundBlue + blue * strength;
    }
  }
  lightContext.putImageData(lightImage, 0, 0);
}

// --- Rendering: layers to screen -------------------------------------------

const canvas = document.getElementById("canvas");
const context = canvas.getContext("2d", { alpha: false });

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

// Two layers: the glow with the background, and the crisp grid on top.
function drawScreen() {
  updateView();
  if (view.x >= 1 || view.y >= 1) drawSurroundings();

  const lightCell = LIGHT_SCALE * view.scale;
  context.imageSmoothingEnabled = true;
  context.drawImage(lightCanvas,
    view.x - LIGHT_MARGIN * lightCell, view.y - LIGHT_MARGIN * lightCell,
    lightWidth * lightCell, lightHeight * lightCell);
  // In very small windows a cell is smaller than a pixel. Averaging the cells then
  // keeps thin lines visible.
  context.imageSmoothingEnabled = view.scale < 1;
  context.drawImage(gridCanvas, view.x, view.y, view.width, view.height);

  if (cursor && isInside(Math.floor(cursor.x), Math.floor(cursor.y)) &&
    (!isIdle || drawingPointer !== null)) drawBrushOutline();
}

// Fills the space around the picture with the same background. The glow reaches a
// little into it.
function drawSurroundings() {
  const gradient = context.createLinearGradient(0, view.y, 0, view.y + view.height);
  gradient.addColorStop(0, `rgb(${BACKGROUND_TOP.join(", ")})`);
  gradient.addColorStop(1, `rgb(${BACKGROUND_BOTTOM.join(", ")})`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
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
let brushSize = 0; // Diameter in cells, set by the slider.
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
    velocityX[y * WIDTH + x] = randomSpread() * 0.15 * UNIT;
    velocityY[y * WIDTH + x] = (1.6 + Math.random() * 0.6) * UNIT;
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
  if (spray) sprayLine(selectedMaterial, brushSize, x, y, x, y, brushSize * UNIT * spray, pourPhase);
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
    if (drawingPointer !== null) pour();
    if (paused) continue;
    if (autoMode) updateAuto();
    step();
    updateWaves();
    // Overloaded: run in slow motion instead of dropping more and more frames.
    if (performance.now() - start > STEP_BUDGET) unsimulatedTime = 0;
  }

  // Keep the last image while nothing changes. Settled grains still twinkle.
  const isActive = awakeNext.includes(1) || (hasGrains && !paused);
  quietFrames = isActive || drawingPointer !== null ? 0 : quietFrames + 1;
  if (quietFrames < 180) renderGrid(elapsed / STEP_TIME);
  drawScreen();
}

requestAnimationFrame(frame);
