"use strict";

// --- Materials -------------------------------------------------------------

// A cell stores the index of its material in this list. To add a material,
// add an entry at the end; its button is created automatically.
//
//   name     Button label.
//   colors   Two colors to blend between, as [red, green, blue].
//            Grains and solids: each particle gets its own random blend.
//            Liquids: the first is the surface, the second is deep down.
//   density  Particles push aside anything less dense than themselves.
//   liquid   true draws the material as one soft, continuous body.
//   spray    Brush output. Leave out to draw a solid shape instead.
//   splash   Chance (0 to 1) that a particle bounces after a hard landing.
//   spread   Liquids only: how many cells they can flow sideways per step.
//   update   Movement rule, called once per step. Leave out if it never moves.
const MATERIALS = [
  // Empty space must stay first: a cell value of 0 means "empty".
  { name: "Eraser", colors: [[12, 14, 22], [12, 14, 22]], density: 0 },
  {
    name: "Sand",
    colors: [[190, 134, 78], [250, 218, 156]],
    density: 2,
    spray: 1,
    splash: 0.3,
    update: updatePowder,
  },
  {
    name: "Water",
    colors: [[142, 216, 250], [24, 74, 156]],
    density: 1,
    liquid: true,
    spray: 2,
    splash: 0.12,
    spread: 12,
    update: updateLiquid,
  },
  { name: "Wall", colors: [[80, 87, 108], [92, 100, 122]], density: Infinity },
];

const EMPTY = 0;

// Typed copies of the properties that are read for every cell.
const DENSITY = Float32Array.from(MATERIALS, (material) => material.density);
const IS_FIXED = Uint8Array.from(MATERIALS, (material) => (material.update ? 0 : 1));
const IS_LIQUID = Uint8Array.from(MATERIALS, (material) => (material.liquid ? 1 : 0));

// --- Grid ------------------------------------------------------------------

// The long side follows the window, so phones held upright get a tall grid.
const isPortrait = window.innerHeight > window.innerWidth;
const WIDTH = isPortrait ? 270 : 480;
const HEIGHT = isPortrait ? 480 : 270;
const CELL_COUNT = WIDTH * HEIGHT;

// One entry per cell, stored row by row: index = y * WIDTH + x.
const cells = new Uint8Array(CELL_COUNT); // Material index.
const shades = new Uint8Array(CELL_COUNT); // Position between the two colors.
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

function setCell(x, y, id) {
  const index = y * WIDTH + x;
  // The average shade drifts slowly, so poured sand forms faint layers.
  const drift = Math.sin(performance.now() / 1500) * 0.12;
  const blend = 0.5 + drift + (Math.random() + Math.random() - 1) * 0.38;
  cells[index] = id;
  shades[index] = blend * 255;
  velocityX[index] = 0;
  velocityY[index] = 0;
  wake(x, y);
}

function clearGrid() {
  cells.fill(EMPTY);
  velocityX.fill(0);
  velocityY.fill(0);
  awakeNext.fill(1);
}

// --- Movement helpers ------------------------------------------------------

const GRAVITY = 0.22; // Speed gained per step.
const MAX_SPEED = 8; // Cells per step.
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
  const shade = shades[from];
  const vx = velocityX[from];
  const vy = velocityY[from];
  cells[from] = cells[to];
  shades[from] = shades[to];
  velocityX[from] = velocityX[to];
  velocityY[from] = velocityY[to];
  cells[to] = id;
  shades[to] = shade;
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
    vx *= 0.85;
    vy = Math.min(vy, SINK_SPEED);
  }
  if (trip.blocked) {
    if (vy > 0 && !canEnter(density, x, y + 1)) {
      const below = (y + 1) * WIDTH + x;
      if (isSupported(density, x, y)) {
        // Landed. Hard landings may splash, the rest keep some sideways speed.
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
  const isSmooth = shades[y * WIDTH + x] % 3 !== 0;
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

// --- Rendering: grid to image ----------------------------------------------

function createCanvas(width, height) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  return element;
}

// The grid is drawn into this small image, which is then scaled up smoothly.
const gridCanvas = createCanvas(WIDTH, HEIGHT);
const gridContext = gridCanvas.getContext("2d");
const image = gridContext.createImageData(WIDTH, HEIGHT);
const pixels = image.data.fill(255);

function mix(from, to, amount) {
  return from + (to - from) * amount;
}

// A vertical gradient. A little noise hides the steps between dark colors.
const BACKGROUND_TOP = [17, 20, 32];
const BACKGROUND_BOTTOM = [9, 11, 18];
const background = new Uint8Array(CELL_COUNT * 3);
for (let i = 0; i < background.length; i++) {
  const channel = i % 3;
  const blend = i / background.length;
  background[i] = mix(BACKGROUND_TOP[channel], BACKGROUND_BOTTOM[channel], blend) + Math.random();
}

// All colors are calculated once: 256 blends for each material.
const palette = new Uint8Array(MATERIALS.length * 256 * 3);
MATERIALS.forEach(({ colors, liquid }, id) => {
  for (let i = 0; i < 256; i++) {
    // Liquids change color quickly near the surface, then slowly.
    const blend = liquid ? Math.sqrt(i / 255) : i / 255;
    for (let channel = 0; channel < 3; channel++) {
      palette[(id * 256 + i) * 3 + channel] = mix(colors[0][channel], colors[1][channel], blend);
    }
  }
});

const blurredRows = new Float32Array(CELL_COUNT);
const liquidAmount = new Float32Array(CELL_COUNT); // Blurred, 0 to 1.
let depthAbove = new Float32Array(WIDTH);
let depthHere = new Float32Array(WIDTH);

// Blurs the liquid cells, which turns separate particles into one soft shape.
// Weights are 1-4-6-4-1, first along rows and then along columns.
function blurLiquid() {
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

// Colors every cell. "trail" (0 to 1) is how much of the previous frame stays
// visible in empty and liquid cells, which gives moving particles a soft tail.
function renderGrid(trail) {
  blurLiquid();
  depthAbove.fill(0);

  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const index = y * WIDTH + x;
      const pixel = index * 4;
      let id = cells[index];

      // Grains and solids are drawn as they are.
      if (id !== EMPTY && IS_LIQUID[id] === 0) {
        const color = (id * 256 + shades[index]) * 3;
        pixels[pixel] = palette[color];
        pixels[pixel + 1] = palette[color + 1];
        pixels[pixel + 2] = palette[color + 2];
        depthHere[x] = depthAbove[x];
        continue;
      }

      // Most cells are empty: show the background and fade out old trails.
      if (id === EMPTY && liquidAmount[index] <= 0.08) {
        const red = background[index * 3];
        const green = background[index * 3 + 1];
        const blue = background[index * 3 + 2];
        pixels[pixel] = red + ((pixels[pixel] - red) * trail | 0);
        pixels[pixel + 1] = green + ((pixels[pixel + 1] - green) * trail | 0);
        pixels[pixel + 2] = blue + ((pixels[pixel + 2] - blue) * trail | 0);
        depthHere[x] = 0;
        continue;
      }

      // Depth below the surface, averaged with the neighbors above.
      let depth = 0;
      let opacity = Math.min(Math.max((liquidAmount[index] - 0.08) / 0.42, 0), 1);
      opacity = opacity * opacity * (3 - 2 * opacity);
      if (id !== EMPTY) {
        const above = depthAbove[x];
        const aboveLeft = x > 0 ? depthAbove[x - 1] : above;
        const aboveRight = x < WIDTH - 1 ? depthAbove[x + 1] : above;
        depth = (aboveLeft + 2 * above + aboveRight) / 4 + 1;
        opacity = Math.max(opacity, 0.5); // Keep single drops visible.
      } else if (opacity > 0) {
        id = findLiquidNear(x, y);
        if (id === EMPTY) opacity = 0;
      }
      depthHere[x] = depth;

      const color = (id * 256 + Math.min(depth * 2, 255) | 0) * 3;
      const red = mix(background[index * 3], palette[color], opacity) | 0;
      const green = mix(background[index * 3 + 1], palette[color + 1], opacity) | 0;
      const blue = mix(background[index * 3 + 2], palette[color + 2], opacity) | 0;
      // "| 0" rounds toward the new color, so old colors fade out completely.
      pixels[pixel] = red + ((pixels[pixel] - red) * trail | 0);
      pixels[pixel + 1] = green + ((pixels[pixel + 1] - green) * trail | 0);
      pixels[pixel + 2] = blue + ((pixels[pixel + 2] - blue) * trail | 0);
    }
    [depthAbove, depthHere] = [depthHere, depthAbove];
  }
  gridContext.putImageData(image, 0, 0);
}

// --- Rendering: image to screen --------------------------------------------

const canvas = document.getElementById("canvas");
const context = canvas.getContext("2d", { alpha: false });
canvas.style.setProperty("--ratio", WIDTH / HEIGHT);

// Match the canvas to the screen pixels, so scaling and outline stay smooth.
new ResizeObserver(() => {
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  canvas.width = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
  canvas.height = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
}).observe(canvas);

// Shrinking the image in halves and enlarging it again blurs it cheaply.
const glowCanvases = [2, 4, 8, 16].map((divisor) =>
  createCanvas(Math.ceil(WIDTH / divisor), Math.ceil(HEIGHT / divisor)));
const GLOW_STRENGTH = 0.22;

function drawScaled(source, target) {
  const targetContext = target.getContext("2d");
  targetContext.globalCompositeOperation = "copy";
  targetContext.drawImage(source, 0, 0, target.width, target.height);
}

// The glow is added to the small image, so the screen needs only one large draw.
function addGlow() {
  drawScaled(gridCanvas, glowCanvases[0]);
  for (let i = 1; i < glowCanvases.length; i++) drawScaled(glowCanvases[i - 1], glowCanvases[i]);
  for (let i = glowCanvases.length - 1; i > 0; i--) drawScaled(glowCanvases[i], glowCanvases[i - 1]);

  gridContext.globalCompositeOperation = "lighter";
  gridContext.globalAlpha = GLOW_STRENGTH;
  gridContext.drawImage(glowCanvases[0], 0, 0, WIDTH, HEIGHT);
}

function drawScreen() {
  context.drawImage(gridCanvas, 0, 0, canvas.width, canvas.height);
  if (cursor) drawBrushOutline();
}

function drawBrushOutline() {
  const scale = canvas.width / WIDTH;
  const radius = Math.max((brushSize / 2) * scale, 3);
  context.beginPath();
  context.arc(cursor.x * scale, cursor.y * scale, radius, 0, Math.PI * 2);
  // A dark line under a light one is visible on every material.
  context.lineWidth = 3;
  context.strokeStyle = "rgba(0, 0, 0, 0.35)";
  context.stroke();
  context.lineWidth = 1.25;
  context.strokeStyle = "rgba(255, 255, 255, 0.75)";
  context.stroke();
}

// --- Drawing ---------------------------------------------------------------

let selectedMaterial = 1;
let brushSize = 20; // Diameter in cells.
let cursor = null; // { x, y } in cells while the pointer is over the canvas.
let drawingPointer = null; // Id of the pointer that is drawing.

// Scatters particles around random points on a line, denser near its center.
// They never replace anything heavier, so pouring sand cannot destroy a wall.
function sprayLine(x1, y1, x2, y2, count) {
  for (let i = randomRound(count); i > 0; i--) {
    const position = Math.random();
    const angle = Math.random() * Math.PI * 2;
    const distance = (brushSize / 2) * Math.pow(Math.random(), 0.7);
    const x = Math.floor(mix(x1, x2, position) + Math.cos(angle) * distance);
    const y = Math.floor(mix(y1, y2, position) + Math.sin(angle) * distance);
    if (!canEnter(DENSITY[selectedMaterial], x, y)) continue;
    setCell(x, y, selectedMaterial);
    velocityX[y * WIDTH + x] = randomSpread() * 0.3;
    velocityY[y * WIDTH + x] = 1 + Math.random();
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
        setCell(x, y, selectedMaterial);
      }
    }
  }
}

// Draws along a line, so fast mouse moves leave no gaps.
function drawLine(x1, y1, x2, y2) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const { spray } = MATERIALS[selectedMaterial];
  if (spray) {
    sprayLine(x1, y1, x2, y2, length * brushSize * 0.15 * spray);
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
  if (spray) sprayLine(cursor.x, cursor.y, cursor.x, cursor.y, brushSize * spray);
  else fillCircle(cursor.x, cursor.y);
}

function pointerToCell(event) {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - bounds.left) / bounds.width) * WIDTH,
    y: ((event.clientY - bounds.top) / bounds.height) * HEIGHT,
  };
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
  if (event.pointerId === drawingPointer) drawingPointer = null;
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
const fpsCounter = document.getElementById("fps");

let paused = false;

function addMaterialButton(id) {
  const { name, colors } = MATERIALS[id];
  const button = document.createElement("button");
  const swatch = document.createElement("span");
  const swatchColor = colors[0].map((value, channel) => mix(value, colors[1][channel], 0.5));
  button.type = "button";
  swatch.className = "swatch";
  swatch.style.background = `rgb(${swatchColor.join(", ")})`;
  button.append(swatch, name);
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

window.addEventListener("keydown", (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key.toLowerCase() === "f") fpsCounter.hidden = !fpsCounter.hidden;
});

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
    if (!paused) step();
  }

  // Once everything is still and the trails have faded, keep the last image.
  quietFrames = awakeNext.includes(1) || drawingPointer !== null ? 0 : quietFrames + 1;
  if (quietFrames < 60) {
    renderGrid(Math.pow(0.5, elapsed / STEP_TIME));
    addGlow();
  }
  drawScreen();
}

requestAnimationFrame(frame);
