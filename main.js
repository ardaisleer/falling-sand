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
//   drops    Instead of spray, for single things like seeds: how many a click brings. More
//            follow slowly while the button is held.
//   single   Instead of spray, for things like rockets: a click brings exactly one. Dragging brings
//            more, this many units apart.
//   splash   Chance (0 to 1) that a particle bounces after a hard landing.
//   spread   Liquids only: how far they can flow sideways per step.
//   flow     Liquids only: below 1 for thick, slow ones.
//   molten   Liquids only: true draws it glowing, with a dark crust.
//   air      Fire, steam and smoke: soft puffs that float above the grid and never
//            block anything. Speeds are in units per step and sizes in units.
//   lifetime Seconds until it ends, see REACTIONS.
//   hidden   true for materials without a button.
//   update   Movement rule, called once per step. Leave out if it never moves.
//   icon     Shape of its icon, as an SVG path in a square of 24x24. A circle if left out.
//   palette  true if it uses the sand palettes although it has its own colors.
const MATERIALS = [
  // Empty space must stay first: a cell value of 0 means "empty".
  {
    name: "Eraser", colors: [[12, 14, 22], [12, 14, 22]], density: 0,
    icon: "M14.4 3.4l6.2 6.2a1.8 1.8 0 0 1 0 2.5L12.8 20H21v1.8H7.4L3 17.4a1.8 1.8 0 0 1 0-2.5L11.9 3.4a1.8 1.8 0 0 1 2.5 0ZM8.4 10.3l-4 4.9a.6.6 0 0 0 0 .8L8.2 20h2.1l3.8-3.9Z",
  },
  {
    name: "Sand",
    density: 2,
    glow: true,
    spray: 0.7,
    splash: 0.2,
    update: updatePowder,
    icon: "M1 21C6 21 7.6 12.5 12 12.5S18 21 23 21ZM12 2.4a1.7 1.7 0 1 0 .01 0ZM7.6 6.6a1.4 1.4 0 1 0 .01 0ZM16 7.2a1.4 1.4 0 1 0 .01 0Z",
  },
  {
    name: "Water",
    icon: "M12 2C12 2 5 10.4 5 15.1A7 7 0 0 0 19 15.1C19 10.4 12 2 12 2Z",
    colors: [[72, 216, 214], [12, 82, 178]],
    density: 1,
    liquid: true,
    spray: 1.6,
    splash: 0.1,
    spread: 12,
    update: updateLiquid,
  },
  {
    name: "Wall", colors: [[46, 47, 53], [96, 93, 91]], density: Infinity, stone: true,
    icon: "M2 4h9v4.6H2ZM12.4 4H22v4.6H12.4ZM2 10h5v4.6H2ZM8.4 10h8v4.6h-8ZM17.8 10H22v4.6H17.8ZM2 16h9v4.6H2ZM12.4 16H22v4.6H12.4Z",
  },
  {
    name: "Lava",
    icon: "M2 3H22V8.5A2.2 2.2 0 0 1 17.6 8.5 1.6 1.6 0 0 0 14.4 8.5V14.5A2.4 2.4 0 0 1 9.6 14.5V10.5A1.5 1.5 0 0 0 6.6 10.5V11A2.3 2.3 0 0 1 2 11ZM12 18.6a1.7 1.7 0 1 0 .01 0ZM19.8 12.6a1.4 1.4 0 1 0 .01 0Z",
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
  {
    name: "Wood", colors: [[74, 45, 27], [150, 101, 60]], density: Infinity, wood: true,
    icon: "M5.6 6H18.4A3.6 6 0 0 1 18.4 18H5.6A3.6 6 0 0 1 5.6 6ZM5.6 8A2 4 0 1 0 5.7 8ZM5.6 10.6A.8 1.4 0 1 0 5.7 10.6ZM11 9.2h7v1.3h-7ZM13 13h6v1.3h-6Z",
  },
  {
    name: "Fire",
    icon: "M12.6 1.5C13.2 5.5 18.5 7.8 18.5 13.9A6.5 6.5 0 0 1 5.5 13.9C5.5 11 7 9.3 8.2 7.6 8.5 9.2 9.2 10.1 10.2 10.6 10.4 7 10.9 4 12.6 1.5Z",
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
  {
    name: "Seed",
    icon: "M11 22V15.4C6.4 15.2 3.3 12 3 7 7.9 7.1 11 9.8 11.8 12.8 12.5 7.7 15.8 4 21.2 3.6 21.2 9.7 18.2 13.7 13 14.4V22Z",
    colors: [[196, 255, 110], [74, 190, 60]],
    density: 2,
    glow: true,
    drops: 4,
    splash: 0,
    update: updatePowder,
  },
  // These two never fill a cell. See "Vines" below.
  { name: "Vine", colors: [[60, 255, 100], [24, 190, 74]], density: 0, hidden: true },
  { name: "Burning Vine", colors: [[255, 150, 40], [230, 70, 14]], density: 0, lifetime: 2.6, hidden: true },
  // These never fill a cell either. See "Fireworks" below. Their real colors come from the palette.
  {
    name: "Firework", colors: [[255, 82, 160], [118, 92, 255]], density: 0, single: 26,
    palette: true,
    icon: "M12 10a2 2 0 1 0 .01 0ZM12.0 7.8L13.2 3.2L12.0 1.0L10.8 3.2ZM15.0 9.0L18.3 7.4L18.2 5.8L16.6 5.7ZM16.2 12.0L20.8 13.2L23.0 12.0L20.8 10.8ZM15.0 15.0L16.6 18.3L18.2 18.2L18.3 16.6ZM12.0 16.2L10.9 20.8L12.0 23.0L13.2 20.8ZM9.0 15.0L5.7 16.6L5.8 18.2L7.4 18.3ZM7.8 12.0L3.2 10.9L1.0 12.0L3.2 13.2ZM9.0 9.0L7.4 5.7L5.8 5.8L5.7 7.4Z",
  },
  { name: "Lit Firework", colors: [[255, 196, 70], [255, 92, 18]], density: 0, hidden: true },
  { name: "Wet Firework", colors: [[110, 140, 170], [70, 90, 120]], density: 0, lifetime: 2.5, hidden: true },
  { name: "Spark", colors: [[255, 220, 150], [255, 140, 40]], density: 0, hidden: true },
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
//   grows      Instead of a chance: a plant drinks the other material while it can grow. This is
//              how far one square unit of it lasts, in units.
//   spreads    Also runs along the whole plant, in units per second.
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

  // Seeds sprout in water. The vine drinks it and grows.
  { when: "Seed", meets: "Water", chance: 0.03, turnsInto: "Vine", otherInto: NOTHING },
  { when: "Vine", meets: "Water", grows: 3, otherInto: NOTHING },

  // Fire races along a vine and leaves glowing embers.
  { when: "Fire", meets: "Vine", chance: 0.6, reach: 3, otherInto: "Burning Vine" },
  { when: "Embers", meets: "Vine", chance: 0.3, reach: 3, otherInto: "Burning Vine" },
  { when: "Lava", meets: "Vine", chance: 0.3, otherInto: "Burning Vine" },
  { when: "Burning Vine", meets: "Vine", chance: 0.1, reach: 4, spreads: 45, otherInto: "Burning Vine" },
  { when: "Burning Vine", meets: "Wood", chance: 0.03, reach: 3, otherInto: "Embers" },
  { when: "Burning Vine", meets: "Water", chance: 0.1, turnsInto: NOTHING, otherInto: "Steam" },
  { when: "Burning Vine", meets: NOTHING, chance: 0.012, adds: "Fire" },
  { when: "Burning Vine", meets: NOTHING, chance: 0.002, adds: "Smoke" },
  { when: "Fire", meets: "Seed", chance: 0.1, reach: 2, otherInto: "Fire" },
  { when: "Lava", meets: "Seed", chance: 0.1, otherInto: "Fire" },

  // Fire, lava and sparks light the fuse of a firework, and it lights others nearby. Water puts
  // it out until it is dry again. Sparks have no other entries, so wood and vines are safe.
  { when: "Fire", meets: "Firework", chance: 0.5, reach: 3, otherInto: "Lit Firework" },
  { when: "Embers", meets: "Firework", chance: 0.5, reach: 3, otherInto: "Lit Firework" },
  { when: "Burning Vine", meets: "Firework", chance: 0.5, reach: 4, otherInto: "Lit Firework" },
  { when: "Lava", meets: "Firework", chance: 0.2, otherInto: "Lit Firework" },
  { when: "Spark", meets: "Firework", chance: 0.5, reach: 3, otherInto: "Lit Firework" },
  { when: "Lit Firework", meets: "Firework", chance: 0.08, reach: 32, otherInto: "Lit Firework" },
  { when: "Lit Firework", meets: "Water", chance: 0.4, turnsInto: "Wet Firework", adds: "Steam" },
  { when: "Firework", meets: "Water", chance: 0.2, turnsInto: "Wet Firework" },
  { when: "Wet Firework", meets: "Water", chance: 0.2, turnsInto: "Wet Firework" },
  { when: "Wet Firework", chance: 0.1, ends: true, turnsInto: "Firework" },
  // The other sparks of a burst just fade out.
  { when: "Spark", chance: 0.3, ends: true, turnsInto: "Sand" },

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
const SEED = findMaterial("Seed");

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

// --- Backgrounds -----------------------------------------------------------

// The sky behind the simulation. It is only drawn and never changes anything else. To add one, add
// an entry; its preview is created automatically.
//
//   day    How bright it is, from 0 to 1. The brighter, the more fireworks, vines and falling
//          water cover what is behind them. Light alone could not be seen there.
//   veil   How much the glow of sand, fire and lava hides the sky, from 0 to 1. This keeps its
//          color, because on a bright sky it would only add up to white.
//   bloom  Strength of that glow.
//   sky    What the shader does to get the "color" of a point. "p" is its position, from 0 at the
//          top to 1 at the bottom and just as large to the right. "right" is the right edge.
const BACKGROUNDS = [
  {
    name: "Night", day: 0, veil: 0, bloom: 1,
    sky: `
      color = mix(vec3(13.0, 14.0, 24.0), vec3(6.0, 6.0, 12.0), p.y) / 255.0;
      color += getStars(p) * vec3(0.44, 0.48, 0.60) * (1.0 - 0.8 * p.y);
      vec2 moon = p - vec2(right - 0.24, 0.17);
      float distance = length(moon);
      float marks = 0.55 + 0.90 * getNoise(moon * 1.6 + 0.37);
      color = mix(color, vec3(0.47, 0.49, 0.54) * marks, smoothstep(0.056, 0.036, distance));
      color += vec3(0.055, 0.065, 0.10) * exp(-distance / 0.10) + vec3(0.014, 0.016, 0.028) * exp(-distance / 0.35);`,
  },
  {
    name: "Dawn", day: 0.85, veil: 0.9, bloom: 0.7,
    sky: `
      color = getGradient(p.y, vec3(0.35, 0.33, 0.49), vec3(0.51, 0.41, 0.56), vec3(0.66, 0.49, 0.55), vec3(0.62, 0.51, 0.54));
      vec2 sun = (p - vec2(right * 0.32, 0.80)) / vec2(1.5, 0.8);
      color += vec3(0.14, 0.08, 0.03) * exp(-dot(sun, sun) * 5.0);
      // Mist: long, flat bands that drift past each other.
      float near = getNoise(vec2(p.x * 0.16 + time * 0.0016, p.y * 0.75));
      float far = getNoise(vec2(p.x * 0.24 - time * 0.0011, p.y * 1.3 + 0.4));
      float mist = smoothstep(0.42, 0.72, near) * smoothstep(0.25, 0.85, p.y) + 0.6 * smoothstep(0.45, 0.75, far) * smoothstep(0.1, 0.6, p.y);
      color = mix(color, vec3(0.70, 0.61, 0.67), 0.42 * min(mist, 1.0));`,
  },
  {
    name: "Sunny", day: 1, veil: 0.95, bloom: 0.7,
    sky: `
      color = getGradient(p.y, vec3(0.20, 0.38, 0.62), vec3(0.29, 0.48, 0.69), vec3(0.40, 0.57, 0.72), vec3(0.50, 0.62, 0.71));
      float distance = length(p - vec2(right - 0.30, 0.19));
      color += vec3(0.24, 0.19, 0.07) * exp(-distance / 0.16) + vec3(0.10, 0.08, 0.03) * exp(-distance / 0.50);
      color = mix(color, vec3(0.99, 0.90, 0.66), smoothstep(0.066, 0.044, distance));
      for (int i = 0; i < 5; i++) {
        float n = float(i);
        float width = 0.17 + 0.05 * sin(n * 2.4);
        vec2 middle = vec2(mod(n * 0.53 + 0.12 + time * (0.0022 + 0.0005 * n), right + 0.8) - 0.4, 0.14 + 0.085 * mod(n * 2.0, 5.0));
        vec2 q = (p - middle) / vec2(width, width * 0.30);
        q.y *= q.y > 0.0 ? 1.7 : 1.0; // Flat below.
        float amount = 1.0 - length(q) + 1.9 * (getNoise(p * 0.8 + vec2(n * 0.31 - time * 0.001, n * 0.17)) - 0.5);
        float light = clamp(0.62 - 0.40 * q.y + 0.25 * amount, 0.0, 1.0);
        color = mix(color, mix(vec3(0.58, 0.65, 0.74), vec3(0.86, 0.87, 0.88), light), 0.85 * smoothstep(0.10, 0.75, amount));
      }`,
  },
  {
    name: "Cloudy", day: 0.95, veil: 0.95, bloom: 0.7,
    sky: `
      color = getGradient(p.y, vec3(0.31, 0.34, 0.39), vec3(0.37, 0.40, 0.45), vec3(0.43, 0.46, 0.50), vec3(0.45, 0.47, 0.50));
      for (int i = 0; i < 4; i++) {
        float n = float(i);
        vec2 q = vec2(p.x * (0.40 - 0.05 * n) + time * (0.0011 + 0.0007 * n) + n * 0.37, p.y * (0.62 - 0.05 * n) + n * 0.23);
        float amount = getNoise(q);
        // Brighter where it gets thinner toward the light above.
        float light = clamp(0.5 + 3.2 * (amount - getNoise(q - vec2(0.010, 0.035))), 0.0, 1.0);
        vec3 cloud = mix(vec3(0.27, 0.30, 0.35), vec3(0.54, 0.56, 0.59), light) + 0.03 * n;
        color = mix(color, cloud, 0.62 * smoothstep(0.44, 0.68, amount) * (1.0 - 0.35 * p.y));
      }`,
  },
  {
    name: "Sunset", day: 0.7, veil: 0.9, bloom: 0.75,
    sky: `
      color = getGradient(p.y, vec3(0.17, 0.12, 0.30), vec3(0.39, 0.19, 0.38), vec3(0.63, 0.29, 0.34), vec3(0.62, 0.37, 0.28));
      vec2 way = p - vec2(right * 0.66, 0.70);
      float distance = length(way);
      color += vec3(0.26, 0.13, 0.02) * exp(-distance / 0.20) + vec3(0.10, 0.03, 0.0) * exp(-length(way * vec2(0.35, 1.0)) / 0.22);
      color = mix(color, vec3(1.0, 0.76, 0.42), 0.92 * smoothstep(0.092, 0.066, distance));
      // Thin streaks of cloud, lit from below.
      float streaks = getNoise(vec2(p.x * 0.14 + time * 0.0012, p.y * 1.5));
      float amount = smoothstep(0.47, 0.72, streaks) * smoothstep(0.05, 0.35, p.y) * smoothstep(0.98, 0.70, p.y);
      color = mix(color, mix(vec3(0.36, 0.17, 0.38), vec3(0.86, 0.42, 0.38), smoothstep(0.25, 0.75, p.y)), 0.55 * amount);`,
  },
  {
    name: "Aurora", day: 0.12, veil: 0.35, bloom: 1,
    sky: `
      color = getGradient(p.y, vec3(0.030, 0.034, 0.075), vec3(0.028, 0.042, 0.080), vec3(0.022, 0.040, 0.062), vec3(0.016, 0.024, 0.040));
      color += getStars(p) * vec3(0.36, 0.40, 0.50) * (1.0 - 0.8 * p.y);
      // Curtains with a soft lower edge that fade out upward.
      for (int i = 0; i < 3; i++) {
        float n = float(i);
        float edge = 0.34 + 0.13 * n + 0.10 * sin(p.x * (1.9 - 0.3 * n) + time * (0.050 + 0.012 * n) + n * 2.1) +
          0.22 * (getNoise(vec2(p.x * 0.20 + time * 0.0022 + n * 0.3, time * 0.0010 + n * 0.41)) - 0.5);
        float up = edge - p.y;
        float height = 0.20 + 0.10 * sin(p.x * 1.3 + n * 1.7 + time * 0.03);
        float curtain = smoothstep(-0.055, 0.03, up) * exp(-max(up, 0.0) / height);
        float rays = 0.45 + 1.1 * texture(noise, vec2(p.x * 0.55 + up * 0.06 + n * 0.2 - time * 0.0016, 0.3 + time * 0.0012 + n * 0.13)).r;
        float visible = 0.35 + 0.65 * smoothstep(0.35, 0.65, getNoise(vec2(p.x * 0.15 - time * 0.0025, n * 0.3 + 0.1)));
        vec3 tint = mix(vec3(0.05, 0.42, 0.25), vec3(0.33, 0.13, 0.46), smoothstep(0.02, 0.30, up + 0.05 * n));
        color += tint * curtain * rays * visible * (0.80 - 0.17 * n);
      }`,
  },
];

const FADE_TIME = 1; // Seconds from one background to the next.
const BACKGROUND_KEY = "falling-sand-background";
const findBackground = (wanted) => BACKGROUNDS.findIndex(({ name }) => name === wanted);
let selectedBackground = findBackground("Aurora");
try {
  const remembered = findBackground(localStorage.getItem(BACKGROUND_KEY));
  if (remembered >= 0) selectedBackground = remembered;
} catch {} // Not allowed in some private windows.
// How much of each background can be seen. Together always 1.
const skyShares = Float32Array.from(BACKGROUNDS, (_, i) => (i === selectedBackground ? 1 : 0));
const sharesBefore = skyShares.slice(); // At the start of the last change.
let fadeProgress = 1;
let isSkyOutdated = true; // Its picture has to be drawn again as a whole, see drawSky().

function selectBackground(index) {
  selectedBackground = index;
  // It starts with what can be seen right now, also if the last change is not over yet.
  sharesBefore.set(skyShares);
  fadeProgress = 0;
  try {
    localStorage.setItem(BACKGROUND_KEY, BACKGROUNDS[index].name);
  } catch {}
}

function fadeBackgrounds(seconds) {
  if (fadeProgress === 1) return;
  fadeProgress = Math.min(fadeProgress + seconds / FADE_TIME, 1);
  const soft = fadeProgress * fadeProgress * (3 - 2 * fadeProgress); // Starts and ends softly.
  for (let i = 0; i < skyShares.length; i++) {
    skyShares[i] = sharesBefore[i] * (1 - soft) + (i === selectedBackground ? soft : 0);
  }
  isSkyOutdated = true;
}

// A value of the current background, or in between while they change.
function getSkyValue(name) {
  return BACKGROUNDS.reduce((sum, background, i) => sum + background[name] * skyShares[i], 0);
}
// --- Grid ------------------------------------------------------------------

// The number of columns is chosen once and fits a maximized window, no matter how large the
// window is when the page is opened. The picture always reaches from the panel to the right edge,
// so a smaller window only shows smaller cells. The last row, the floor, is always at the bottom.
//
// The grid has room for many rows at the top. "topRow" is the first one that is in use, usually
// the first one that can be seen. So a taller window gets new, empty rows at the top, and nothing
// ever has to move, see updateRows().
//
// A cell has 2x2 pixels in a maximized window. Large screens use a bigger whole number, because
// the simulation cannot keep up with more cells than this.
const MIN_CELL_PIXELS = 2;
const MAX_SCREEN_CELLS = 960 * 540;
const SMALLEST_WINDOW = 500; // Browsers do not make it narrower than this, except on phones.
const MAX_ROWS = 4096;

const canvas = document.getElementById("canvas");

// One canvas pixel for each screen pixel, so the browser never rescales it.
function getCanvasPixels() {
  return [canvas.clientWidth, canvas.clientHeight].map((size) => Math.max(Math.round(size * window.devicePixelRatio), 1));
}

// Next to the simulation when the window is maximized, see style.css. Upright phones have the
// panel below it instead.
function getPanelWidth() {
  if (screen.width <= 600 && screen.height >= screen.width) return 0;
  return screen.height <= 480 ? 70 : 84;
}

const screenWidth = Math.max(screen.width - getPanelWidth(), 200) * window.devicePixelRatio;
const screenHeight = Math.max(screen.height, 200) * window.devicePixelRatio;
const cellPixels = Math.max(Math.ceil(Math.sqrt((screenWidth * screenHeight) / MAX_SCREEN_CELLS) - 0.01), MIN_CELL_PIXELS);
const WIDTH = Math.floor(screenWidth / cellPixels);
const SCREEN_ROWS = Math.floor(screenHeight / cellPixels); // Of a window as large as the screen.
// Enough rows for the narrowest window that is as high as the screen, and for a phone that is turned.
const tallestShape = Math.max(screen.height / Math.min(screen.width, SMALLEST_WINDOW), screen.width / screen.height);
const HEIGHT = Math.min(Math.ceil(WIDTH * tallestShape), MAX_ROWS);
const CELL_COUNT = WIDTH * HEIGHT;
let topRow = 0;
let firstVisibleRow = 0; // Above it are only rows that were visible before and are not empty.

// Speeds, distances and the brush size are given in units, not in cells, so
// everything looks equally fast and big on every grid. A maximized window always holds
// 480x270 units, or the same area in another shape.
const UNIT = Math.sqrt((WIDTH * SCREEN_ROWS) / (480 * 270)); // Cells per unit.
const UNIT_AREA = UNIT * UNIT; // Particles needed to fill one square unit.

// One entry per cell, stored row by row: index = y * WIDTH + x.
const cells = new Uint8Array(CELL_COUNT); // Material index.
const colorIndex = new Uint16Array(CELL_COUNT); // Position in colorTable.
// 1 for falling grains, hot lava and new stone, 0 once cooled down. The age of embers.
const heat = new Float32Array(CELL_COUNT);
const velocityX = new Float32Array(CELL_COUNT); // Cells per step.
const velocityY = new Float32Array(CELL_COUNT);
const grounded = new Uint8Array(CELL_COUNT); // 1 if there is no gap below, down to the floor.
const moved = new Uint8Array(CELL_COUNT); // 1 if the particle had its turn this step. See also HELD.

// The grid is split into chunks, and chunks where nothing happens are skipped.
const CHUNK_SHIFT = 4; // "x >> CHUNK_SHIFT" is a fast way to divide by the size.
const CHUNK_SIZE = 1 << CHUNK_SHIFT;
const CHUNKS_X = Math.ceil(WIDTH / CHUNK_SIZE);
const CHUNKS_Y = Math.ceil(HEIGHT / CHUNK_SIZE);
let awake = new Uint8Array(CHUNKS_X * CHUNKS_Y); // Chunks to update this step.
let awakeNext = new Uint8Array(CHUNKS_X * CHUNKS_Y); // Chunks to update next step.
const redraw = new Uint8Array(CHUNKS_X * CHUNKS_Y); // Chunks to draw in the next frame.

function isInside(x, y) {
  return x >= 0 && x < WIDTH && y >= topRow && y < HEIGHT;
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
  for (const array of [cells, grounded, heat, velocityX, velocityY]) array.fill(0, topRow * WIDTH);
  bubbles.length = 0;
  sparks.length = 0;
  puffCount = 0;
  puffsOfKind.fill(0);
  clearPlants();
  clearFireworks();
  force = null;
  wave = null;
  forceGlow = 0;
  hasStone = false; // Set again as soon as they are drawn.
  hasLava = false;
  awakeNext.fill(1);
  updateRows(firstVisibleRow);
}

// Called when the size of the window has changed. Rows above it stay in use as long as there is
// something in them. This neither moves nor wakes anything.
function updateRows(firstVisible) {
  const oldTop = topRow;
  firstVisibleRow = firstVisible;
  topRow = Math.min(findFirstUsedRow(oldTop, firstVisible), firstVisible);
  if (topRow > oldTop) clearLight(topRow);
}

// The first row between these two that is not empty, or "end".
function findFirstUsedRow(start, end) {
  for (const { y } of rockets) end = Math.min(end, Math.max(Math.floor(y - ROCKET_HEIGHT), start));
  for (let i = 0; i < glintCount; i++) end = Math.min(end, Math.max(Math.floor(glintY[i]), start));
  for (let i = 0; i < puffCount; i++) end = Math.min(end, Math.max(Math.floor(puffY[i]), start));
  for (let index = start * WIDTH; index < end * WIDTH; index++) {
    if (cells[index] !== EMPTY || stemNode[index] !== 0) return (index / WIDTH) | 0;
  }
  return end;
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
  if (plants.length > 0) deflect(x, startY, y, end);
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
    if (target < topRow || cells[target * WIDTH + to] !== EMPTY) continue;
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
  moved.fill(0, topRow * WIDTH);
  updateForce();

  // Bottom to top, so a falling column moves together.
  for (let y = HEIGHT - 1; y >= topRow; y--) {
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
        if (id === EMPTY || moved[index] === 1) continue;
        const turns = TURNS[id]; // 0 if it does not react.
        if (moved[index] === HELD && turns === 0) continue; // A force carries it, so it cannot fall.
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
        if (moved[index] === HELD) continue;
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
  growPlants();
  lightTips();
  updateFireworks();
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
  return REACTIONS.some(({ when, grows }) => when === name && !grows) ? 1 : 0;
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
  if (entry.grows) continue; // See drink().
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
    const reactions = reactionsOfPair[id * MATERIALS.length + getContent(nextY * WIDTH + nextX)];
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
  // A stem or a rocket can also be in the cell itself.
  if (stemNode[index] !== 0 || rocketMarks[index] !== 0) {
    const reactions = reactionsOfPair[id * MATERIALS.length + getGuest(index)];
    if (reactions !== null && Math.random() < reactions[0].chance) applyReaction(reactions[0], x, y, x, y);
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
  const reaction = byOther[getContent(otherY * WIDTH + otherX)];
  if (reaction !== null && Math.random() < reaction.chance) applyReaction(reaction, x, y, otherX, otherY);
}

function applyReaction({ id, other, turnsInto, otherInto, adds, area, sizzles }, x, y, otherX, otherY) {
  if (turnsInto === VINE && !canSprout(x, y)) return;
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
  if (id === VINE || id === BURNING_VINE) {
    if (id === VINE) sprout(x, y);
    else igniteAt(x, y);
    return;
  }
  if (id === LIT_FIREWORK) {
    lightRocketAt(x, y);
    return;
  }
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
    if (puffAge[i] >= 1 || puffY[i] < topRow) {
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
  if (nextY < topRow || isOpenForPuffs(nextX | 0, nextY | 0)) {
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
    else touchCell(SPARK, x, y);
  }
}

// --- Vines -----------------------------------------------------------------

// A plant is made of branches, and a branch is a smooth curve through a line of nodes. Only its
// tip moves, a small part of a cell in each step. Stems are too thin to fill cells of the grid.
// Instead, they mark the cells they run through. So sand and water can flow around them, and
// fire and lava can still touch them. The shaders draw the curve itself, with leaves and flowers.
const VINE = findMaterial("Vine");
const BURNING_VINE = findMaterial("Burning Vine");
const DRINKING = REACTIONS.find(({ grows }) => grows);
const DRINK = findMaterial(DRINKING.meets);
const SPREADING = REACTIONS.find(({ spreads }) => spreads);

const MAX_PLANTS = 200;
const MAX_PLANT_NODES = 150;
const MAX_NODES = 9000;
const NODE_LENGTH = 2.5 * UNIT; // Cells.
const TENDRIL_NODE_LENGTH = 1.2 * UNIT; // These have tighter curves.
const GROWTH_SPEED = (7 / 60) * UNIT; // Cells per step.
const GROWTH_PER_DRINK = (DRINKING.grows / UNIT_AREA) * UNIT; // Cells of stem for a cell of water.
const WATER_RESERVE = 9 * UNIT; // It stops drinking when it has enough for this much stem.
const MAX_LENGTH = 230 * UNIT; // Of one branch.
const ROOT_SPACING = 3 * UNIT;
const TOP_MARGIN = 9 * UNIT; // Plants stop below the upper edge.
const MAX_LEVEL_NODES = 10;
const WITHER_TIME = 1.6; // Seconds.
const BURN_TIME = MATERIALS[BURNING_VINE].lifetime;

const plants = []; // { branches, water, nodeCount, x, y, age, loose }
const flowers = []; // { x, y, angle, size, color, petals, phase, age, fade, end }

// What the shaders need to know about each node, see createPlantRenderer(). Each one holds the piece
// of the curve that ends there, and maybe a leaf.
const NODE_VALUES = 15;
const NODE_PAGE = 128; // Nodes that are copied to the graphics card together.
const nodeData = new Float32Array(MAX_NODES * NODE_VALUES);
const changedPages = new Uint8Array(Math.ceil(MAX_NODES / NODE_PAGE));
const nodeBranch = new Array(MAX_NODES).fill(null);
const nodeOrder = new Uint16Array(MAX_NODES); // Position in its branch.
const nodeState = new Uint8Array(MAX_NODES);
const FREE = 0;
const ALIVE = 1;
const WITHERING = 2;
const BURNING = 3;
let nodeCount = 0;
const freeNodes = [];
const stemNode = new Uint16Array(CELL_COUNT); // The node that runs through a cell, plus 1, or 0.
const STEM_LIGHT = 0.075; // Of each node.

// For each branch: how long it looks and how bright its tip is.
const BRANCH_COLUMNS = 64;
const MAX_BRANCHES = 4096;
const branchData = new Float32Array(MAX_BRANCHES * 2);
let branchCount = 0;
const freeBranches = [];
let branchesChanged = true;

const endingNodes = []; // { node, time }
const endingBranches = []; // { slot, time }
const flames = []; // Nodes that catch fire soon: { node, step }

// How many nodes there are in each part of the screen, so plants leave room between them.
const CROWD_SIZE = 6 * UNIT; // Cells.
const CROWD_LIMIT = 5;
const crowdWidth = Math.ceil(WIDTH / CROWD_SIZE);
const crowd = new Uint8Array(crowdWidth * Math.ceil(HEIGHT / CROWD_SIZE));

function getCrowdCell(x, y) {
  return Math.floor(y / CROWD_SIZE) * crowdWidth + Math.floor(x / CROWD_SIZE);
}

function getCrowd(x, y) {
  return isInside(x, y) ? crowd[getCrowdCell(x, y)] : CROWD_LIMIT;
}

// What a cell holds for reactions: a rocket or a stem if there is one and nothing covers it.
function getContent(index) {
  if (cells[index] !== EMPTY || (stemNode[index] === 0 && rocketMarks[index] === 0)) return cells[index];
  return getGuest(index);
}

function getGuest(index) {
  if (rocketMarks[index] !== 0) return rocketSlots[rocketMarks[index]].id;
  if (stemNode[index] === 0) return EMPTY;
  const state = nodeState[stemNode[index] - 1];
  return state === ALIVE ? VINE : state === BURNING ? BURNING_VINE : EMPTY;
}

function randomBetween(from, to) {
  return from + Math.random() * (to - from);
}

// The shortest way from one angle to another.
function getTurn(from, to) {
  const turn = (to - from) % (Math.PI * 2);
  return turn > Math.PI ? turn - Math.PI * 2 : turn < -Math.PI ? turn + Math.PI * 2 : turn;
}

function clearPlants() {
  for (const list of [plants, flowers, endingNodes, endingBranches, flames, freeNodes, freeBranches, pollen]) {
    list.length = 0;
  }
  nodeData.fill(0);
  changedPages.fill(1);
  nodeState.fill(FREE);
  nodeBranch.fill(null);
  crowd.fill(0);
  stemNode.fill(0, topRow * WIDTH);
  stemLight.fill(0);
  seedsOfChunk.clear();
  nodeCount = 0;
  branchCount = 0;
}

function changeNode(node, position, ...values) {
  nodeData.set(values, node * NODE_VALUES + position);
  changedPages[(node / NODE_PAGE) | 0] = 1;
}

// A seed only sprouts where it lies still and has some room.
function canSprout(x, y) {
  const index = y * WIDTH + x;
  return grounded[index] !== 0 && velocityY[index] === 0 && plants.length < MAX_PLANTS &&
    nodeCount - freeNodes.length < MAX_NODES * 0.95 && getCrowd(x, y) < CROWD_LIMIT &&
    plants.every((plant) => Math.hypot(plant.x - x, plant.y - y) > ROOT_SPACING);
}

function sprout(x, y) {
  removeCell(x, y);
  const plant = { branches: [], water: 5 * UNIT, nodeCount: 0, x: x + 0.5, y: y + 0.5, age: 0, loose: 0 };
  plants.push(plant);
  addBranch(plant, null, 0, {
    x: plant.x, y: plant.y, heading: -Math.PI / 2 + randomSpread() * 0.3, limit: randomBetween(65, 150) * UNIT,
  });
}

function addBranch(plant, parent, order, { x, y, heading, limit, side = 0, isTendril = false }) {
  if (freeBranches.length === 0 && branchCount === MAX_BRANCHES) return;
  const level = parent === null ? 0 : parent.level + 1;
  const branch = {
    plant, parent, order, level, x, y, heading, limit, side, isTendril,
    slot: freeBranches.length > 0 ? freeBranches.pop() : branchCount++,
    nodes: [], children: [], goal: heading, length: 0,
    width: (isTendril ? 0.33 : [0.72, 0.5, 0.36][level]) * randomBetween(0.85, 1.15) * UNIT,
    pace: GROWTH_SPEED * (isTendril ? 0.6 : [1, 0.75, 0.6][level]) * randomBetween(0.8, 1.2),
    // Every branch sways in its own way.
    wave: randomBetween(6, 12) * UNIT, sway: randomBetween(0.35, 0.8), phase: Math.random() * 6,
    speed: 0, shown: 0, glow: 0, blocked: 0, levelNodes: 0, isDone: false, isStill: false, flower: null,
    nextLeaf: randomBetween(3, 5) * UNIT, leafSide: randomSide(),
    nextBranch: randomBetween(12, 24) * UNIT, branchSide: randomSide(),
  };
  branchData.fill(0, branch.slot * 2, branch.slot * 2 + 2);
  if (!addNode(branch)) {
    freeBranches.push(branch.slot);
    return;
  }
  plant.branches.push(branch);
  if (parent === null) claimCell(Math.floor(x), Math.floor(y), branch);
  else parent.children.push(branch);
}

// Starts a new piece of the curve at the tip.
function addNode(branch) {
  if (freeNodes.length === 0 && nodeCount === MAX_NODES) return false;
  const node = freeNodes.length > 0 ? freeNodes.pop() : nodeCount++;
  const { x, y, heading } = branch;
  changeNode(node, 0, x, y, heading, x, y, heading, branch.length, 0, branch.width, branch.slot,
    0, ALIVE, 0, 0, Math.random() * 6);
  nodeState[node] = ALIVE;
  nodeBranch[node] = branch;
  nodeOrder[node] = branch.nodes.length;
  branch.nodes.push(node);
  countNode(node, 1);
  return true;
}

// Adds a node to the crowd and to the light around it, or removes it with -1.
function countNode(node, change) {
  const x = nodeData[node * NODE_VALUES];
  const y = nodeData[node * NODE_VALUES + 1];
  nodeBranch[node].plant.nodeCount += change;
  crowd[getCrowdCell(x, y)] += change;
  addLight(stemLight, x, y, (VINE * COLORS_PER_ROW + 90) * 3, STEM_LIGHT * change);
  redrawCell(Math.floor(y) * WIDTH + Math.floor(x));
}

function growPlants() {
  for (let i = plants.length - 1; i >= 0; i--) {
    const plant = plants[i];
    plant.age++;
    if (plant.branches.length === 0) {
      plants.splice(i, 1);
      continue;
    }
    let canGrow = false;
    for (let j = plant.branches.length - 1; j >= 0; j--) {
      const branch = plant.branches[j];
      if (!branch.isDone) canGrow = true;
      if (!branch.isStill) growBranch(branch);
    }
    if (canGrow && plant.water < WATER_RESERVE) drink(plant);
    if ((stepCount + i * 7) % 45 === 0) checkSupport(plant);
  }
  spreadFlames();
  removeEnded();
  updateFlowers();
  updatePollen();
}

// Looks for water next to a few random parts of the plant. It continues where it found some.
function drink(plant) {
  for (let i = 0; i < 4; i++) {
    if (i > 0 || nodeState[plant.source] !== ALIVE || nodeBranch[plant.source].plant !== plant) {
      const { nodes } = plant.branches[(Math.random() * plant.branches.length) | 0];
      plant.source = nodes[(Math.random() * nodes.length) | 0];
    }
    const index = findNear(plant.source, DRINK);
    if (index < 0) continue;
    removeCell(index % WIDTH, (index / WIDTH) | 0);
    plant.water += GROWTH_PER_DRINK;
    for (const branch of plant.branches) branch.isStill = false;
    return;
  }
}

// Returns a random cell of a material that touches this node, or -1.
function findNear(node, id) {
  const data = node * NODE_VALUES;
  const position = Math.random();
  const x = Math.floor(mix(nodeData[data], nodeData[data + 3], position)) + Math.round(randomSpread() * 2);
  const y = Math.floor(mix(nodeData[data + 1], nodeData[data + 4], position)) + Math.round(randomSpread() * 2);
  return isInside(x, y) && cells[y * WIDTH + x] === id ? y * WIDTH + x : -1;
}

function growBranch(branch) {
  const { plant } = branch;
  const last = branch.nodes[branch.nodes.length - 1];
  const isGrowing = !branch.isDone && plant.water > 0 && nodeState[last] === ALIVE;
  branch.speed += ((isGrowing ? branch.pace : 0) - branch.speed) * 0.04;
  if (branch.speed < 0.001 * UNIT) branch.speed = 0;
  branch.shown += (branch.length - branch.shown) * 0.05;
  // Tips that wait for water still glow a little.
  const glow = (branch.isDone || nodeState[last] !== ALIVE ? 0 : 0.3) + 0.7 * (branch.speed / branch.pace);
  branch.glow += (glow - branch.glow) * (nodeState[last] === ALIVE ? 0.05 : 0.2);
  branch.isStill = !isGrowing && branch.speed === 0 && Math.abs(branch.length - branch.shown) < 0.02 &&
    Math.abs(branch.glow - glow) < 0.005;
  branchData[branch.slot * 2] = branch.shown;
  branchData[branch.slot * 2 + 1] = branch.glow;
  branchesChanged = true;
  if (branch.speed === 0 || branch.isDone || nodeState[last] !== ALIVE) return;

  if (branch.isTendril) {
    // Curls up more and more.
    const part = branch.length / branch.limit;
    branch.heading += (branch.side * (0.02 + 0.62 * part ** 1.6) * branch.speed) / UNIT;
  } else {
    branch.heading += getTurn(branch.heading, branch.goal) * (1 - Math.exp(-branch.speed / (3.5 * UNIT)));
  }
  const x = branch.x + Math.cos(branch.heading) * branch.speed;
  const y = branch.y + Math.sin(branch.heading) * branch.speed;
  if (!(branch.isTendril ? isInside(x, y) : claimWay(branch, Math.floor(x), Math.floor(y)))) {
    // Turns away from whatever is in the way, or gives up.
    branch.blocked++;
    steer(branch);
    branch.heading += getTurn(branch.heading, branch.goal) * 0.2;
    if (branch.blocked > 40 || branch.isTendril) finishBranch(branch);
    return;
  }
  branch.x = x;
  branch.y = y;
  branch.length += branch.speed;
  branch.blocked = 0;
  plant.water = Math.max(plant.water - branch.speed, 0);
  const data = last * NODE_VALUES;
  const length = nodeData[data + 7] + branch.speed;
  changeNode(last, 3, x, y, branch.heading, branch.length, length);
  if (length < (branch.isTendril ? TENDRIL_NODE_LENGTH : NODE_LENGTH)) return;

  // Grows along the lower side of something for a while, but not forever.
  const isLevel = Math.abs(Math.cos(branch.heading)) > 0.85;
  branch.levelNodes = isLevel ? branch.levelNodes + 1 : 0;

  if (!branch.isTendril) {
    // It gets longer with something to hold on to.
    const isClimbing = isHold(x - 3.5 * UNIT, y) || isHold(x + 3.5 * UNIT, y);
    if (isClimbing) branch.limit = Math.min(branch.limit + NODE_LENGTH * 0.8, MAX_LENGTH);
    steer(branch);
    addLeaf(branch, last);
    addSideBranch(branch);
  }
  if (branch.length >= branch.limit || plant.nodeCount >= MAX_PLANT_NODES ||
    branch.levelNodes > MAX_LEVEL_NODES || y < TOP_MARGIN || getCrowd(x, y) >= CROWD_LIMIT ||
    !addNode(branch)) finishBranch(branch);
}

// Marks the cells from the tip to its next place. They always touch side by side.
function claimWay(branch, x, y) {
  const oldX = Math.floor(branch.x);
  const oldY = Math.floor(branch.y);
  if (x === oldX && y === oldY) return true;
  if (x !== oldX && y !== oldY && !claimCell(x, oldY, branch) && !claimCell(oldX, y, branch)) return false;
  return claimCell(x, y, branch);
}

function claimCell(x, y, branch) {
  if (!isInside(x, y)) return false;
  const index = y * WIDTH + x;
  const id = cells[index];
  if ((id !== EMPTY && IS_FIXED[id] !== 0) || IS_MOLTEN[id] !== 0) return false;
  if (stemNode[index] === 0) stemNode[index] = branch.nodes[branch.nodes.length - 1] + 1;
  return true;
}

// Chooses where to grow next: upward with some swaying, along walls and wood, around what is in
// the way and toward free space.
function steer(branch) {
  const { x, y, heading, length } = branch;
  const wish = -Math.PI / 2 + branch.side * 0.75 * Math.exp(-length / (26 * UNIT)) +
    branch.sway * Math.sin(length / branch.wave + branch.phase) +
    0.25 * Math.sin((length / branch.wave) * 2.3 + branch.phase * 3);
  let best = -Infinity;
  for (let i = -4; i <= 4; i++) {
    const angle = heading + i * 0.3;
    const dx = Math.cos(angle) * UNIT;
    const dy = Math.sin(angle) * UNIT;
    let score = Math.cos(angle - wish) - Math.abs(i) * 0.05 + Math.random() * 0.08;
    score -= rateCell(x + dx * 2, y + dy * 2) * 3 + rateCell(x + dx * 4, y + dy * 4) * 1.2 +
      rateCell(x + dx * 6, y + dy * 6) * 0.5;
    score -= getCrowd(x + dx * 8, y + dy * 8) * 0.15;
    // Something to hold on to, on one of both sides.
    for (const side of [-1, 1]) {
      const besideX = x + dx * 3 - dy * side * 2.2;
      const besideY = y + dy * 3 + dx * side * 2.2;
      if (isHold(besideX, besideY)) score += 1;
      else if (isHold(besideX - dy * side * 4, besideY + dx * side * 4)) score += 0.6;
      else if (isHold(besideX - dy * side * 10, besideY + dx * side * 10)) score += 0.3;
    }
    if (score <= best) continue;
    best = score;
    branch.goal = angle;
  }
}

// How much this cell is in the way, from 0 to 1.
function rateCell(x, y) {
  x = Math.floor(x);
  y = Math.floor(y);
  if (!isInside(x, y)) return y < topRow ? 0 : 1;
  const id = cells[y * WIDTH + x];
  if (stemNode[y * WIDTH + x] !== 0) return 0.35;
  if (id === EMPTY || id === DRINK) return 0;
  return IS_FIXED[id] !== 0 || IS_MOLTEN[id] !== 0 ? 1 : 0.12;
}

function isHold(x, y) {
  x = Math.floor(x);
  y = Math.floor(y);
  if (!isInside(x, y)) return false;
  const id = cells[y * WIDTH + x];
  return IS_STONE[id] !== 0 || IS_WOOD[id] !== 0;
}

function addLeaf(branch, node) {
  if (branch.length < branch.nextLeaf) return;
  branch.nextLeaf = branch.length + randomBetween(3, 6.5) * UNIT;
  branch.leafSide = -branch.leafSide;
  changeNode(node, 12, branch.heading + branch.leafSide * randomBetween(0.7, 1.25),
    randomBetween(3, 5.2) * [1, 0.85, 0.7][branch.level] * UNIT);
}

function addSideBranch(branch) {
  const { plant, level, x, y, heading, length, limit } = branch;
  if (level > 1 || length < branch.nextBranch) return;
  branch.nextBranch = length + randomBetween(9, 20) * (level + 1) * UNIT;
  const side = branch.branchSide;
  branch.branchSide = Math.random() < 0.8 ? -side : side;
  const angle = heading + side * randomBetween(0.6, 1.05);
  const isTendril = Math.random() < 0.28;
  const reach = (isTendril ? 5 : 9) * UNIT;
  if (getCrowd(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach) > CROWD_LIMIT / 2) return;
  const longest = isTendril ? randomBetween(11, 18) * UNIT :
    Math.min((limit - length) * 0.6 + 10 * UNIT, randomBetween(20, 60) * UNIT / (level + 1));
  addBranch(plant, branch, branch.nodes.length - 1, { x, y, heading: angle, limit: longest, side, isTendril });
}

const FLOWER_COLORS = [HOT_PINK, ULTRAVIOLET, NEON_ORANGE, ELECTRIC_YELLOW, [0, 224, 255], [255, 90, 220]];

function finishBranch(branch) {
  branch.isDone = true;
  const { x, y, length, level } = branch;
  if (branch.isTendril || length < 10 * UNIT || Math.random() > [1, 0.7, 0.4][level]) return;
  if (flowers.length >= MAX_FLOWERS || flowers.some((other) => Math.hypot(other.x - x, other.y - y) < 8 * UNIT)) return;
  branch.flower = {
    x, y, angle: branch.heading + randomSpread() * 0.4, size: randomBetween(3.4, 5.4) * [1, 0.9, 0.75][level] * UNIT,
    color: FLOWER_COLORS[(Math.random() * FLOWER_COLORS.length) | 0], petals: 5 + ((Math.random() * 2.4) | 0),
    phase: Math.random() * 6, age: 0, fade: 1, end: 0,
  };
  flowers.push(branch.flower);
}

// A plant holds on to the ground at its root and to all walls and wood it touches. If all of that
// is gone, it withers.
function checkSupport(plant) {
  const isHeld = () => {
    for (let distance = 0; distance <= 4 * UNIT; distance++) {
      const y = Math.floor(plant.y) + distance;
      if (y >= HEIGHT) return true;
      const id = cells[y * WIDTH + Math.floor(plant.x)];
      if (id !== EMPTY && IS_LIQUID[id] === 0) return true;
    }
    return plant.branches.some(({ nodes }) => nodes.some((node) => {
      const x = nodeData[node * NODE_VALUES + 3];
      const y = nodeData[node * NODE_VALUES + 4];
      return isHold(x - 3 * UNIT, y) || isHold(x + 3 * UNIT, y) || isHold(x, y - 3 * UNIT) || isHold(x, y + 3 * UNIT);
    }));
  };
  plant.loose = isHeld() ? 0 : plant.loose + 1;
  if (plant.loose > 2) detach(plant.branches[0], 0);
}

// Removes the marks of a node from the grid.
function clearMarks(node) {
  const data = node * NODE_VALUES;
  const [x1, y1, , x2, y2] = nodeData.subarray(data, data + 5);
  for (let y = Math.floor(Math.min(y1, y2)) - 1; y <= Math.max(y1, y2) + 1; y++) {
    for (let x = Math.floor(Math.min(x1, x2)) - 1; x <= Math.max(x1, x2) + 1; x++) {
      if (isInside(x, y) && stemNode[y * WIDTH + x] === node + 1) stemNode[y * WIDTH + x] = 0;
    }
  }
}

// This piece disappears at once, and all that grew out of it withers.
function cutStem(node) {
  endNode(node, WITHERING, -0.7 * WITHER_TIME);
  detach(nodeBranch[node], nodeOrder[node]);
}

// Lets a node fade away.
function endNode(node, state, delay) {
  nodeState[node] = state;
  changeNode(node, 10, effectTime + delay, state);
  countNode(node, -1);
  endingNodes.push({ node, time: effectTime + delay + (state === BURNING ? BURN_TIME : WITHER_TIME) });
  if (state !== BURNING) clearMarks(node);
  const { flower, nodes } = nodeBranch[node];
  if (flower !== null && node === nodes[nodes.length - 1]) flower.end ||= state;
}

// Separates the end of a branch, starting with the node at "order", from the rest of the plant.
// What is left can grow again.
function detach(branch, order, delay = 0) {
  branch.glow = 0;
  if (branch.flower !== null) {
    branch.flower.end ||= WITHERING;
    branch.flower = null;
  }
  for (const node of branch.nodes.splice(order)) {
    if (nodeState[node] !== ALIVE) continue;
    delay += 0.012;
    endNode(node, WITHERING, delay);
  }
  const lost = branch.children.filter((child) => child.order >= order);
  branch.children = branch.children.filter((child) => child.order < order);
  for (const child of lost) detach(child, 0, delay);

  const { plant, nodes } = branch;
  branch.isStill = false;
  if (nodes.length === 0) {
    const position = plant.branches.indexOf(branch);
    if (position < 0) return; // Already gone.
    plant.branches.splice(position, 1);
    endingBranches.push({ slot: branch.slot, time: effectTime + delay + BURN_TIME + 1 });
    return;
  }
  const last = nodes[nodes.length - 1];
  if (nodeState[last] !== ALIVE) return;
  const data = last * NODE_VALUES;
  [branch.x, branch.y, branch.heading, branch.length] = nodeData.subarray(data + 3, data + 7);
  branch.nextLeaf = branch.length + 3 * UNIT;
  branch.nextBranch = branch.length + 8 * UNIT;
  branch.isDone = !addNode(branch);
}

// Burning stems do everything that is in the table of reactions.
function burnStem(node) {
  const data = node * NODE_VALUES;
  const position = Math.random();
  const x = Math.floor(mix(nodeData[data], nodeData[data + 3], position));
  const y = Math.floor(mix(nodeData[data + 1], nodeData[data + 4], position));
  const age = (effectTime - nodeData[data + 10]) / BURN_TIME;
  if (age > 0.8) return;
  addLight(lightPulses, x, y, (BURNING_VINE * COLORS_PER_ROW + 100) * 3, 0.035 * (1 - age));
  for (let i = 0; i < 4; i++) {
    const nextX = x + NEIGHBOR_X[i];
    const nextY = y + NEIGHBOR_Y[i];
    if (!isInside(nextX, nextY)) continue;
    const reactions = reactionsOfPair[BURNING_VINE * MATERIALS.length + cells[nextY * WIDTH + nextX]];
    if (reactions === null) continue;
    for (const reaction of reactions) {
      if (Math.random() >= reaction.chance * (1 - age)) continue;
      applyReaction(reaction, x, y, nextX, nextY);
      if (reaction.turnsInto < 0) continue;
      // It went out.
      changeNode(node, 10, Math.min(nodeData[data + 10], effectTime - BURN_TIME * 0.8));
      return;
    }
  }
  reactFar(x, y, BURNING_VINE);
}

function igniteAt(x, y) {
  const node = stemNode[y * WIDTH + x] - 1;
  if (node >= 0 && nodeState[node] === ALIVE) ignite(node);
}

// Fire runs along the stem in all directions, but not into water.
function ignite(node) {
  endNode(node, BURNING, 0);
  const branch = nodeBranch[node];
  const order = nodeOrder[node];
  const next = [branch.nodes[order - 1], branch.nodes[order + 1]];
  if (order === 0 && branch.parent !== null) next.push(branch.parent.nodes[branch.order]);
  for (const child of branch.children) if (child.order === order) next.push(child.nodes[0]);
  const delay = (NODE_LENGTH * 60) / (SPREADING.spreads * UNIT);
  for (const other of next) {
    if (other !== undefined && nodeState[other] === ALIVE) {
      flames.push({ node: other, step: stepCount + delay * randomBetween(0.6, 1.4) });
    }
  }
}

function spreadFlames() {
  for (let i = flames.length - 1; i >= 0; i--) {
    const { node, step } = flames[i];
    if (step > stepCount) continue;
    flames[i] = flames[flames.length - 1];
    flames.pop();
    if (nodeState[node] !== ALIVE) continue;
    const data = node * NODE_VALUES;
    const x = Math.floor(nodeData[data + 3]);
    const y = Math.floor(nodeData[data + 4]);
    if (cells[y * WIDTH + x] !== WATER) ignite(node);
  }
}

function removeEnded() {
  for (let i = endingNodes.length - 1; i >= 0; i--) {
    const { node, time } = endingNodes[i];
    if (nodeState[node] === BURNING && (node + stepCount) % SLOW_TURNS === 0) burnStem(node);
    if (time > effectTime) continue;
    endingNodes[i] = endingNodes[endingNodes.length - 1];
    endingNodes.pop();
    clearMarks(node);
    const branch = nodeBranch[node];
    const order = nodeOrder[node];
    if (branch.nodes[order] === node) detach(branch, order);
    changeNode(node, 0, ...new Array(NODE_VALUES).fill(0));
    nodeState[node] = FREE;
    freeNodes.push(node);
  }
  for (let i = endingBranches.length - 1; i >= 0; i--) {
    if (endingBranches[i].time > effectTime) continue;
    freeBranches.push(endingBranches[i].slot);
    endingBranches.splice(i, 1);
  }
}

// Cuts everything inside a circle.
function erasePlants(centerX, centerY, radius) {
  for (let node = 0; node < nodeCount; node++) {
    if (nodeState[node] !== ALIVE && nodeState[node] !== BURNING) continue;
    const x = nodeData[node * NODE_VALUES + 3];
    const y = nodeData[node * NODE_VALUES + 4];
    if (Math.hypot(x - centerX, y - centerY) >= radius) continue;
    if (nodeState[node] === ALIVE) cutStem(node);
    else changeNode(node, 8, 0);
  }
}

// Whatever falls onto a stem slows down and goes past it on one side. Looking at two places on
// the way is enough, because everything that falls passes many stems.
function deflect(x, startY, y, index) {
  if (stemNode[index] === 0 && stemNode[((startY + y) >> 1) * WIDTH + x] === 0) return;
  velocityY[index] *= 0.5;
  velocityX[index] = velocityX[index] * 0.5 + randomSpread() * 1.1 * UNIT;
}

// Flowers open slowly. Now and then, one of them releases a little pollen.
const MAX_FLOWERS = 400;
const OPENING = 5; // Seconds.
const MAX_POLLEN = 40;
const pollen = []; // { x, y, color, phase, age, pace, speedX, speedY }

function updateFlowers() {
  for (let i = flowers.length - 1; i >= 0; i--) {
    const flower = flowers[i];
    flower.age += 1 / 60;
    if (flower.end !== 0) flower.fade -= 1 / 45;
    if (flower.fade <= 0) {
      flowers.splice(i, 1);
      continue;
    }
    addColor(lightPulses, flower.x, flower.y, flower.color, 0.007 * getOpenness(flower) * getPulse(flower) * flower.fade);
  }
  if (flowers.length === 0 || pollen.length >= MAX_POLLEN || Math.random() > Math.min(flowers.length * 0.003, 0.1)) return;
  const flower = flowers[(Math.random() * flowers.length) | 0];
  if (getOpenness(flower) < 0.95 || flower.end !== 0) return;
  for (let i = 1 + Math.random() * 3; i > 1; i--) {
    pollen.push({
      x: flower.x + randomSpread() * 0.4 * flower.size, y: flower.y + randomSpread() * 0.4 * flower.size,
      color: flower.color, phase: Math.random() * 6, age: 0, pace: 1 / randomBetween(240, 420),
      speedX: randomSpread() * 0.06 * UNIT, speedY: -randomBetween(0.05, 0.13) * UNIT,
    });
  }
}

function getOpenness(flower) {
  const part = Math.min(flower.age / OPENING, 1);
  return part * part * (3 - 2 * part);
}

function getPulse(flower) {
  return 0.92 + 0.08 * Math.sin(effectTime * 1.4 + flower.phase);
}

function updatePollen() {
  for (let i = pollen.length - 1; i >= 0; i--) {
    const speck = pollen[i];
    speck.age += speck.pace;
    speck.phase += 0.03;
    speck.x += speck.speedX + Math.sin(speck.phase) * 0.06 * UNIT;
    speck.y += speck.speedY + Math.cos(speck.phase * 0.7) * 0.03 * UNIT;
    if (speck.age >= 1 || !isInside(speck.x, speck.y)) pollen.splice(i, 1);
  }
}

// Light of the growing tips. The stems shine like any other material with "light".
function lightTips() {
  for (const { branches } of plants) {
    for (const { speed, pace, x, y, isTendril } of branches) {
      if (speed > 0 && !isTendril) addColor(lightPulses, x, y, TIP_COLOR, (0.003 * speed) / pace);
    }
  }
}

const TIP_COLOR = [150, 255, 130];

// --- Fireworks -------------------------------------------------------------

// Rockets and their sparks are not part of the grid, so sand and water move as if they were not
// there. A rocket only marks the cells it covers while it waits, so fire and lava can touch it.
const FIREWORK = findMaterial("Firework");
const LIT_FIREWORK = findMaterial("Lit Firework");
const WET_FIREWORK = findMaterial("Wet Firework");
const SPARK = findMaterial("Spark");
const ROCKET_SPACING = MATERIALS[FIREWORK].single * UNIT;

const MAX_ROCKETS = 80;
const ROCKET_HEIGHT = 10 * UNIT; // Cells.
const ROCKET_SIDE = 1.3 * UNIT;
const FUSE_TIME = 1; // Seconds.
const RISE_SPEED = 170 * UNIT; // Cells per second, on average.
const MAX_FLIGHT = 4.2; // Seconds.
// Bursts never follow each other faster than this, no matter how many rockets there are. More than
// three flashes per second can be harmful to some people.
const BURST_GAP = 0.36; // Seconds.

// "id" is Firework, Lit Firework or Wet Firework. "x" and "y" are the middle of its lower end.
const rockets = [];
const rocketSlots = new Array(MAX_ROCKETS + 1).fill(null); // By the mark they leave in "rocketMarks".
const rocketMarks = new Uint8Array(CELL_COUNT);
let lastBurst = -1; // Time.
let lastArrival = -1; // The latest planned burst of all rockets that are in the air.

function clearFireworks() {
  rockets.length = 0;
  rocketSlots.fill(null);
  rocketMarks.fill(0, topRow * WIDTH);
  glintCount = 0;
  burstLights.length = 0;
  lastArrival = -1;
}

// Rockets can stand in the air and in liquids.
function hasRocketRoom(x, y) {
  for (let height = 1; height <= ROCKET_HEIGHT; height += UNIT) {
    if (!isOpenForPuffs(Math.floor(x), Math.floor(y - height))) return false;
  }
  return true;
}

// Puts a rocket around the cursor, or on top of what is there if that is not far.
function placeRocket(centerX, centerY) {
  const slot = rocketSlots.indexOf(null, 1);
  if (slot < 0 || !isInside(Math.floor(centerX), Math.floor(centerY))) return;
  const x = Math.min(Math.max(centerX, 2 * ROCKET_SIDE), WIDTH - 2 * ROCKET_SIDE);
  let y = Math.min(Math.max(centerY + ROCKET_HEIGHT / 2, topRow + ROCKET_HEIGHT + 1), HEIGHT);
  const highest = Math.max(y - 40 * UNIT, topRow + ROCKET_HEIGHT + 1);
  while (y > highest && !hasRocketRoom(x, y)) y--;
  if (!hasRocketRoom(x, y)) return;
  const rocket = {
    id: FIREWORK, slot, x, y, speedX: 0, speedY: 0, angle: 0, spin: 0, lean: randomSpread() * 0.07,
    palette: selectedPalette, phase: Math.random(), start: effectTime, time: 0, flight: null, isReady: false,
    left: 0, top: 0,
  };
  rockets.push(rocket);
  rocketSlots[slot] = rocket;
  markRocket(rocket);
}

function markRocket(rocket) {
  rocket.left = Math.floor(rocket.x - ROCKET_SIDE);
  rocket.top = Math.floor(rocket.y - ROCKET_HEIGHT);
  fillMarks(rocket, 0, rocket.slot);
}

// Replaces one mark with another, and wakes up what is there, because it may react now.
function fillMarks({ left, top }, from, to) {
  for (let y = Math.max(top, 0); y < Math.min(top + ROCKET_HEIGHT, HEIGHT); y++) {
    for (let x = Math.max(left, 0); x <= Math.min(left + 2 * ROCKET_SIDE, WIDTH - 1); x++) {
      if (rocketMarks[y * WIDTH + x] !== from) continue;
      rocketMarks[y * WIDTH + x] = to;
      wake(x, y);
    }
  }
}

function removeRocket(rocket) {
  fillMarks(rocket, rocket.slot, 0);
  rocketSlots[rocket.slot] = null;
  rockets.splice(rockets.indexOf(rocket), 1);
}

// Removes everything inside of a circle.
function eraseRockets(centerX, centerY, radius) {
  for (const rocket of [...rockets]) {
    const nearestY = Math.min(Math.max(centerY, rocket.y - ROCKET_HEIGHT), rocket.y);
    if (Math.hypot(rocket.x - centerX, nearestY - centerY) < radius + ROCKET_SIDE) removeRocket(rocket);
  }
}

function changeRocket(rocket, id) {
  if (rocket.flight !== null) return;
  rocket.id = id;
  rocket.time = 0;
  fillMarks(rocket, rocket.slot, rocket.slot);
}

function lightRocketAt(x, y) {
  const rocket = rocketSlots[rocketMarks[y * WIDTH + x]];
  if (rocket !== null && rocket.id === FIREWORK) changeRocket(rocket, LIT_FIREWORK);
}

function updateFireworks() {
  for (const rocket of [...rockets]) {
    if (rocket.flight !== null) {
      fly(rocket);
      continue;
    }
    dropRocket(rocket);
    rocket.time += 1 / 60;
    if ((stepCount + rocket.slot) % TURNS[rocket.id] === 0) reactRocket(rocket);
    if (rocket.id !== LIT_FIREWORK) continue;
    burnFuse(rocket);
    if (rocket.time > FUSE_TIME * (0.9 + 0.2 * rocket.phase)) launch(rocket);
  }

  // Those that wait for the longest time burst first.
  if (effectTime - lastBurst >= BURST_GAP) {
    let next = null;
    for (const rocket of rockets) {
      if (rocket.isReady && (next === null || rocket.flight.end < next.flight.end)) next = rocket;
    }
    if (next !== null) {
      lastBurst = effectTime;
      removeRocket(next);
      burst(next);
    }
  }
  updateGlints();
  updateBurstLights();
}

// True if a rocket can stand on this cell. Falling grains and liquids do not hold it.
function holdsRocket(x, y) {
  if (y >= HEIGHT) return true;
  if (!isInside(x, y)) return false;
  const index = y * WIDTH + x;
  const id = cells[index];
  return isSolid(id) || (IS_GRAIN[id] !== 0 && grounded[index] !== 0);
}

// Rockets sink slowly through the air and even slower through liquids.
function dropRocket(rocket) {
  const x = Math.floor(rocket.x);
  const y = Math.floor(rocket.y);
  const holds = (row) => holdsRocket(x, row) || holdsRocket(x - Math.round(UNIT), row) || holdsRocket(x + Math.round(UNIT), row);
  let isResting = holds(y);
  if (isResting) {
    if (rocket.speedY > 0) rocket.spin += randomSide() * 0.05 * (rocket.speedY / UNIT);
    rocket.speedY = 0;
    rocket.speedX *= 0.8;
    // A little sand lifts it. Much sand covers it.
    if (holdsRocket(x, y - 1) && hasRocketRoom(rocket.x, rocket.y - 4 * UNIT)) rocket.y -= 0.2 * UNIT;
  } else {
    const isWet = IS_LIQUID[cells[Math.max(y - 1, 0) * WIDTH + x]] !== 0;
    rocket.speedY += ((isWet ? 0.2 : 0.95) * UNIT - rocket.speedY) * (isWet ? 0.12 : 0.035);
    const goal = rocket.y + rocket.speedY;
    while (rocket.y < goal && !isResting) {
      rocket.y = Math.min(Math.floor(rocket.y) + 1, goal);
      isResting = holds(Math.floor(rocket.y));
    }
    rocket.speedX *= 0.95;
  }

  // They keep a little distance from each other.
  for (const other of rockets) {
    const distance = rocket.x - other.x;
    if (other === rocket || other.flight !== null || Math.abs(distance) > 4 * UNIT) continue;
    if (Math.abs(rocket.y - other.y) > ROCKET_HEIGHT) continue;
    rocket.speedX += (distance > 0 || (distance === 0 && rocket.slot > other.slot) ? 0.04 : -0.04) * UNIT;
  }
  const nextX = rocket.x + rocket.speedX;
  const side = nextX + Math.sign(rocket.speedX) * ROCKET_SIDE;
  if (side >= 0 && side < WIDTH && hasRocketRoom(side, rocket.y - UNIT)) rocket.x = nextX;
  else rocket.speedX = 0;

  // It swings a little while it falls and after it has landed.
  const lean = isResting ? rocket.lean : rocket.lean + 0.14 * Math.sin(effectTime * 2.6 + rocket.phase * 6);
  rocket.spin = rocket.spin * 0.9 + (lean - rocket.angle) * 0.03;
  rocket.angle += rocket.spin;

  if (Math.floor(rocket.x - ROCKET_SIDE) !== rocket.left || Math.floor(rocket.y - ROCKET_HEIGHT) !== rocket.top) {
    fillMarks(rocket, rocket.slot, 0);
    markRocket(rocket);
  } else if ((stepCount + rocket.slot) % 30 === 0) fillMarks(rocket, 0, rocket.slot);
}

// Does what is in the table of reactions, from the side of the rocket.
function reactRocket(rocket) {
  const { id } = rocket;
  // A few random places on the rocket. The first one with something to react to counts.
  let x = 0;
  let y = 0;
  let reactions = null;
  for (let i = 0; i < 10 && reactions === null; i++) {
    x = Math.min(Math.max(Math.floor(rocket.x + randomSpread() * (ROCKET_SIDE + UNIT)), 0), WIDTH - 1);
    y = Math.max(Math.floor(rocket.y - Math.random() * ROCKET_HEIGHT), 0);
    reactions = reactionsOfPair[id * MATERIALS.length + cells[y * WIDTH + x]];
  }
  const hasEnded = rocket.time * 60 >= LIFETIME[id];
  for (const reaction of [...(reactions ?? []), ...ownReactions[id]]) {
    if (reaction.ends && !hasEnded || Math.random() >= reaction.chance) continue;
    applyReaction(reaction, x, y, x, y);
    if (reaction.turnsInto < 0) continue;
    changeRocket(rocket, reaction.turnsInto);
    return;
  }
  // Rockets are too thin to be found by chance at a distance, so all of them are checked.
  const { reach, byOther } = farReactions[id];
  if (byOther[FIREWORK] === null) return;
  for (const other of rockets) {
    if (other.id !== FIREWORK || Math.hypot(other.x - rocket.x, other.y - rocket.y) > reach) continue;
    if (Math.random() < byOther[FIREWORK].chance) changeRocket(other, byOther[FIREWORK].otherInto);
  }
}

// The way from the rocket to the end of its fuse, in units. The shader uses the same curve.
const FUSE = [[0, 3.4], [0.3, 1.2], [2.6, 2.6]];

function burnFuse(rocket) {
  const part = Math.max(1 - rocket.time / FUSE_TIME, 0);
  const along = (axis) => (1 - part) ** 2 * FUSE[0][axis] + 2 * part * (1 - part) * FUSE[1][axis] + part ** 2 * FUSE[2][axis];
  const right = along(0) * UNIT;
  const up = along(1) * UNIT;
  const x = rocket.x + right * Math.cos(rocket.angle) + up * Math.sin(rocket.angle);
  const y = rocket.y + right * Math.sin(rocket.angle) - up * Math.cos(rocket.angle);
  addColor(lightPulses, rocket.x, Math.max(rocket.y - UNIT, 0), FUSE_COLOR, 0.02);
  if (Math.random() > 0.3) return;
  const angle = Math.random() * Math.PI * 2;
  addGlint({ x, y, speedX: Math.cos(angle) * 22 * UNIT, speedY: (Math.sin(angle) * 22 - 6) * UNIT, life: randomBetween(0.2, 0.45),
    trail: 0.06, drag: 4, drift: 30 * UNIT, size: 0.55 * UNIT, color: FUSE_COLOR });
}

const FUSE_COLOR = [255, 186, 92];

// The time of the burst is planned before the start, so rockets that are lit together arrive one
// after the other. If there are too many, the last ones keep their fuse glowing for a little longer.
function launch(rocket) {
  // Up to here, but not higher than in a maximized window if this one is very tall.
  const part = randomBetween(0.12, 0.34);
  const top = Math.max(mix(firstVisibleRow, HEIGHT, part), rocket.y - (1 - part) * SCREEN_ROWS);
  const height = Math.max(rocket.y - Math.max(Math.min(top, rocket.y - 60 * UNIT), firstVisibleRow + 26 * UNIT), 0);
  const end = Math.max(effectTime + 0.65 + height / RISE_SPEED, lastArrival + BURST_GAP);
  if (end > effectTime + MAX_FLIGHT) return;
  lastArrival = end;
  const reach = randomSpread() * 0.13 * height;
  rocket.flight = {
    start: effectTime, end, x: rocket.x, y: rocket.y, height,
    reach: Math.min(Math.max(rocket.x + reach, 12 * UNIT), WIDTH - 12 * UNIT) - rocket.x,
    sway: randomBetween(2, 4) * randomSide() * UNIT, turns: randomBetween(5, 8.5), smokeless: 0,
  };
  fillMarks(rocket, rocket.slot, 0);
  for (let i = 0; i < 14; i++) {
    addGlint({ x: rocket.x, y: rocket.y - UNIT, speedX: randomSpread() * 85 * UNIT, speedY: -Math.random() * 26 * UNIT,
      life: randomBetween(0.35, 0.8), trail: 0.1, drag: 5, drift: 26 * UNIT, size: 0.6 * UNIT, color: FUSE_COLOR });
  }
}

// Where a rocket is at a part of its flight (0 to 1). It starts and arrives slowly.
function getFlightPlace({ x, y, height, reach, sway, turns }, part) {
  const eager = (part * part * 1.12) / (part + 0.12);
  const way = 1 - (1 - eager) ** 1.75;
  return [x + reach * way + Math.sin(way * turns) * sway * way, y - height * way];
}

function fly(rocket) {
  const { flight } = rocket;
  const startY = rocket.y;
  if (!rocket.isReady) {
    const [nextX, nextY] = getFlightPlace(flight, Math.min((effectTime - flight.start) / (flight.end - flight.start), 1));
    const steps = Math.ceil(Math.max(Math.abs(nextX - rocket.x), Math.abs(nextY - rocket.y))) || 1;
    const startX = rocket.x;
    for (let i = 1; i <= steps && !rocket.isReady; i++) {
      const x = mix(startX, nextX, i / steps);
      const y = mix(startY, nextY, i / steps);
      if (hitsWall(x, y)) rocket.isReady = true;
      else [rocket.x, rocket.y] = [x, y];
    }
    if (rocket.y < startY) {
      rocket.angle += (Math.atan2(rocket.x - startX, startY - rocket.y) - rocket.angle) * 0.25;
    }
    if (effectTime >= flight.end) rocket.isReady = true;
  }

  // Glowing dust and thin smoke stay behind.
  const tailX = rocket.x - Math.sin(rocket.angle) * UNIT;
  const tailY = Math.min(rocket.y - UNIT, HEIGHT - 1);
  const color = (MATERIALS.length + rocket.palette) * COLORS_PER_ROW + (((rocket.phase * 256) | 0) & 255);
  addColor(lightPulses, tailX, Math.max(tailY, 0), FUSE_COLOR, 0.045);
  const stepY = Math.max(startY - rocket.y, 0);
  // Less while it is slow, so it does not gather in one place.
  const speed = stepY / UNIT;
  const dust = randomRound(Math.min(Math.max(speed * 1.7, 0.5), 4));
  for (let i = 0; i < dust; i++) {
    addGlint({ x: tailX + randomSpread() * 0.35 * UNIT, y: Math.min(tailY + (stepY * i) / dust, HEIGHT - 1), speedX: randomSpread() * 5 * UNIT,
      speedY: randomBetween(20, 55) * UNIT, life: randomBetween(0.3, 0.9), trail: 0.16, drag: 3.5, drift: 7 * UNIT,
      size: randomBetween(0.3, 0.55) * UNIT, color: i % 2 === 0 ? FUSE_COLOR : getTableColor(color) });
  }
  flight.smokeless += stepY;
  if (flight.smokeless > SMOKE_SPACING) {
    flight.smokeless = 0;
    addGlint({ x: tailX, y: tailY, speedX: randomSpread() * 6 * UNIT, speedY: 8 * UNIT, life: randomBetween(1.3, 2), trail: 0,
      drag: 2, drift: -5 * UNIT, size: randomBetween(2.6, 3.2) * UNIT, color: SMOKE_COLOR, keep: SMOKE_LOOK });
  }
}

const SMOKE_SPACING = 5 * UNIT;
const SMOKE_COLOR = [30, 31, 37]; // It is only added to what is behind it, so it has to be dark.
const SMOKE_LOOK = -1; // Instead of the brightness in the end: a cloud that grows.

function hitsWall(x, y) {
  for (const [side, height] of [[0, ROCKET_HEIGHT], [-0.7, 0.75 * ROCKET_HEIGHT], [0.7, 0.75 * ROCKET_HEIGHT]]) {
    const cellX = Math.floor(x + side * ROCKET_SIDE);
    const cellY = Math.floor(y - height);
    if (cellX < 0 || cellX >= WIDTH || cellY < topRow) return true;
    if (cellY < HEIGHT && isSolid(cells[cellY * WIDTH + cellX])) return true;
  }
  return false;
}

// --- Bursts ----------------------------------------------------------------

// The shapes. "aim" returns where spark number i of all goes: x and y from -1 to 1, and whether it
// has the second color.
//
//   sparks  How many.
//   radius  How far they go, in units.
//   drag    How quickly they slow down.
//   drift   How fast they sink in the end, in units per second.
//   life    In seconds.
//   trail   How far the trails reach back, in seconds.
const BURSTS = [
  { name: "round", sparks: 120, radius: 52, drag: 3.2, drift: 13, life: 2.3, trail: 0.42, aim: aimRound },
  { name: "ring", sparks: 100, radius: 55, drag: 3.4, drift: 13, life: 2.2, trail: 0.4, aim: aimRing },
  { name: "willow", sparks: 92, radius: 48, drag: 2.3, drift: 27, life: 3.1, trail: 0.95, aim: aimWillow },
  { name: "heart", sparks: 88, radius: 47, drag: 3.6, drift: 11, life: 2.4, trail: 0.34, aim: aimHeart },
  { name: "spiral", sparks: 105, radius: 56, drag: 3.2, drift: 12, life: 2.3, trail: 0.36, aim: aimSpiral },
];
let lastShape = -1;

// A ball seen from the side.
function aimRound(i, count) {
  const depth = 1 - (2 * i + 1) / count;
  const radius = Math.sqrt(1 - depth * depth) * randomBetween(0.93, 1.03);
  const isInner = i % 4 === 0;
  return [Math.cos(i * 2.4) * radius * (isInner ? 0.5 : 1), Math.sin(i * 2.4) * radius * (isInner ? 0.5 : 1), isInner];
}

function aimRing(i, count) {
  const isInner = i % 4 === 0;
  if (isInner) return aimRound(i, count).map((value, part) => (part < 2 ? value * 0.62 : value));
  const angle = (i / count) * Math.PI * 2;
  return [Math.cos(angle), Math.sin(angle) * 0.42, false];
}

function aimWillow(i) {
  const radius = Math.sqrt(randomBetween(0.06, 1));
  return [Math.cos(i * 2.4) * radius, Math.sin(i * 2.4) * radius * 0.85 - 0.22, i % 5 === 0];
}

function aimHeart(i, count) {
  const angle = (i / count) * Math.PI * 2;
  const x = 16 * Math.sin(angle) ** 3;
  const y = 13 * Math.cos(angle) - 5 * Math.cos(2 * angle) - 2 * Math.cos(3 * angle) - Math.cos(4 * angle);
  const scale = i % 4 === 0 ? 0.5 : 1; // A smaller heart inside.
  return [(x / 17) * scale, (-(y + 2) / 17) * scale, i % 4 === 0];
}

function aimSpiral(i, count) {
  const arm = i % 3;
  const part = (i - arm) / count;
  const angle = (arm / 3 + part * 0.72) * Math.PI * 2;
  return [Math.cos(angle) * (0.1 + 0.9 * part), Math.sin(angle) * (0.1 + 0.9 * part), arm === 1];
}

function getTableColor(index) {
  return colorTable.subarray(index * 3, index * 3 + 3);
}

function burst(rocket) {
  const x = Math.min(Math.max(rocket.x + Math.sin(rocket.angle) * ROCKET_HEIGHT * 0.6, 0), WIDTH - 1);
  const y = Math.min(Math.max(rocket.y - Math.cos(rocket.angle) * ROCKET_HEIGHT * 0.6, topRow), HEIGHT - 1);
  // Never the same shape twice in a row.
  lastShape = (lastShape + 1 + ((Math.random() * (BURSTS.length - 1)) | 0)) % BURSTS.length;
  const { name, sparks: count, radius, drag, drift, life, trail, aim } = BURSTS[lastShape];
  const size = radius * randomBetween(0.88, 1.1) * UNIT;
  const canTurn = name === "round" || name === "ring" || name === "spiral";
  const turn = canTurn ? Math.random() * Math.PI * 2 : randomSpread() * 0.12;
  const mirror = canTurn ? randomSide() : 1;
  const row = (MATERIALS.length + rocket.palette) * COLORS_PER_ROW;
  const secondPhase = rocket.phase + randomBetween(0.15, 0.35);

  for (let i = 0; i < count; i++) {
    const [aimX, aimY, isSecond] = aim(i, count);
    const phase = (isSecond ? secondPhase : rocket.phase) + randomSpread() * 0.025 + 1;
    const colorPosition = row + (((phase * COLORS_PER_ROW) | 0) & 255);
    // Some sparks become something else when they end, see the table of reactions.
    const { turnsInto } = ownReactions[SPARK].find(({ chance }) => Math.random() < chance) ?? { turnsInto: EMPTY };
    addGlint({
      x, y,
      speedX: (aimX * mirror * Math.cos(turn) - aimY * Math.sin(turn)) * size * drag,
      speedY: (aimX * mirror * Math.sin(turn) + aimY * Math.cos(turn)) * size * drag,
      life: life * randomBetween(0.7, 1.25), trail, drag, drift: drift * randomBetween(0.8, 1.25) * UNIT,
      size: (isSecond ? 0.8 : 1) * UNIT, color: getTableColor(colorPosition), keep: turnsInto === EMPTY ? 0 : 0.7,
      colorPosition, turnsInto,
    });
  }
  burstLights.push({ x, y, color: getTableColor(row + (((rocket.phase * 256) | 0) & 255)), age: 0 });
  pushLoose(x, y);
}

// A soft push for loose sand and water close by. What stands behind a wall is not reached.
const PUSH_RADIUS = 36 * UNIT;
const PUSH_SPEED = 3.8 * UNIT; // Cells per step.

function pushLoose(centerX, centerY) {
  const reach = Math.ceil(PUSH_RADIUS);
  const middleX = Math.floor(centerX);
  const middleY = Math.floor(centerY);
  for (let y = Math.max(middleY - reach, 0); y <= Math.min(middleY + reach, HEIGHT - 1); y++) {
    for (let x = Math.max(middleX - reach, 0); x <= Math.min(middleX + reach, WIDTH - 1); x++) {
      const index = y * WIDTH + x;
      const id = cells[index];
      if (id === EMPTY || IS_FIXED[id] !== 0 || FLOW[id] < 1) continue; // Lava is too heavy.
      const dx = x - middleX;
      const dy = y - middleY;
      const distance = Math.hypot(dx, dy);
      if (distance >= PUSH_RADIUS || distance === 0 || isBehindWall(middleX, middleY, dx, dy, distance)) continue;
      const push = PUSH_SPEED * (1 - distance / PUSH_RADIUS) * randomBetween(0.6, 1.2);
      velocityX[index] += (dx / distance) * push;
      // Everything jumps up a little, also below the burst, or a pile could not move at all.
      velocityY[index] -= push * (0.5 + 0.4 * Math.max(-dy / distance, 0));
      wake(x, y);
    }
  }
  for (let x = middleX - reach; x <= middleX + reach; x += Math.round(8 * UNIT)) {
    const surface = Math.min(middleY + reach, HEIGHT - 1);
    if (x >= 0 && x < WIDTH && IS_LIQUID[cells[surface * WIDTH + x]] !== 0) addRipple(x, 0.25);
  }
}

function isBehindWall(x, y, dx, dy, distance) {
  for (let i = 1; i < distance; i++) {
    const cellX = x + Math.round((dx * i) / distance);
    const cellY = y + Math.round((dy * i) / distance);
    if (isSolid(cells[cellY * WIDTH + cellX])) return true;
  }
  return false;
}

// All small lights that fly around. Their whole way follows from the values they start with, so
// the shader can draw smooth trails without knowing where they have been, see getGlintPlace().
const MAX_GLINTS = 4000;
const GLINT_VALUES = 16;
const GLINT_SWAY = 0.9 * UNIT;
const NEVER = 1000;
const glintData = new Float32Array(MAX_GLINTS * GLINT_VALUES);
const glintX = new Float32Array(MAX_GLINTS); // Where they are now.
const glintY = new Float32Array(MAX_GLINTS);
const glintColor = new Uint16Array(MAX_GLINTS); // Position in colorTable.
const glintInto = new Uint8Array(MAX_GLINTS); // What it becomes at its end.
const glintIsSpark = new Uint8Array(MAX_GLINTS); // 1 for the sparks of a burst, 2 if they light nothing.
let glintCount = 0;

// Speeds are in cells per second here.
function addGlint({
  x, y, speedX, speedY, life, trail, drag, drift, size, color, keep = 0, colorPosition = -1, turnsInto = EMPTY,
  isHot = true,
}) {
  if (glintCount === MAX_GLINTS) return;
  const i = glintCount++;
  glintData.set([x, y, speedX, speedY, effectTime, life, NEVER, trail, drag, drift, size, Math.random() * 6,
    color[0] / 255, color[1] / 255, color[2] / 255, keep], i * GLINT_VALUES);
  glintX[i] = x;
  glintY[i] = y;
  glintColor[i] = Math.max(colorPosition, 0);
  glintInto[i] = turnsInto;
  glintIsSpark[i] = colorPosition < 0 ? 0 : isHot ? 1 : 2;
}

function removeGlint(i) {
  const last = --glintCount;
  glintData.copyWithin(i * GLINT_VALUES, last * GLINT_VALUES, (last + 1) * GLINT_VALUES);
  for (const array of [glintX, glintY, glintColor, glintInto, glintIsSpark]) array[i] = array[last];
}

// Fast at first, then slower and slower until it only sinks and sways.
const glintPlace = { x: 0, y: 0 };

function getGlintPlace(i, age) {
  const data = i * GLINT_VALUES;
  const drag = glintData[data + 8];
  const way = (1 - Math.exp(-drag * age)) / drag;
  const sway = (GLINT_SWAY * age * age) / (1 + age * age);
  glintPlace.x = glintData[data] + glintData[data + 2] * way + sway * Math.sin(age * 2.2 + glintData[data + 11]);
  glintPlace.y = glintData[data + 1] + glintData[data + 3] * way + glintData[data + 9] * (age - way);
}

function updateGlints() {
  const canLight = rockets.some(({ id }) => id === FIREWORK);
  for (let i = glintCount - 1; i >= 0; i--) {
    const data = i * GLINT_VALUES;
    const age = effectTime - glintData[data + 4];
    const life = glintData[data + 5];
    const last = Math.min(life, glintData[data + 6]);
    if (age > last) {
      if (age > last + glintData[data + 7]) removeGlint(i); // The trail has ended too.
      continue;
    }
    getGlintPlace(i, age);
    if (!moveGlint(i, glintPlace.x, glintPlace.y) || age + 1 / 60 > life) {
      glintData[data + 6] = age;
      if (glintInto[i] !== EMPTY) settleGlint(i);
      continue;
    }
    if (glintIsSpark[i] === 0) continue;
    const x = glintX[i] | 0;
    const y = glintY[i] | 0;
    addLight(lightPulses, x, y, glintColor[i] * 3, 0.0065 * getGlintBrightness(age / life));
    if (canLight && glintIsSpark[i] === 1) touchCell(SPARK, x, y);
  }
}

function getGlintBrightness(part) {
  const fading = Math.min(Math.max((part - 0.45) / 0.55, 0), 1);
  return 1 - fading * fading * (3 - 2 * fading);
}

// Looks at every cell on the way. Returns false if something is in the way.
function moveGlint(i, x, y) {
  const startX = glintX[i];
  const startY = glintY[i];
  const steps = Math.ceil(Math.max(Math.abs(x - startX), Math.abs(y - startY))) || 1;
  for (let part = 1; part <= steps; part++) {
    const nextX = mix(startX, x, part / steps);
    const nextY = mix(startY, y, part / steps);
    const cellX = Math.floor(nextX);
    const cellY = Math.floor(nextY);
    if (!isInside(cellX, cellY)) return false;
    const index = cellY * WIDTH + cellX;
    // The sand that a black hole returns also flies past what is still falling.
    const isBlocked = glintIsSpark[i] === 2 ? isSolid(cells[index]) || grounded[index] !== 0 : cells[index] !== EMPTY;
    if (isBlocked) return false;
    glintX[i] = nextX;
    glintY[i] = nextY;
  }
  return true;
}

// A spark turns into a few grains that fall on with its color.
const SPARK_CELLS = []; // Distances from its middle.
for (let y = -Math.ceil(UNIT); y <= Math.ceil(UNIT); y++) {
  for (let x = -Math.ceil(UNIT); x <= Math.ceil(UNIT); x++) {
    if (x ** 2 + y ** 2 <= (0.95 * UNIT) ** 2) SPARK_CELLS.push([x, y]);
  }
}

function settleGlint(i) {
  if (glintIsSpark[i] === 2) {
    returnGrains(Math.floor(glintX[i]), Math.floor(glintY[i]), glintColor[i]);
    return;
  }
  for (const [wayX, wayY] of SPARK_CELLS) {
    const x = Math.floor(glintX[i]) + wayX;
    const y = Math.floor(glintY[i]) + wayY;
    const index = y * WIDTH + x;
    if (!isInside(x, y) || cells[index] !== EMPTY) continue;
    setCell(x, y, glintInto[i]);
    if (glintInto[i] === SAND) colorIndex[index] = glintColor[i];
    velocityX[index] = randomSpread() * 0.25 * UNIT;
    velocityY[index] = randomBetween(0.1, 0.5) * UNIT;
  }
}

// The light of a burst on everything around it, see BURST_LIGHT. It swells and fades softly.
const MAX_BURST_LIGHTS = 4;
const BURST_LIGHT_TIME = 1; // Seconds.
const BURST_LIGHT_RADIUS = 120 * UNIT;
const burstLights = []; // { x, y, color, age, strength }

function getBurstStrength({ age, strength = 1 }) {
  const part = Math.min(age / 0.12, 1);
  return strength * part * part * (3 - 2 * part) * Math.max(1 - age / BURST_LIGHT_TIME, 0) ** 2;
}

function updateBurstLights() {
  for (let i = burstLights.length - 1; i >= 0; i--) {
    const burstLight = burstLights[i];
    burstLight.age += 1 / 60;
    // In a few places around it, or it would look like a square.
    for (let j = 0; j < 30; j++) {
      const x = burstLight.x + Math.cos(j * 2.4) * Math.sqrt(j) * 4.4 * UNIT;
      const y = burstLight.y + Math.sin(j * 2.4) * Math.sqrt(j) * 4.4 * UNIT;
      if (isInside(x, y)) addColor(lightPulses, x, y, burstLight.color, 0.04 * getBurstStrength(burstLight));
    }
    if (burstLight.age >= BURST_LIGHT_TIME) burstLights.splice(i, 1);
  }
  while (burstLights.length > MAX_BURST_LIGHTS) burstLights.shift();
}

// --- Forces ----------------------------------------------------------------

// Tools that move loose materials instead of drawing them. They reach a circle around the cursor.
// Walls and wood stay where they are, and what is behind them is not reached.
//
//   colors  Two colors for the icon.
//   icon    Its shape, like in MATERIALS.
//   update  Called once per step while it works.
//   getFlow Speed for puffs and rockets at one place, in cells per step. Stored in "flow".
//   end     Called once after the button was released. Without it, the force fades out slowly.
//   look    What is drawn around the cursor, see FORCE_LIGHT.
const FORCES = [
  {
    name: "Wind", colors: [[190, 240, 255], [96, 170, 235]], update: blow, getFlow: getWind,
    icon: "M2 7.2H13.2A2 2 0 1 0 11.3 4.6H9.4A3.8 3.8 0 1 1 13.2 9.1H2ZM2 11.1H18.4A3.6 3.6 0 1 1 14.9 15.6H16.8A1.7 1.7 0 1 0 18.4 13H2ZM2 15H9.6A3.2 3.2 0 1 1 6.5 19H8.4A1.3 1.3 0 1 0 9.6 16.9H2Z",
  },
  {
    name: "Vortex", colors: [[110, 255, 214], [150, 110, 255]], update: swirl, getFlow: getSwirl, end: fling, look: 1,
    icon: "M12 2A10 10 0 0 1 22 12H19.8A7.8 7.8 0 0 0 12 4.2ZM22 12A8 8 0 0 1 14 20V17.8A5.8 5.8 0 0 0 19.8 12ZM14 20A8 8 0 0 1 6 12H8.2A5.8 5.8 0 0 0 14 17.8ZM6 12A6 6 0 0 1 12 6V8.2A3.8 3.8 0 0 0 8.2 12ZM12 6A5 5 0 0 1 17 11H14.8A2.8 2.8 0 0 0 12 8.2ZM17 11A3.6 3.6 0 0 1 13.4 14.6V12.4A1.4 1.4 0 0 0 14.8 11ZM2.6 9.5A1.3 1.3 0 1 0 2.61 9.5ZM5.6 18.6A1.3 1.3 0 1 0 5.61 18.6Z",
  },
  {
    name: "Black hole", colors: [[255, 190, 110], [255, 84, 170]], update: devour, getFlow: getPull, look: 2,
    icon: "M12 5.8A6.2 6.2 0 1 0 12.01 5.8ZM12 7.8A4.2 4.2 0 1 1 11.99 7.8ZM12 1A11 11 0 0 1 23 12C21.8 7.4 17.6 3.6 12 3.2ZM12 23A11 11 0 0 1 1 12C2.2 16.6 6.4 20.4 12 20.8Z",
  },
];

// The brush sets how far they reach, but even the smallest one is useful.
const brushLimit = Number(document.getElementById("brush-size").max) * UNIT;
const MAX_REACH = Math.ceil(getReach(brushLimit));
const HELD = 2; // Value in "moved": a force carries it, so it can react but does not fall.

function getReach(size) {
  return 14 * UNIT + size * 0.5;
}

// All cells of the largest circle, ring by ring from the center outward and clockwise in every
// ring. Calculated once.
const ringStart = new Int32Array(MAX_REACH + 2); // The first cell of each ring.
const areaX = new Int16Array(4 * (MAX_REACH + 1) ** 2); // Distance from the center.
const areaY = new Int16Array(areaX.length);
const areaDirX = new Float32Array(areaX.length); // The same with a length of 1.
const areaDirY = new Float32Array(areaX.length);
const areaRing = new Int16Array(areaX.length);
const areaInner = new Int32Array(areaX.length); // The next cell on the way to the center.
const areaCell = new Int32Array(areaX.length); // Its index in the grid right now, or -1.
const areaAt = new Int32Array((2 * MAX_REACH + 1) ** 2).fill(-1); // Position in this list.
const sightOrder = []; // Every cell comes after the next one on its way to the center.
prepareArea();

function getAreaIndex(dx, dy) {
  if (Math.abs(dx) > MAX_REACH || Math.abs(dy) > MAX_REACH) return -1;
  return areaAt[(dy + MAX_REACH) * (2 * MAX_REACH + 1) + dx + MAX_REACH];
}

function prepareArea() {
  const rings = Array.from({ length: MAX_REACH + 1 }, () => []);
  for (let y = -MAX_REACH; y <= MAX_REACH; y++) {
    for (let x = -MAX_REACH; x <= MAX_REACH; x++) {
      const ring = Math.floor(Math.hypot(x, y));
      if (ring <= MAX_REACH) rings[ring].push({ x, y, angle: Math.atan2(y, x) });
    }
  }
  let count = 0;
  rings.forEach((ring, radius) => {
    ringStart[radius] = count;
    for (const { x, y } of ring.sort((a, b) => a.angle - b.angle)) {
      areaX[count] = x;
      areaY[count] = y;
      areaRing[count] = radius;
      areaDirX[count] = x / (Math.hypot(x, y) || 1);
      areaDirY[count] = y / (Math.hypot(x, y) || 1);
      areaAt[(y + MAX_REACH) * (2 * MAX_REACH + 1) + x + MAX_REACH] = count++;
    }
  });
  ringStart[MAX_REACH + 1] = count;
  const getSteps = (i) => Math.max(Math.abs(areaX[i]), Math.abs(areaY[i]));
  for (let i = 0; i < count; i++) {
    const steps = getSteps(i);
    const part = steps > 0 ? (steps - 1) / steps : 0;
    areaInner[i] = getAreaIndex(Math.round(areaX[i] * part), Math.round(areaY[i] * part));
    (sightOrder[steps] ??= []).push(i);
  }
}

// The force that works right now, or fades out after the button was released.
let force = null;
let selectedForce = null; // An entry of FORCES, or null while a material is selected.
let wave = null; // { x, y, radius, color, age } of the ring of light after a black hole has closed.
let forceGlow = 0; // Above 0 while things may still fly around, see isFlying().
const FORCE_GLOW_TIME = 90; // Steps.
const WAVE_TIME = 0.9; // Seconds.

function startForce(kind, { x, y }) {
  finishForce();
  force = {
    kind, x, y, oldX: x, oldY: y, radius: 1, strength: 0, isHeld: true, hasEnded: false,
    dragX: 0, dragY: 0, windX: 0, windY: 0, // Wind only, in cells per step.
    turns: new Float32Array(MAX_REACH + 1), // Part of a cell by which each ring still has to turn.
    // Black holes only. "feeding" is 1 while they swallow a lot.
    swallowed: 0, feeding: 0, colors: [], tint: [255, 190, 140],
    streaks: Array.from({ length: STREAKS }, () => [255, 190, 140]),
  };
}

function releaseForce() {
  if (force !== null) force.isHeld = false;
}

function finishForce() {
  if (force !== null && force.swallowed > 0) giveBack(force);
  force = null;
}

// Runs at the start of every step.
function updateForce() {
  if (forceGlow > 0) forceGlow--;
  if (wave !== null) {
    wave.age += 1 / 60;
    if (wave.age >= WAVE_TIME) wave = null;
  }
  if (force === null) return;
  const { kind } = force;
  if (!force.isHeld && !force.hasEnded) {
    force.hasEnded = true;
    if (kind.end) kind.end(force);
  }
  // It swells and fades softly.
  force.strength += force.isHeld ? (1 - force.strength) * 0.07 : -1 / 20;
  if (force.strength <= 0) {
    finishForce();
    return;
  }
  if (!force.isHeld && kind.end) return; // It moves nothing any more, only its light fades.
  force.oldX = force.x;
  force.oldY = force.y;
  if (force.isHeld && cursor !== null) followCursor(force);
  forceGlow = FORCE_GLOW_TIME;
  force.radius = Math.min(Math.round(getReach(brushSize)), MAX_REACH);
  kind.update(force);
}

// Wind is always at the cursor. The others are heavier and glide after it, so what they carry
// can keep up.
function followCursor(force) {
  const wayX = Math.min(Math.max(cursor.x, 0), WIDTH - 1) - force.x;
  const wayY = Math.min(Math.max(cursor.y, topRow), HEIGHT - 1) - force.y;
  const distance = Math.hypot(wayX, wayY);
  const step = force.kind.update === blow ? distance : Math.min(distance * 0.2, 1.6 * UNIT);
  if (distance === 0) return;
  force.x += (wayX / distance) * step;
  force.y += (wayY / distance) * step;
}

// Finds out which cells can be reached. Returns how many rings are complete, with nothing solid
// and no edge in the way.
function surveyArea({ x, y, radius }) {
  const centerX = Math.floor(x);
  const centerY = Math.floor(y);
  const count = ringStart[radius];
  let i = 0;
  for (; i < count; i++) {
    const cellX = centerX + areaX[i];
    const cellY = centerY + areaY[i];
    const index = cellY * WIDTH + cellX;
    if (!isInside(cellX, cellY) || isSolid(cells[index])) break;
    areaCell[i] = index;
  }
  if (i === count) return radius;
  const complete = areaRing[i];

  // Along the way from the center outward, everything behind something solid is out of reach.
  for (let steps = 0; steps <= radius; steps++) {
    for (const i of sightOrder[steps]) {
      if (i >= count) continue;
      const cellX = centerX + areaX[i];
      const cellY = centerY + areaY[i];
      const index = cellY * WIDTH + cellX;
      const inner = areaInner[i];
      areaCell[i] = isInside(cellX, cellY) && !isSolid(cells[index]) &&
        (i === 0 || (areaCell[inner] >= 0 && isLinked(areaCell[inner], index))) ? index : -1;
    }
  }
  return complete;
}

// True if there is nothing solid between two cells that are close to each other.
function isLinked(from, to) {
  const wayX = (to % WIDTH) - (from % WIDTH);
  const wayY = Math.floor(to / WIDTH) - Math.floor(from / WIDTH);
  if (Math.abs(wayX) > 1 || Math.abs(wayY) > 1) {
    const middle = from + Math.round(wayX / 2) + Math.round(wayY / 2) * WIDTH;
    return !isSolid(cells[middle]) && (Math.abs(wayX) > 2 || Math.abs(wayY) > 2 || isLinked(from, middle)) && isLinked(middle, to);
  }
  return wayX === 0 || wayY === 0 || !isSolid(cells[from + wayX]) || !isSolid(cells[from + wayY * WIDTH]);
}

// Like wake(), for an index in the grid.
function wakeCell(index) {
  const y = (index / WIDTH) | 0;
  wake(index - y * WIDTH, y);
}

// From 0 to 1, soft at both ends.
function ease(value) {
  const part = Math.min(Math.max(value, 0), 1);
  return part * part * (3 - 2 * part);
}

// Moves a particle into an empty cell.
function carry(from, to) {
  cells[to] = cells[from];
  colorIndex[to] = colorIndex[from];
  heat[to] = heat[from];
  velocityX[to] = velocityX[from];
  velocityY[to] = velocityY[from];
  moved[to] = moved[from];
  grounded[to] = 0;
  cells[from] = EMPTY;
  heat[from] = 0;
  velocityX[from] = 0;
  velocityY[from] = 0;
  moved[from] = 0;
  grounded[from] = 0;
  wakeCell(from);
  wakeCell(to);
}

// True if there is something above and below, so it neither falls nor needs any other rule.
function isCovered(index) {
  return cells[index - WIDTH] !== EMPTY && cells[index + WIDTH] !== EMPTY;
}

// --- Wind

const WIND_SPEED = 6 * UNIT; // At most.
const flow = { x: 0, y: 0 };

function getWindStrength(part) {
  return (1 - part * part) ** 2;
}

function getWind({ windX, windY }, part) {
  flow.x = windX * getWindStrength(part) * 0.5;
  flow.y = windY * getWindStrength(part) * 0.5;
}

function blow(force) {
  // Follows the speed of the hand with a little delay.
  const speed = Math.hypot(force.dragX, force.dragY);
  const limit = speed > WIND_SPEED ? WIND_SPEED / speed : 1;
  force.windX += (force.dragX * limit - force.windX) * 0.2;
  force.windY += (force.dragY * limit - force.windY) * 0.2;
  force.dragX = 0;
  force.dragY = 0;
  const { windX, windY, radius } = force;
  const wind = Math.hypot(windX, windY);
  if (wind < 0.1 * UNIT) return;

  // In several places if it has moved far, so fast drags leave no gaps.
  const { oldX, oldY, x, y } = force;
  const places = Math.min(Math.ceil(Math.hypot(x - oldX, y - oldY) / (radius * 0.6)) || 1, 6);
  for (let i = 1; i <= places; i++) {
    force.x = mix(oldX, x, i / places);
    force.y = mix(oldY, y, i / places);
    surveyArea(force);
    blowArea(force, wind);
  }
  raiseDrops(force);
  pushGuests(force);

  // A few thin streaks show where it blows.
  const i = (Math.random() * ringStart[Math.ceil(radius * 0.75)]) | 0;
  if (areaCell[i] < 0 || cells[areaCell[i]] !== EMPTY || Math.random() > (wind / WIND_SPEED) * 0.7) return;
  addGlint({
    x: Math.floor(x) + areaX[i], y: Math.floor(y) + areaY[i], speedX: windX * 45, speedY: windY * 45,
    life: randomBetween(0.35, 0.7), trail: 0.14, drag: 2.5, drift: 0, size: 0.4 * UNIT, color: BREEZE_COLOR,
  });
}

function blowArea({ windX, windY, radius }, wind) {
  const aheadX = Math.abs(windX) > wind * 0.4 ? Math.sign(windX) : 0;
  const ahead = aheadX + (Math.abs(windY) > wind * 0.4 ? Math.sign(windY) : 0) * WIDTH;
  for (let ring = 0; ring < radius; ring++) {
    const strength = getWindStrength(ring / radius);
    if (strength * wind < 0.2 * UNIT) break; // Too weak to lift anything.
    for (let i = ringStart[ring]; i < ringStart[ring + 1]; i++) {
      const index = areaCell[i];
      if (index < 0) continue;
      const id = cells[index];
      if (id === EMPTY) continue;
      // It only gets hold of what lies open.
      const x = index % WIDTH;
      const isOpen = cells[index - WIDTH] === EMPTY ||
        (x + aheadX >= 0 && x + aheadX < WIDTH && cells[index + ahead] === EMPTY);
      if (!isOpen) continue;
      const gust = strength * randomBetween(0.6, 1.3);
      if (grounded[index] !== 0) {
        if (IS_LIQUID[id] !== 0) {
          const chance = (0.02 * strength * wind) / WIND_SPEED;
          if (Math.random() < chance * Math.sqrt(FLOW[id])) throwDrop(index, windX, windY, strength);
          continue;
        }
        // Grains lie side by side, so they first have to jump up before they can fly away.
        if (Math.random() > strength * 0.7) continue;
        const jump = gust * randomBetween(0.3, 1);
        velocityX[index] = windX * jump * 0.4;
        velocityY[index] = Math.min(windY * gust, 0) - wind * jump;
        wakeCell(index);
        continue;
      }
      // What flies already is carried along. Drops stay together, because all their cells do the same.
      const push = IS_LIQUID[id] !== 0 ? strength : gust;
      velocityX[index] += (windX * push - velocityX[index]) * (IS_LIQUID[id] !== 0 ? 0.06 : 0.2);
      velocityY[index] += windY * push * 0.2 - GRAVITY * push * 0.7;
      velocityY[index] = Math.max(velocityY[index], -WIND_SPEED);
      wakeCell(index);
    }
  }
}

// Liquids are heavy, so they come off in whole drops. Single cells would be too small to be seen.
function throwDrop(index, windX, windY, strength) {
  const id = cells[index];
  const x = index % WIDTH;
  const y = Math.floor(index / WIDTH);
  if (isCrust(id, index)) return;
  const radius = randomBetween(1.2, 2.4) * UNIT;
  const rise = Math.ceil(2 * radius) + 1;
  const jump = strength * randomBetween(0.3, 0.6);
  const speedX = windX * strength * 0.4;
  const speedY = Math.max(windY * strength, -WIND_SPEED / 2) - Math.hypot(windX, windY) * jump;
  for (let wayY = 0; wayY <= 2 * radius; wayY++) {
    const width = Math.sqrt(Math.max(radius ** 2 - (wayY - radius) ** 2, 0));
    for (let cellX = Math.ceil(x - width); cellX <= x + width; cellX++) {
      const fromY = y + wayY;
      const toY = fromY - rise;
      if (!isInside(cellX, fromY) || !isInside(cellX, toY)) continue;
      const from = fromY * WIDTH + cellX;
      const to = toY * WIDTH + cellX;
      if (cells[from] !== id || cells[to] !== EMPTY || isWallBetween(x, y, cellX, toY)) continue;
      carry(from, to);
      velocityX[to] = speedX;
      velocityY[to] = Math.min(speedY, 0);
    }
  }
  addRipple(x, 0.3);
}

// Moves the drops that rise. The usual rules begin with the lowest cells, which would push against
// the ones above them and break up the drop. Here, those in front move first.
function raiseDrops({ x, y, radius, windX }) {
  const reach = radius + Math.ceil(20 * UNIT);
  const left = Math.max(Math.floor(x) - reach, 0);
  const right = Math.min(Math.floor(x) + reach, WIDTH - 1);
  const bottom = Math.min(Math.floor(y) + reach, HEIGHT - 1);
  const rounding = (stepCount * 0.618) % 1; // The same for all cells of a drop.
  for (let cellY = Math.max(Math.floor(y) - reach, topRow); cellY <= bottom; cellY++) {
    for (let i = 0; i <= right - left; i++) {
      const cellX = windX > 0 ? right - i : left + i;
      const from = cellY * WIDTH + cellX;
      if (IS_LIQUID[cells[from]] === 0 || grounded[from] !== 0 || moved[from] !== 0 || velocityY[from] >= 0) continue;
      const wayX = Math.floor(velocityX[from] + rounding);
      const wayY = Math.floor(velocityY[from] + rounding);
      const steps = Math.max(Math.abs(wayX), Math.abs(wayY));
      let to = from;
      for (let step = 1; step <= steps; step++) {
        const nextX = cellX + Math.round((wayX * step) / steps);
        const nextY = cellY + Math.round((wayY * step) / steps);
        const next = nextY * WIDTH + nextX;
        if (!isInside(nextX, nextY) || cells[next] !== EMPTY || !isLinked(to, next)) break;
        to = next;
      }
      if (to !== from) carry(from, to);
      velocityY[to] += GRAVITY;
      moved[to] = HELD;
      wakeCell(to);
    }
  }
}

const BREEZE_COLOR = [120, 150, 170];

// --- Vortex

const SWIRL_SPEED = 2.1 * UNIT; // Cells per step, at most.
const SWIRL_TURN = 0.115; // Radians per step, at most. This is a little more than one turn per second.

function getGrip(part) {
  return 1 - ease((part - 0.55) / 0.45);
}

function getSwirlSpeed({ radius, strength }, part) {
  return Math.min(SWIRL_SPEED, part * radius * SWIRL_TURN) * getGrip(part) * strength;
}

function getSwirl(force, part, directionX, directionY) {
  const speed = getSwirlSpeed(force, part);
  const inward = speed * 0.25;
  flow.x = -directionY * speed - directionX * inward;
  flow.y = directionX * speed - directionY * inward;
}

const ringId = new Uint8Array(8 * MAX_REACH + 8); // One ring while it turns.
const ringColor = new Uint16Array(ringId.length);
const ringHeat = new Float32Array(ringId.length);

function swirl(force) {
  const { radius, strength, turns } = force;
  const complete = surveyArea(force);
  // Ring by ring, the inner ones faster. This winds everything up into a spiral.
  for (let ring = 1; ring < radius; ring++) {
    const speed = getSwirlSpeed(force, ring / radius);
    if (speed < 0.05) continue;
    turns[ring] += speed;
    const steps = Math.floor(turns[ring]);
    turns[ring] -= steps;
    const hold = ease((getGrip(ring / radius) * strength - 0.03) / 0.25);
    if (ring < complete) turnRing(ring, steps, speed, hold);
    else turnParts(ring, steps, speed, hold);
  }
  // It draws things in, fast at its edge and slower and slower further in.
  for (let i = ringStart[Math.ceil(radius * 0.2)]; i < ringStart[radius]; i++) {
    const index = areaCell[i];
    if (index < 0 || moved[index] !== HELD) continue;
    const inner = areaCell[areaInner[i]];
    if (inner < 0 || cells[inner] !== EMPTY) continue;
    if (Math.random() < 0.9 * (areaRing[i] / radius - 0.2) ** 1.5 * strength) carry(index, inner);
  }
  pushGuests(force);
  if (isInside(Math.floor(force.x), Math.floor(force.y))) {
    addColor(lightPulses, force.x, force.y, force.kind.colors[0], 0.03 * strength);
  }
}

// Gives a particle the speed of its ring. Where the force is weak, some of them fall out.
function spin(i, index, speed, hold) {
  velocityX[index] = -areaDirY[i] * speed;
  velocityY[index] = areaDirX[i] * speed;
  grounded[index] = 0;
  moved[index] = hold >= 1 || isCovered(index) || Math.random() < hold ? HELD : 0;
  wakeCell(index);
}

// Turns a whole ring by some cells. Everything only changes places, so nothing can get lost, and
// it also works when there is no empty cell at all.
function turnRing(ring, steps, speed, hold) {
  const start = ringStart[ring];
  const length = ringStart[ring + 1] - start;
  if (steps === 0) {
    for (let i = start; i < start + length; i++) {
      if (cells[areaCell[i]] !== EMPTY) spin(i, areaCell[i], speed, hold);
    }
    return;
  }
  let isEmpty = true;
  for (let i = 0; i < length; i++) {
    const index = areaCell[start + i];
    ringId[i] = cells[index];
    ringColor[i] = colorIndex[index];
    ringHeat[i] = heat[index];
    if (ringId[i] !== EMPTY) isEmpty = false;
  }
  if (isEmpty) return;
  for (let i = 0; i < length; i++) {
    const to = start + ((i + steps) % length);
    const index = areaCell[to];
    cells[index] = ringId[i];
    colorIndex[index] = ringColor[i];
    heat[index] = ringHeat[i];
    if (ringId[i] !== EMPTY) {
      spin(to, index, speed, hold);
      continue;
    }
    velocityX[index] = 0;
    velocityY[index] = 0;
    grounded[index] = 0;
    moved[index] = 0;
    wakeCell(index);
  }
}

// The same if something is in the way: particles only go on where the next cells are empty. What
// cannot go on falls.
function turnParts(ring, steps, speed, hold) {
  const start = ringStart[ring];
  const length = ringStart[ring + 1] - start;
  const at = (i) => areaCell[start + (i % length)];
  let first = 0; // Begin behind an obstacle, so whatever is in front moves first.
  while (first < length && at(first) >= 0) first++;
  for (let i = first + length - 1; i >= first; i--) {
    const from = at(i);
    if (from < 0 || cells[from] === EMPTY || moved[from] !== 0) continue;
    let to = i;
    while (to < i + steps) {
      const next = at(to + 1);
      if (next < 0 || cells[next] !== EMPTY || !isLinked(at(to), next)) break;
      to++;
    }
    if (to === i && steps > 0) continue;
    if (to !== i) carry(from, at(to));
    spin(start + (to % length), at(to), speed, hold);
  }
}

// Lets everything go. It flies on and outward a little.
function fling(force) {
  if (force.strength < 0.1) return;
  surveyArea(force);
  for (let ring = 1; ring < force.radius; ring++) {
    const speed = 1.7 * UNIT * getGrip(ring / force.radius) * force.strength;
    for (let i = ringStart[ring]; i < ringStart[ring + 1]; i++) {
      const index = areaCell[i];
      if (index < 0 || cells[index] === EMPTY || grounded[index] !== 0) continue;
      const push = speed * randomBetween(0.5, 1.3);
      velocityX[index] = velocityX[index] * 0.7 + areaDirX[i] * push;
      velocityY[index] = velocityY[index] * 0.7 + areaDirY[i] * push - 0.3 * UNIT;
      wakeCell(index);
    }
  }
}

// --- Black hole

const PULL_SPEED = 2.4 * UNIT; // Cells per step at its edge.
const CORE = 0.17; // Radius of the black center, as a part of its reach.
const RETURNED = 0.5; // Part of the swallowed sand that comes back, at most.
const MAX_RETURNED = 260; // Sparks.
const MAX_REMEMBERED = 240; // Colors of swallowed sand.
const STREAKS = 6; // Colors of the streaks around it.

function getPullSpeed(part) {
  return PULL_SPEED * ease((1 - part) / 0.8);
}

function getPull({ strength }, part, directionX, directionY) {
  const speed = getPullSpeed(part) * strength;
  flow.x = -directionX * speed - directionY * speed * 0.6;
  flow.y = -directionY * speed + directionX * speed * 0.6;
}

function devour(force) {
  const { radius, strength } = force;
  const complete = surveyArea(force);
  const core = Math.max(Math.round(radius * CORE * strength), 1);
  force.feeding *= 0.94;
  // From the inside out, so there is always room for the next ones.
  for (let ring = 0; ring < radius; ring++) {
    const start = ringStart[ring];
    const length = ringStart[ring + 1] - start;
    const speed = getPullSpeed(ring / radius) * strength;
    const hold = ease((speed / PULL_SPEED - 0.03) / 0.15);
    for (let i = start + length - 1; i >= start; i--) {
      const index = areaCell[i];
      if (index < 0 || cells[index] === EMPTY) continue;
      if (ring < core) {
        swallow(force, index);
        continue;
      }
      const beside = i === start + length - 1 ? start : i + 1;
      const isEnclosed = cells[areaCell[areaInner[i]]] !== EMPTY &&
        (areaCell[beside] < 0 || cells[areaCell[beside]] !== EMPTY);
      if (isEnclosed && isCovered(index)) {
        moved[index] = HELD; // Deep inside of something. It can stay asleep.
        continue;
      }
      let to = i;
      for (let steps = isEnclosed ? 0 : randomRound(speed); steps > 0; steps--) {
        const inner = areaInner[to];
        if (cells[areaCell[inner]] !== EMPTY) break;
        to = inner;
      }
      // On the way in, it turns around the center.
      const first = ringStart[areaRing[to]];
      const last = ringStart[areaRing[to] + 1] - 1;
      for (let steps = isEnclosed ? 0 : randomRound(speed * 0.6); steps > 0; steps--) {
        const next = to === last ? first : to + 1;
        if (areaCell[next] < 0 || cells[areaCell[next]] !== EMPTY) break;
        if (areaRing[to] >= complete && !isLinked(areaCell[to], areaCell[next])) break;
        to = next;
      }
      if (to === i) {
        // No room yet. Where the force is strong, it waits there instead of falling.
        wakeCell(index);
        if (hold < 1 && Math.random() >= hold) continue;
        moved[index] = HELD;
        velocityX[index] = 0;
        velocityY[index] = 0;
        continue;
      }
      const target = areaCell[to];
      carry(index, target);
      velocityX[target] = (-areaDirX[to] - areaDirY[to] * 0.6) * speed;
      velocityY[target] = (-areaDirY[to] + areaDirX[to] * 0.6) * speed;
      moved[target] = Math.random() < hold ? HELD : 0;
    }
  }
  pushGuests(force);
  for (let i = puffCount - 1; i >= 0; i--) {
    if (Math.hypot(puffX[i] - force.x, puffY[i] - force.y) < core) removePuff(i);
  }
  if (isInside(Math.floor(force.x), Math.floor(force.y))) {
    addColor(lightPulses, force.x, force.y, force.tint, (0.02 + 0.03 * force.feeding) * strength);
  }
}

// Removes a particle for good. Only the colors of some of the sand are remembered.
function swallow(force, index) {
  force.feeding = Math.min(force.feeding + 0.02 / UNIT_AREA, 1);
  if (Math.random() < 0.02) force.streaks[(Math.random() * STREAKS) | 0] = getTableColor(colorIndex[index]);
  if (cells[index] === SAND) {
    force.swallowed++;
    const { colors, swallowed, tint } = force;
    if (colors.length < MAX_REMEMBERED) colors.push(colorIndex[index]);
    else if (Math.random() < MAX_REMEMBERED / swallowed) colors[(Math.random() * MAX_REMEMBERED) | 0] = colorIndex[index];
    const color = getTableColor(colorIndex[index]);
    for (let i = 0; i < 3; i++) tint[i] += (color[i] - tint[i]) * 0.004; // The ring takes on its color.
  }
  removeCell(index % WIDTH, Math.floor(index / WIDTH));
}


// The hole has closed. A part of the sand flies out again. Each spark becomes a few grains.
function giveBack({ x, y, swallowed, colors, tint }) {
  const count = Math.min(Math.floor((swallowed * RETURNED) / SPARK_CELLS.length), MAX_RETURNED);
  const size = mix(18, 46, Math.sqrt(count / MAX_RETURNED)) * UNIT;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4 + randomSpread() * 0.2;
    const distance = size * Math.sqrt(randomBetween(0.05, 1));
    const colorPosition = colors[(Math.random() * colors.length) | 0];
    addGlint({
      x, y, speedX: Math.cos(angle) * distance * 2.6, speedY: (Math.sin(angle) * 0.9 - 0.2) * distance * 2.6,
      life: randomBetween(0.9, 1.7), trail: 0.18, drag: 2.6, drift: randomBetween(16, 26) * UNIT, size: UNIT,
      color: getTableColor(colorPosition), keep: 0.7, colorPosition, turnsInto: SAND, isHot: false,
    });
  }
  if (count === 0) return;
  if (isInside(Math.floor(x), Math.floor(y))) pushLoose(x, y);
  // Not more often than fireworks, so quick clicks do not flicker.
  if (effectTime - lastBurst < BURST_GAP) return;
  lastBurst = effectTime;
  burstLights.push({ x, y, color: tint, age: 0, strength: 0.5 });
  wave = { x, y, radius: size * 1.7, color: tint, age: 0 };
}

// Puts all grains of a spark into the nearest empty cells.
function returnGrains(centerX, centerY, color) {
  let count = SPARK_CELLS.length;
  for (let i = 0; i < ringStart[Math.ceil(8 * UNIT)] && count > 0; i++) {
    const x = centerX + areaX[i];
    const y = centerY + areaY[i];
    if (!isInside(x, y) || cells[y * WIDTH + x] !== EMPTY || isWallBetween(centerX, centerY, x, y)) continue;
    setCell(x, y, SAND);
    colorIndex[y * WIDTH + x] = color;
    velocityX[y * WIDTH + x] = randomSpread() * 0.25 * UNIT;
    velocityY[y * WIDTH + x] = randomBetween(0.1, 0.5) * UNIT;
    count--;
  }
}

// --- Puffs and rockets

function pushGuests(force) {
  const { x, y, radius, kind } = force;
  const centerX = Math.floor(x);
  const centerY = Math.floor(y);
  // Returns false if this place is not reached.
  const findFlow = (guestX, guestY) => {
    const i = getAreaIndex(Math.floor(guestX) - centerX, Math.floor(guestY) - centerY);
    if (i < 0 || i >= ringStart[radius] || areaCell[i] < 0) return false;
    kind.getFlow(force, Math.hypot(areaX[i], areaY[i]) / radius, areaDirX[i], areaDirY[i]);
    return true;
  };
  for (let i = 0; i < puffCount; i++) {
    if (!findFlow(puffX[i], puffY[i])) continue;
    const speedX = mix(puffSpeedX[i], flow.x, 0.3);
    const speedY = mix(puffSpeedY[i], flow.y, 0.3);
    const x = Math.floor(puffX[i] + speedX);
    const y = Math.floor(puffY[i] + speedY);
    // It is never pushed through something or out of the picture.
    const isFree = isInside(x, y) && !isWallBetween(Math.floor(puffX[i]), Math.floor(puffY[i]), x, y);
    puffSpeedX[i] = isFree ? speedX : 0;
    puffSpeedY[i] = isFree ? speedY : 0;
  }
  // Rockets are only pushed gently, and never swallowed.
  for (const rocket of rockets) {
    if (rocket.flight !== null || rocket.id === LIT_FIREWORK) continue;
    if (!findFlow(rocket.x, rocket.y - ROCKET_HEIGHT / 2)) continue;
    const push = Math.min(Math.max(flow.x / UNIT, -1), 1);
    rocket.speedX = Math.min(Math.max(rocket.speedX + push * 0.07 * UNIT, -0.5 * UNIT), 0.5 * UNIT);
    rocket.spin += push * 0.004;
  }
}

function isWallBetween(x1, y1, x2, y2) {
  const distance = Math.hypot(x2 - x1, y2 - y1);
  return isSolid(cells[y2 * WIDTH + x2]) || isBehindWall(x1, y1, x2 - x1, y2 - y1, distance);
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
    const y = firstVisibleRow + 3 * UNIT;
    sprayLine(SAND, AUTO_STREAM_SIZE, x, y, x, y, AUTO_STREAM_FLOW, phase);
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
  const row = Math.floor(mix(firstVisibleRow, HEIGHT, 0.14));
  let count = 0;
  for (let index = row * WIDTH; index < (row + 1) * WIDTH; index++) {
    if (grounded[index] !== 0 && velocityY[index] < UNIT) count++;
  }
  if (count < 8 * UNIT) return false;

  let filled = 0;
  const start = firstVisibleRow * WIDTH;
  for (let index = start; index < CELL_COUNT; index++) if (cells[index] !== EMPTY) filled++;
  return filled > (CELL_COUNT - start) * 0.5;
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
      if (y === topRow || IS_FIXED[cells[from]] !== 0) {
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
const stemLight = new Float32Array(lightSize); // Light of all vines, always up to date.
const light = new Float32Array(lightSize); // Follows both with a delay.
const lightCore = new Float32Array(lightSize); // Slightly blurred.
const lightHalo = new Float32Array(lightSize); // Strongly blurred.
const lightSpare = new Float32Array(lightSize);

function getLightCell(x, y) {
  return ((((y / LIGHT_SCALE) | 0) + LIGHT_MARGIN) * lightWidth +
    ((x / LIGHT_SCALE) | 0) + LIGHT_MARGIN) * 3;
}

// The rows above it are not in use and dark. The margin is taken from them.
function getFirstLightRow() {
  return Math.floor(topRow / LIGHT_SCALE);
}

function addLight(target, x, y, color, amount) {
  const index = getLightCell(x, y);
  target[index] += colorTable[color] * amount;
  target[index + 1] += colorTable[color + 1] * amount;
  target[index + 2] += colorTable[color + 2] * amount;
}

function addColor(target, x, y, [red, green, blue], amount) {
  const index = getLightCell(x, y);
  target[index] += red * amount;
  target[index + 1] += green * amount;
  target[index + 2] += blue * amount;
}

const seedsOfChunk = new Map(); // Seeds are drawn a little larger than a cell.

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

  for (let chunkY = topRow >> CHUNK_SHIFT; chunkY < CHUNKS_Y; chunkY++) {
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
  for (let chunkY = topRow >> CHUNK_SHIFT; chunkY < CHUNKS_Y; chunkY++) {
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
  seedsOfChunk.delete(chunk);

  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const index = y * WIDTH + x;
      const id = cells[index];
      const oldAlpha = pixels[index] >>> 24;
      if (IS_GLOWING[id] !== 0) {
        if (id === SEED) {
          if (!seedsOfChunk.has(chunk)) seedsOfChunk.set(chunk, []);
          seedsOfChunk.get(chunk).push(index);
        }
        if (oldAlpha < STONE) isReshaped = true;
        if (isSolidMark(oldAlpha)) restoned[chunk] = 1;
        const isMoving = velocityY[index] > FALLING_SPEED || (forceGlow > 0 && isFlying(index));
        if (heat[index] === 0 && !isMoving) {
          pixels[index] = pixelTable[colorIndex[index]]; // Most grains are settled.
        } else {
          drawHotGrain(x, y, index);
          if (isMoving) isChanging = true;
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
      if (IS_GLOWING[id] === 0 || velocityY[index] > FALLING_SPEED || (forceGlow > 0 && isFlying(index))) continue;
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
  for (let i = 0; i < 3; i++) lightSource[target + i] += stemLight[target + i];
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
const FLYING_SPEED = 1.1 * UNIT; // In any direction, after a force has moved something.

function isFlying(index) {
  return velocityX[index] ** 2 + velocityY[index] ** 2 > FLYING_SPEED ** 2;
}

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
  const isFalling = (velocityY[index] > FALLING_SPEED || (forceGlow > 0 && isFlying(index))) &&
    (y === 0 || IS_LIQUID[cells[index - WIDTH]] === 0);
  let warmth = heat[index];
  if (isFalling) warmth += (1 - warmth) * heating;
  else warmth = warmth < 0.004 ? 0 : warmth * cooling;
  heat[index] = warmth;

  const color = colorIndex[index] * 3;
  const pixel = hotPixels[colorIndex[index] * HOT_LEVELS + ((warmth * (HOT_LEVELS - 1) + 0.5) | 0)];
  pixels[index] = pixel;
  addLight(lightSource, x, y, color, ((isFalling ? (forceGlow > 0 ? 0.35 : 0.6) : 0.05) / UNIT_AREA) * warmth * warmth);
  if (isFalling) drawTrail(x, y, index, pixel & 0xffffff);
}

// Fills the gap to the previous position of a moving grain, so its trail is one
// line of light instead of separate dots.
function drawTrail(x, y, index, color) {
  const speedX = velocityX[index];
  const speedY = velocityY[index];
  // Without a force, everything fast falls.
  const speed = forceGlow > 0 ? Math.max(Math.abs(speedX), Math.abs(speedY)) : speedY;
  const length = Math.ceil(speed);
  for (let i = 1; i <= length; i++) {
    const trailX = x - Math.round((speedX / speed) * i);
    const trailY = y - Math.round((speedY / speed) * i);
    if (!isInside(trailX, trailY)) return;
    const trailIndex = trailY * WIDTH + trailX;
    if (cells[trailIndex] !== EMPTY) return;
    const alpha = (TRAIL_ALPHA * (1 - i / (length + 1))) | 0;
    if (alpha <= pixels[trailIndex] >>> 24) continue;
    pixels[trailIndex] = color | (alpha << 24);
    // The trail may reach into a chunk where nothing else happens.
    const chunk = (trailY >> CHUNK_SHIFT) * CHUNKS_X + (trailX >> CHUNK_SHIFT);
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
    const index = Math.floor(randomBetween(topRow * WIDTH, CELL_COUNT));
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

// Light that is left in the rows above this one, which are no longer in use.
function clearLight(row) {
  const end = Math.floor(row / LIGHT_SCALE) * lightWidth * 3;
  light.fill(0, 0, end);
  lightPulses.fill(0, 0, end);
  lightBytes.fill(0, 0, (end / 3) * 4);
}

function updateLight(steps) {
  // Light follows its sources with a delay, so it never flickers.
  const follow = 1 - Math.pow(0.84, steps);
  const fade = Math.pow(0.95, steps);
  let firstLit = lightSize;
  let lastLit = -1;
  // The margin above the first row included.
  for (let i = getFirstLightRow() * lightWidth * 3; i < lightSize; i++) {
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
  const top = (topRow >> CHUNK_SHIFT) * 2;
  for (let x = 0; x < poolWidth; x++) {
    // Downward: how much liquid is above each cell. Sand in the water counts too,
    // so the color does not change around it.
    let depth = 0;
    for (let y = top; y < poolHeight; y++) {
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
    for (let y = poolHeight - 2; y >= top; y--) {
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
  for (let y = top; y < poolHeight; y++) {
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

// The current background, see BACKGROUNDS.
layout(std140) uniform Sky { float day; float veil; float bloom; };

// Light is added to what is behind it. On a bright sky it also has to cover the sky, or its color
// would get lost. It covers a little more than it adds, which leaves a thin, dark rim.
vec4 coverSky(vec4 light) {
  float bright = min(max(light.r, max(light.g, light.b)), 1.0);
  return vec4(light.rgb, mix(light.a, max(light.a, min(bright * 1.2, 1.0)), day));
}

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

const RANDOM = `vec2 random(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}`;

const NOISE = `${RANDOM}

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
uniform vec2 canvasSize;
uniform sampler2D sky;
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
  if (isMark) return vec4(0.0);
  float cover = min(grain.a * (1.0 + 0.7 * day), 1.0); // Trails are fainter than grains.
  return vec4(grain.rgb * cover, cover);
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
  return vec4(liquid.rgb, coverage * (1.0 - falling * (0.30 - 0.18 * getEdge(drops)) * (1.0 - 0.8 * day)));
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

  // Background and glow are only calculated where they can be seen, which saves time on large
  // screens.
  vec3 color = liquid.rgb;
  if ((liquid.a < 1.0 || stone.a > 0.0) && grain.a < 1.0) {
    vec3 glow = texture(light, (cell / ${LIGHT_SCALE}.0 + ${LIGHT_MARGIN}.0) / LIGHT_SIZE).rgb;
    float strength = max(glow.r, max(glow.g, glow.b));
    vec3 behind = texture(sky, gl_FragCoord.xy / canvasSize).rgb * (1.0 - veil * strength) + glow * bloom;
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

// The background. It is soft everywhere, so a small picture is enough, see drawSky().
const getSkyShader = (sky) => `${SHADER_START}
uniform sampler2D noise;
uniform vec2 size;
uniform float time;
out vec4 result;
${RANDOM}
float getNoise(vec2 p) {
  return 0.55 * texture(noise, p).r + 0.28 * texture(noise, p * 2.03 + 0.31).g + 0.17 * texture(noise, p * 4.1 + 0.73).r;
}

// A smooth curve from the first to the last color. The others pull on it.
vec3 getGradient(float y, vec3 top, vec3 high, vec3 low, vec3 bottom) {
  float up = 1.0 - y;
  return up * up * up * top + 3.0 * up * up * y * high + 3.0 * up * y * y * low + y * y * y * bottom;
}

// Few and faint, and they twinkle very slowly.
float getStars(vec2 p) {
  vec2 place = mat2(0.82, 0.57, -0.57, 0.82) * p * 21.0; // Turned, so no rows can be seen.
  vec2 look = random(floor(place) + 7.0);
  float away = length(fract(place) - 0.12 - 0.76 * random(floor(place))) / 21.0 * size.y;
  float bright = pow(look.x, 6.0) * step(0.70, look.x);
  return bright * (0.8 + 0.2 * sin(time * (0.3 + look.y * 0.5) + look.y * 40.0)) * exp(-away * away / (0.45 + 0.55 * look.y));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size.y;
  float right = size.x / size.y;
  vec3 color = vec3(0.0);
  ${sky}
  // The few levels of dark colors must not show up as bands.
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  result = vec4(max(color + (dither - 0.5) / 1023.0, 0.0), 1.0);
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
  result = coverSky(vec4(mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.82, 0.45), shine) * shine, shine * 0.5));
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
  add(mix(vec3(0.105, 0.105, 0.125), vec3(0.20, 0.20, 0.23), day) + 0.55 * glow, mix(0.34, 0.66, day) * (1.0 - exp(-mix(1.5, 2.4, day) * soft.y)));
  add(mix(vec3(0.60, 0.67, 0.72), vec3(0.94, 0.96, 0.98), day) + 0.40 * glow, mix(0.58, 0.90, day) * (1.0 - exp(-mix(1.5, 2.6, day) * soft.x)));

  // Tall patterns that rise through the fire cut it into tongues.
  float tongues = texture(noise, vec2(p.x / 60.0, (p.y + time * 62.0) / 190.0) + sway * 0.12).r;
  float licks = texture(noise, vec2(p.x / 31.0 + 0.4, (p.y + time * 88.0) / 105.0)).g;
  float shape = smoothstep(0.22, 0.78, 0.62 * tongues + 0.38 * licks);
  float heat = (0.25 * puffs.r + 0.75 * swaying.r) * (0.22 + 1.15 * shape);
  float flame = smoothstep(0.02, 0.36, heat);
  vec3 fire = mix(vec3(0.80, 0.13, 0.02), vec3(1.0, 0.42, 0.05), smoothstep(0.06, 0.36, heat));
  fire = mix(fire, vec3(1.0, 0.80, 0.36), 0.92 * smoothstep(0.30, 0.95, heat));
  // A dark rim, so flames stand out from a bright sky.
  add(vec3(0.46, 0.13, 0.04), 0.50 * day * smoothstep(0.02, 0.35, heat));
  add(fire, flame * mix(0.86, 0.97, day));
  result.rgb += fire * 0.10 * flame;

  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  result += (dither - 0.5) / 255.0 * step(0.002, result.a);
}`;

// Step 7: the vines. They are drawn as curves on top of the finished picture, so they are sharp
// at every size. Fire, steam and smoke still have to be in front of them.
const PLANT_CORNERS = `#version 300 es
precision highp float;
uniform highp sampler2D branches;
uniform vec4 view;
uniform vec2 canvasSize;
uniform float unit;
uniform float time;
uniform bool isLive; // What burns or withers is not part of the picture that is kept.
out vec2 position; // On the grid, 0 to 1.

void place(vec2 cell) {
  position = cell / vec2(${WIDTH}, ${HEIGHT});
  gl_Position = vec4((view.xy + position * view.zw) / canvasSize * vec2(2, -2) + vec2(-1, 1), 0.0, 1.0);
}

vec2 getBranch(float slot) {
  int i = int(slot + 0.5);
  return texelFetch(branches, ivec2(i % ${BRANCH_COLUMNS}, i / ${BRANCH_COLUMNS}), 0).rg;
}

// How far a node has withered or burnt, 0 to 1.
float getEnd(vec2 ending) {
  if (ending.y < ${WITHERING}.0 - 0.5) return 0.0;
  if (!isLive) return 1.0;
  return clamp((time - ending.x) / (ending.y > ${BURNING}.0 - 0.5 ? ${BURN_TIME.toFixed(2)} : ${WITHER_TIME.toFixed(2)}), 0.0, 1.0);
}`;

const PLANT_START = `${SHADER_START}
in vec2 position;
uniform sampler2D airPicture;
uniform bool hasPuffs;
uniform float unit;
uniform float time;
uniform float pixels; // Pixels per cell.
out vec4 result;

// "color" is what covers the picture and "glow" what is only added to it.
void show(vec3 color, float alpha, vec3 glow) {
  vec4 puffs = hasPuffs ? textureLod(airPicture, position, 0.0) : vec4(0.0);
  result = coverSky(vec4(color * alpha + glow, alpha));
  result.rgb = result.rgb * (1.0 - puffs.a) + puffs.rgb * result.a;
}

vec3 getEmber(float burnt, float flicker) {
  vec3 color = mix(vec3(1.0, 0.78, 0.30), vec3(1.0, 0.36, 0.06), smoothstep(0.0, 0.18, burnt));
  color = mix(color, vec3(0.62, 0.10, 0.02), smoothstep(0.25, 0.70, burnt));
  color = mix(color, vec3(0.10, 0.05, 0.04), smoothstep(0.65, 0.95, burnt));
  return color * (0.85 + 0.15 * flicker);
}`;

// Copies the picture of the vines to the screen.
const PLANT_PICTURE = `${SHADER_START}
uniform sampler2D plantPicture;
uniform sampler2D airPicture;
uniform bool hasPuffs;
uniform vec4 view;
uniform vec2 canvasSize;
out vec4 result;
void main() {
  result = texelFetch(plantPicture, ivec2(gl_FragCoord.xy), 0);
  if (!hasPuffs || max(result.a, max(result.r, result.g)) == 0.0) return;
  vec2 pixel = vec2(gl_FragCoord.x, canvasSize.y - gl_FragCoord.y);
  vec4 puffs = textureLod(airPicture, (pixel - view.xy) / view.zw, 0.0);
  result.rgb = result.rgb * (1.0 - puffs.a) + puffs.rgb * result.a;
}`;

const STEM_CORNERS = `${PLANT_CORNERS}
in vec3 start; // Position and direction.
in vec3 end;
in vec4 stem; // Distance from the start of the branch, length, width, branch.
in vec2 ending; // Time and kind.
out float across;
out float along;
out float radius;
out float reach;
out float shine;
out float faded;
flat out float isBurning;
void main() {
  bool isEnd = gl_VertexID > 1;
  float side = float(gl_VertexID & 1) * 2.0 - 1.0;
  vec3 point = isEnd ? end : start;
  vec2 branch = getBranch(stem.w);
  along = isEnd ? stem.x : stem.x - stem.y;
  float left = branch.r - along; // How far away the tip is.
  // Thin at the tip. As it grows on, the older parts get thicker.
  radius = stem.z * (0.36 + 0.64 * (1.0 - exp(-max(left, 0.0) / (18.0 * unit)))) *
    clamp((left + 3.5 * unit) / (3.5 * unit), 0.1, 1.0);
  shine = branch.g * exp(-max(left, 0.0) / (4.0 * unit));
  faded = getEnd(ending);
  isBurning = float(ending.y > ${BURNING}.0 - 0.5);
  radius *= isBurning > 0.5 ? 1.0 - 0.9 * smoothstep(0.55, 1.0, faded) : 1.0 - faded;
  // The glow gets narrow at the tip, where a point of light takes over.
  reach = stem.z > 0.0 ? radius + min(stem.z * 4.2, 2.5 * unit) * smoothstep(-1.0 * unit, 5.0 * unit, left) + 0.02 : 0.0;
  across = side * reach;
  vec2 cell = point.xy + vec2(-sin(point.z), cos(point.z)) * across;
  if (isBurning < 0.5) cell.y += faded * faded * 4.0 * unit;
  place(cell);
}`;

const STEMS = `${PLANT_START}
in float across;
in float along;
in float radius;
in float reach;
in float shine;
in float faded;
flat in float isBurning;
void main() {
  float distance = abs(across);
  float thick = max(radius, 0.7 / pixels); // At least a pixel wide, but fainter.
  float alpha = clamp((thick - distance) * pixels + 0.5, 0.0, 1.0) * min(radius / thick, 1.0);
  float middle = clamp(1.0 - distance / thick, 0.0, 1.0);
  vec3 color = mix(vec3(0.05, 0.56, 0.17), vec3(0.36, 1.0, 0.36), smoothstep(0.0, 0.85, middle));
  color = mix(color, vec3(0.86, 1.0, 0.74), 0.75 * shine);
  float soft = max(1.0 - distance / reach, 0.0);
  vec3 glow = vec3(0.10, 0.95, 0.30) * soft * soft * soft * (0.20 + 0.42 * shine);
  if (isBurning > 0.5) {
    float flicker = sin(along * 0.23 + time * 7.0) * sin(along * 0.11 - time * 4.0);
    color = getEmber(faded, flicker);
    glow = vec3(1.0, 0.30, 0.04) * soft * soft * soft * 0.55 * (1.0 - smoothstep(0.1, 0.75, faded));
  } else {
    color = mix(color, vec3(0.20, 0.22, 0.10), smoothstep(0.0, 0.6, faded));
    glow *= 1.0 - faded;
  }
  show(color, alpha, glow * (1.0 - alpha));
}`;

const LEAF_CORNERS = `${PLANT_CORNERS}
in vec3 end;
in vec4 stem;
in vec2 ending;
in vec3 leaf; // Direction, size, and a random number.
out vec2 spot; // Along the leaf from 0 to 1, and across it.
out float faded;
flat out float shade;
flat out float isBurning;
void main() {
  // It unfolds while the tip grows on, and moves a little in the air.
  float left = getBranch(stem.w).r - stem.x;
  faded = getEnd(ending);
  isBurning = float(ending.y > ${BURNING}.0 - 0.5);
  float size = leaf.y * smoothstep(0.0, 13.0 * unit, left) *
    (isBurning > 0.5 ? 1.0 - smoothstep(0.02, 0.35, faded) : 1.0 - faded);
  float angle = leaf.x + 0.07 * sin(time * 1.1 + leaf.z) + faded * 0.9;
  shade = fract(leaf.z);
  spot = vec2(gl_VertexID > 1 ? 1.08 : -0.08, float(gl_VertexID & 1) * 0.62 - 0.31);
  vec2 direction = vec2(cos(angle), sin(angle));
  vec2 cell = end.xy + (direction * spot.x + vec2(-direction.y, direction.x) * spot.y) * size;
  if (isBurning < 0.5) cell.y += faded * faded * 6.0 * unit;
  place(cell);
}`;

const LEAVES = `${PLANT_START}
in vec2 spot;
in float faded;
flat in float shade;
flat in float isBurning;
void main() {
  float x = clamp(spot.x, 0.0, 1.0);
  // Slightly bent, round at the stem and pointed at the end.
  float y = spot.y - (shade - 0.5) * 0.20 * sin(3.14159 * x);
  float inside = 0.25 * sin(3.14159 * pow(x, 0.72)) * (1.0 - 0.25 * x) - abs(y);
  float alpha = clamp(inside / max(fwidth(inside), 1e-4) + 0.5, 0.0, 1.0);
  float rib = 1.0 - smoothstep(0.0, 0.045, abs(y));
  vec3 color = mix(vec3(0.03, 0.40, 0.15), vec3(0.20, 0.90, 0.32), 0.25 + 0.55 * x + 0.2 * shade);
  color = mix(color, vec3(0.62, 1.0, 0.55), 0.45 * rib * (1.0 - x));
  if (isBurning > 0.5) color = getEmber(faded * 1.6, 0.0);
  else color = mix(color, vec3(0.20, 0.20, 0.08), smoothstep(0.0, 0.6, faded));
  show(color, alpha, vec3(0.0));
}`;

// Flowers, seeds and points of light: one square for each.
const FLOWER_CORNERS = `${PLANT_CORNERS}
in vec4 shape; // Position, radius and angle.
in vec4 look; // Kind, how open or bright it is, number of petals, how burnt it is.
in vec3 color;
out vec2 spot;
flat out vec4 kind;
flat out vec3 tint;
flat out float scale;
void main() {
  spot = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  kind = look;
  tint = color;
  scale = shape.z;
  float c = cos(shape.w);
  float s = sin(shape.w);
  place(shape.xy + mat2(c, s, -s, c) * spot * shape.z);
}`;

const SPOT = 0;
const SEED_SHAPE = 1;
const FLOWER_SHAPE = 2;
const FLOWER_MARGIN = 1.5; // The square is larger than the flower, for its glow.

const FLOWERS = `${PLANT_START}
in vec2 spot;
flat in vec4 kind;
flat in vec3 tint;
flat in float scale; // Radius in cells.

// A ring of rounded petals. Red is how much it covers and green is brighter inside a petal.
vec2 getPetals(float distance, float wave, float open) {
  float edge = mix(0.30, 0.42, open) + mix(0.25, 0.58, open) * sqrt(wave);
  float sharp = pixels * scale / ${FLOWER_MARGIN.toFixed(2)};
  return vec2(clamp((edge - distance) * sharp + 0.5, 0.0, 1.0),
    smoothstep(0.0, 0.7, wave) * (0.55 + 0.45 * clamp(distance, 0.0, 1.0)));
}

void main() {
  float distance = length(spot);
  if (distance > 1.0) discard;
  float soft = (1.0 - distance) * (1.0 - distance);
  if (kind.x < 0.5) { // A point of light with a bright middle.
    float core = smoothstep(0.34, 0.10, distance);
    show(vec3(0.0), 0.0, (tint * soft * 0.55 + mix(tint, vec3(1.0), 0.55) * core) * kind.y);
    return;
  }
  if (kind.x < 1.5) { // A seed.
    vec2 p = spot * 2.2;
    float inside = 1.0 - length(p * vec2(1.35 + 0.25 * p.y, 0.95));
    float alpha = clamp(inside / fwidth(inside) + 0.5, 0.0, 1.0);
    show(tint * (0.55 + 0.6 * smoothstep(0.0, 0.8, inside)), alpha, tint * soft * 0.25 * (1.0 - alpha));
    return;
  }
  float open = kind.y;
  vec2 p = spot * ${FLOWER_MARGIN.toFixed(2)};
  float angle = atan(p.y, p.x) * kind.z * 0.5;
  vec2 outer = getPetals(length(p), abs(cos(angle)), open);
  vec2 inner = getPetals(length(p) / 0.62, abs(sin(angle)), open);
  vec3 color = tint * mix(0.50, 1.0, outer.y);
  color = mix(color, vec3(1.0), 0.16 * outer.y * smoothstep(0.45, 0.95, length(p))); // Lighter at the rim.
  color = mix(color, mix(tint, vec3(1.0), 0.30) * mix(0.62, 1.08, inner.y), inner.x);
  float middle = length(p) / 0.24;
  float heart = clamp((1.0 - middle) / fwidth(middle) + 0.5, 0.0, 1.0) * smoothstep(0.2, 0.7, open);
  color = mix(color, mix(vec3(1.0, 0.93, 0.62), vec3(1.0, 0.70, 0.22), middle * middle), heart);
  color = mix(color, vec3(0.35, 0.85, 0.35), 0.75 * (1.0 - smoothstep(0.0, 0.45, open))); // A bud.
  if (kind.w > 0.0) color = mix(color, getEmber(kind.w, 0.0), min(kind.w * 3.0, 1.0));
  float alpha = max(outer.x, inner.x);
  show(color, alpha, tint * soft * 0.62 * open * (1.0 - kind.w) * (1.0 - alpha));
}`;

// Step 8: fireworks, also as smooth shapes in front of the finished picture. All coordinates are in
// cells until the end.
const FIREWORK_CORNERS = `#version 300 es
precision highp float;
uniform vec4 view;
uniform vec2 canvasSize;
uniform float pixels; // Pixels per cell.
uniform float unit;
uniform float time;

void place(vec2 cell) {
  vec2 pixel = view.xy + cell / vec2(${WIDTH}, ${HEIGHT}) * view.zw;
  gl_Position = vec4(pixel / canvasSize * vec2(2, -2) + vec2(-1, 1), 0.0, 1.0);
}`;

// The same as getGlintPlace() and getGlintBrightness().
const GLINT_CORNERS = `${FIREWORK_CORNERS}
in vec4 origin; // Position and speed.
in vec4 timing; // Start, life, when it was stopped, length of the trail.
in vec4 shape; // Drag, drift, size, phase.
in vec4 look; // Color, and how bright it is in the end.
out vec3 color;

vec2 getPlace(float age) {
  float way = (1.0 - exp(-shape.x * age)) / shape.x;
  float sway = ${GLINT_SWAY.toFixed(3)} * age * age / (1.0 + age * age);
  return origin.xy + origin.zw * way + vec2(sway * sin(age * 2.2 + shape.w), shape.y * (age - way));
}

float getBrightness(float age) {
  return mix(1.0 - smoothstep(0.45, 1.0, age / timing.y), 1.0, max(look.a, 0.0));
}`;

const TRAIL_PARTS = 14;
const TRAIL_CORNERS = `${GLINT_CORNERS}
out float across;
void main() {
  float age = time - timing.x;
  float last = min(timing.y, timing.z);
  float part = float(gl_VertexID >> 1) / ${TRAIL_PARTS}.0;
  float at = clamp(age - timing.w * (1.0 - part), 0.0, last);
  vec2 direction = getPlace(at + 0.01) - getPlace(max(at - 0.01, 0.0));
  across = float(gl_VertexID & 1) * 2.0 - 1.0;
  float width = max(shape.z * mix(0.4, 1.25, part), 1.6 / pixels);
  // The end of the trail is faint, and all of it fades when the spark is gone.
  float left = timing.w > 0.0 ? 1.0 - clamp((age - last) / timing.w, 0.0, 1.0) : 0.0;
  color = look.rgb * part * part * getBrightness(at) * left * 0.85;
  place(getPlace(at) + vec2(-direction.y, direction.x) / max(length(direction), 0.0001) * across * width);
}`;

const TRAILS = `${SHADER_START}
in vec3 color;
in float across;
out vec4 result;
void main() {
  float soft = 1.0 - abs(across);
  result = coverSky(vec4(color * soft * soft * (1.0 + 0.6 * soft), 0.3 * max(color.r, max(color.g, color.b)) * soft * soft));
}`;

const HEAD_CORNERS = `${GLINT_CORNERS}
flat out float white; // Below 0 for smoke.
void main() {
  float age = time - timing.x;
  bool isGone = age > min(timing.y, timing.z);
  color = look.rgb * getBrightness(age);
  white = getBrightness(age) * (0.30 + 0.4 * exp(-age * 3.0));
  float size = shape.z * pixels * 5.0;
  if (look.a < 0.0) {
    float part = age / timing.y;
    color = look.rgb * smoothstep(0.0, 0.12, part) * (1.0 - part);
    size *= 0.7 + 1.1 * part;
    white = -1.0;
  }
  gl_PointSize = isGone ? 0.0 : max(size, 4.0);
  place(isGone ? vec2(-1000.0) : getPlace(age));
}`;

// A point of light with a bright middle.
const HEADS = `${SHADER_START}
in vec3 color;
flat in float white;
out vec4 result;
void main() {
  float distance = length(gl_PointCoord * 2.0 - 1.0);
  if (distance > 1.0) discard;
  float soft = (1.0 - distance) * (1.0 - distance);
  if (white < 0.0) {
    float even = 1.0 - distance * distance;
    result = vec4(color, 3.4 * color.r * day) * even * even;
    return;
  }
  float core = smoothstep(0.40, 0.12, distance);
  float bright = max(color.r, max(color.g, color.b));
  result = coverSky(vec4(color * (0.38 * soft + core) + vec3(white * 0.55 * core), 0.8 * core * bright));
}`;

const ROCKET_FRAME = 18; // Width of the square around a rocket, in units.
const ROCKET_CORNERS = `${FIREWORK_CORNERS}
in vec4 shape; // Position, angle and size.
in vec4 look; // What is left of the fuse, whether it is lit, whether it flies, how wet it is.
in vec3 color;
in vec3 second;
out vec2 spot; // In units, y grows upward from the lower end.
flat out vec4 state;
flat out vec3 tint;
flat out vec3 trim;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) - 0.5;
  spot = corner * ${ROCKET_FRAME}.0 + vec2(0.0, 2.5);
  state = look;
  tint = color;
  trim = second;
  float c = cos(shape.z);
  float s = sin(shape.z);
  place(shape.xy + mat2(c, s, -s, c) * vec2(spot.x, -spot.y) * unit * shape.w);
}`;

// A tube with a pointed cap on a thin stick, with a fuse that hangs out below.
const ROCKETS = `${SHADER_START}
in vec2 spot;
flat in vec4 state;
flat in vec3 tint;
flat in vec3 trim;
uniform float unit;
uniform float pixels;
uniform float time;
out vec4 result;

void cover(vec3 color, float alpha) { result = result * (1.0 - alpha) + vec4(color * alpha, alpha); }

void main() {
  float sharp = unit * pixels; // Pixels per unit.
  vec2 p = spot;
  float dry = 1.0 - state.w;
  result = vec4(0.0);

  // A faint glow in its own color.
  vec2 near = vec2(p.x, p.y - clamp(p.y, 4.0, 8.4));
  float glow = max(1.0 - length(near) / 4.6, 0.0);
  result.rgb += tint * glow * glow * 0.22 * dry;

  // The flame below.
  if (state.z > 0.0) {
    float flicker = 0.9 + 0.1 * sin(time * 23.0 + p.y);
    float down = (3.4 - p.y) / (6.6 * flicker);
    float wide = 1.15 * sqrt(max(down, 0.0) + 0.05) * (1.0 - down);
    float flame = down > 0.0 && down < 1.0 ? smoothstep(0.0, 0.9, wide - abs(p.x) + 0.25) * (1.0 - down) : 0.0;
    result.rgb += mix(vec3(1.0, 0.42, 0.10), vec3(1.0, 0.88, 0.60), flame) * flame * 1.3;
    float halo = max(1.0 - length(p - vec2(0.0, 2.2)) / 5.0, 0.0);
    result.rgb += vec3(1.0, 0.55, 0.20) * halo * halo * 0.35;
  }

  float stick = clamp((0.24 - abs(p.x + 0.62)) * sharp + 0.5, 0.0, 1.0) *
    clamp(p.y * sharp + 0.5, 0.0, 1.0) * clamp((4.5 - p.y) * sharp + 0.5, 0.0, 1.0);
  cover(vec3(0.60, 0.44, 0.28) * (0.7 + 0.3 * dry), stick);

  // The fuse is a curve of short, straight pieces.
  if (state.x > 0.0) {
    vec2 before = vec2(${FUSE[0].join(", ")});
    vec2 tip = before;
    float nearest = 100.0;
    for (int i = 1; i <= 8; i++) {
      float t = state.x * float(i) / 8.0;
      vec2 next = (1.0 - t) * (1.0 - t) * vec2(${FUSE[0].join(", ")}) + 2.0 * t * (1.0 - t) * vec2(${FUSE[1].join(", ")}) +
        t * t * vec2(${FUSE[2].join(", ")});
      vec2 piece = next - before;
      nearest = min(nearest, length(p - before - piece * clamp(dot(p - before, piece) / dot(piece, piece), 0.0, 1.0)));
      before = next;
      tip = next;
    }
    cover(vec3(0.86, 0.84, 0.78) * (0.55 + 0.45 * dry), clamp((0.2 - nearest) * sharp + 0.5, 0.0, 1.0));
    float light = max(1.0 - length(p - tip) / 2.6, 0.0) * state.y * (0.94 + 0.06 * sin(time * 9.0));
    result.rgb += vec3(1.0, 0.62, 0.22) * light * light * 0.9 + vec3(1.0, 0.95, 0.8) * smoothstep(0.72, 0.92, light);
  }

  // The tube is round, so it is brighter in the middle.
  float cap = clamp((p.y - 7.2) / 2.8, 0.0, 1.0);
  float side = p.y < 7.2 ? 1.3 : 1.62 * (1.0 - pow(cap, 1.35));
  float body = clamp((side - abs(p.x)) * sharp + 0.5, 0.0, 1.0) *
    clamp((p.y - 3.1) * sharp + 0.5, 0.0, 1.0) * step(p.y, 10.0);
  float bend = clamp(1.0 - pow(abs(p.x + 0.3) / 1.6, 2.0), 0.0, 1.0);
  vec3 color = p.y < 7.2 ? tint : trim;
  float stripe = clamp(0.5 - (abs(fract((p.y + p.x * 0.7) / 2.05) - 0.5) - 0.16) * 2.05 * sharp, 0.0, 1.0);
  if (p.y < 7.2) color = mix(color, vec3(0.97, 0.95, 0.92), stripe * 0.88);
  color *= 0.42 + 0.62 * bend;
  color = mix(color, color * vec3(0.38, 0.46, 0.58) + vec3(0.0, 0.02, 0.04), state.w);
  color += vec3(0.65, 0.85, 1.0) * state.w * 0.30 * smoothstep(0.30, 0.0, abs(p.x + 0.55));
  cover(color, body);
  result = coverSky(result);
}`;

// The light of a burst on sand, water, stone, wood and vines. The air around them stays dark.
const BURST_LIGHT = `${SHADER_START}
uniform sampler2D grid;
uniform sampler2D amounts;
uniform sampler2D stonePicture;
uniform sampler2D plantPicture;
uniform bool hasLiquid;
uniform bool hasStone;
uniform bool hasPlants;
uniform vec4 lights[${MAX_BURST_LIGHTS}]; // Position and strength.
uniform vec3 colors[${MAX_BURST_LIGHTS}];
uniform vec2 view; // Position of the picture in pixels.
uniform float canvasHeight;
uniform float pixels;
out vec4 result;
void main() {
  vec2 cell = (vec2(gl_FragCoord.x, canvasHeight - gl_FragCoord.y) - view) / pixels;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${MAX_BURST_LIGHTS}; i++) {
    vec2 way = (cell - lights[i].xy) / ${BURST_LIGHT_RADIUS.toFixed(1)};
    float near = max(1.0 - dot(way, way), 0.0);
    sum += colors[i] * lights[i].z * near * near;
  }
  if (max(sum.r, max(sum.g, sum.b)) < 0.004) discard;

  // Color and coverage of what is there, one on top of the other.
  vec4 surface = hasStone ? texture(stonePicture, cell / GRID_SIZE) : vec4(0.0);
  surface.rgb *= surface.a;
  if (hasLiquid) {
    vec3 around = texture(amounts, cell / GRID_SIZE).rgb;
    float wet = 0.8 * smoothstep(0.35, 0.55, getStill(around) + getDrops(around));
    surface = surface * (1.0 - wet) + vec4(0.15, 0.45, 0.55, 1.0) * wet;
  }
  vec4 grain = texelFetch(grid, ivec2(cell), 0);
  if (grain.a > 0.997) surface = grain;
  if (hasPlants) {
    vec4 plant = texelFetch(plantPicture, ivec2(gl_FragCoord.xy), 0);
    surface = surface * (1.0 - plant.a) + vec4(plant.rgb, plant.a);
  }
  result = vec4(sum * (0.36 * surface.a + 0.6 * surface.rgb), 0.0);
}`;

// The light of a vortex or a black hole. Both turn clockwise, faster near the center.
const FORCE_LIGHT = `${SHADER_START}
uniform vec4 force; // Center, reach and strength.
uniform vec3 colors[2];
uniform vec3 streaks[${STREAKS}];
uniform float feeding;
uniform int look; // 1: vortex, 2: black hole, 3: ring of light. For the last one, strength is its age.
uniform vec2 view; // Position of the picture in pixels.
uniform float canvasHeight;
uniform float pixels;
uniform float time;
out vec4 result;

const float TURN = 6.2831853;

float random(float seed) { return fract(sin(seed * 12.9898) * 43758.5453); }

// Three wide arms and three thin ones between them.
void drawVortex(float part, float angle) {
  float phase = 3.0 * (angle + 2.3 * log(part + 0.06)) - time * 7.5;
  float wide = pow(0.5 + 0.5 * cos(phase), 5.0);
  float thin = pow(0.5 + 0.5 * cos(phase + 2.6), 26.0);
  float fade = smoothstep(1.0, 0.45, part) * smoothstep(0.02, 0.2, part);
  float middle = exp(-part * part * 90.0);
  vec3 color = mix(colors[0], colors[1], smoothstep(0.1, 0.75, part));
  vec3 light = color * ((0.30 * wide + 0.34 * thin) * fade + 0.4 * middle);
  result = coverSky(vec4(light * force.w * (1.0 + 0.8 * day), 0.0)); // Brighter on a bright sky.
}

void drawHole(float distance, float part, float angle) {
  float core = max(force.z * ${CORE} * force.w, 0.5);
  float away = distance / core;

  // Streaks that wind inward. Each has its own color, length and pace.
  float turn = (angle + 1.5 * log(away) - time * 1.7) / TURN * 18.0;
  float id = mod(floor(turn), 18.0);
  float across = fract(turn) - 0.5;
  float along = fract(log(away) * 0.55 + time * (0.45 + 0.25 * random(id + 3.0)) + random(id));
  float dash = smoothstep(0.0, 0.5, along) * smoothstep(1.0, 0.75, along);
  float fade = smoothstep(1.15, 1.7, away) * smoothstep(0.85, 0.35, part);
  vec3 light = streaks[int(id) % ${STREAKS}] * exp(-across * across * 34.0) * dash * fade * (0.16 + 0.12 * day + 0.55 * feeding);

  // A thin ring with a soft glow, a little brighter on one side.
  float width = max(core * 0.05, 1.1 / pixels);
  float ring = (distance - core * 1.12) / width;
  float side = 0.8 + 0.2 * cos(angle - time * 0.9);
  light += mix(colors[0], vec3(1.0, 0.95, 0.88), 0.55) * exp(-ring * ring) * 0.95 * side;
  light += colors[0] * exp(-max(away - 1.12, 0.0) * 3.2) * step(1.0, away) * (0.26 + 0.16 * feeding);

  // Dark inside, and a little darker around it.
  float dark = max(smoothstep(core * 1.06, core * 0.94, distance), 0.5 * smoothstep(2.4, 1.0, away));
  vec4 cover = coverSky(vec4(light, 0.0));
  result = vec4(light, max(cover.a, dark)) * smoothstep(0.0, 0.25, force.w);
}

void drawWave(float part) {
  float age = force.w;
  float middle = 0.95 * (1.0 - (1.0 - age) * (1.0 - age));
  float across = (part - middle) / 0.05;
  float ring = exp(-across * across) + 0.35 * smoothstep(middle, 0.0, part);
  float fade = smoothstep(0.0, 0.15, age) * (1.0 - age) * (1.0 - age) * smoothstep(1.0, 0.9, part);
  result = coverSky(vec4(colors[0] * ring * fade * 0.5, 0.0));
}

void main() {
  vec2 cell = (vec2(gl_FragCoord.x, canvasHeight - gl_FragCoord.y) - view) / pixels;
  vec2 way = cell - force.xy;
  float distance = length(way);
  float part = distance / force.z;
  if (part >= 1.0) discard;
  float angle = distance > 0.0 ? atan(way.y, way.x) : 0.0;
  if (look == 1) drawVortex(part, angle);
  else if (look == 2) drawHole(max(distance, 0.001), part, angle);
  else drawWave(part);
}`;

// --- Rendering: graphics card ----------------------------------------------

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
  airPicture: 14, warmth: 15, branches: 16, plantPicture: 17, sky: 18 };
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
    renderer.screens.set(key, screen);
  }
  return screen;
}

function createRenderer() {
  const skyValues = gl.createBuffer();
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, skyValues); // The "Sky" of all shaders.
  gl.bufferData(gl.UNIFORM_BUFFER, 16, gl.DYNAMIC_DRAW);
  skyPicture.texture = null; // Created again with the right size.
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
    skies: BACKGROUNDS.map(({ sky }) => createProgram(FULL_TARGET, getSkyShader(sky))),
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
    plants: createPlantRenderer(),
    fireworks: createFireworkRenderer(),
    force: createProgram(FULL_TARGET, FORCE_LIGHT),
  };

  // Values that never change.
  for (const { program, uniforms } of [
    renderer.blurRows, renderer.blurColumns, renderer.liquids, renderer.warmth,
    renderer.stoneRows, renderer.stoneColumns, renderer.stonePicture, renderer.airPicture,
    ...renderer.skies]) {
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

// Leaves out the rows before "first", if there are any that have not changed.
function uploadTexture(unit, width, height, format, type, data, first = 0) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, first, width, height - first, format, type, data,
    (data.length / height) * first);
}

// The graphics card can lose everything, for example after a driver restart.
canvas.addEventListener("webglcontextlost", (event) => {
  event.preventDefault(); // Ask the browser to restore it.
  renderer = null;
});
canvas.addEventListener("webglcontextrestored", createRenderer);

// Position of the whole grid on the canvas, in canvas pixels. It is as wide as the canvas, and its
// first rows are usually above the upper edge.
const view = { x: 0, y: 0, width: 0, height: 0, scale: 1 };

// Fits the grid to the canvas: always as wide, with the floor at the lower edge. Runs before every
// frame, so the canvas is always redrawn right after its size has changed.
function updateView() {
  const [width, height] = getCanvasPixels();
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  view.scale = width / WIDTH; // Canvas pixels per cell.
  view.width = width;
  view.height = HEIGHT * view.scale;
  view.y = height - view.height;
  const firstVisible = Math.max(Math.floor(-view.y / view.scale), 0);
  if (firstVisible !== firstVisibleRow) updateRows(firstVisible);
}

function runProgram({ program, uniforms }, target, width, height) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.viewport(0, 0, width, height);
  gl.useProgram(program);
  if (uniforms.time) gl.uniform1f(uniforms.time, effectTime);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// Draws all visible backgrounds on top of each other into a small picture. They move so slowly that
// a part of it in each frame is enough, except while they change.
const SKY_PIXELS = 480 * 270; // About as many on every screen.
const SKY_PARTS = 4;
let nextSkyPart = 0;
const skyPicture = { texture: null, target: null, width: 0, height: 0 };
const skyValueData = new Float32Array(4);

function drawSky() {
  const scale = Math.max(Math.sqrt((canvas.width * canvas.height) / SKY_PIXELS), 1);
  const width = Math.ceil(canvas.width / scale);
  const height = Math.ceil(canvas.height / scale);
  if (skyPicture.texture === null || skyPicture.width !== width || skyPicture.height !== height) {
    if (skyPicture.texture !== null) {
      gl.deleteTexture(skyPicture.texture);
      gl.deleteFramebuffer(skyPicture.target);
    }
    skyPicture.texture = createTexture(UNITS.sky, gl.RGB10_A2, width, height, gl.LINEAR);
    skyPicture.target = createTarget(skyPicture.texture);
    skyPicture.width = width;
    skyPicture.height = height;
    isSkyOutdated = true;
  }
  skyValueData.set([getSkyValue("day"), getSkyValue("veil"), getSkyValue("bloom")]);
  gl.bufferSubData(gl.UNIFORM_BUFFER, 0, skyValueData);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
  const partHeight = Math.ceil(height / SKY_PARTS);
  if (!isSkyOutdated) {
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, nextSkyPart * partHeight, width, partHeight);
    nextSkyPart = (nextSkyPart + 1) % SKY_PARTS;
  }
  let sum = 0;
  for (let i = 0; i < BACKGROUNDS.length; i++) {
    const share = skyShares[i];
    if (share === 0) continue;
    sum += share;
    gl.blendColor(0, 0, 0, share / sum);
    drawBackground(i, skyPicture.target, width, height);
  }
  gl.disable(gl.SCISSOR_TEST);
  isSkyOutdated = false;
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.BLEND);
}

function drawBackground(index, target, width, height) {
  const { program, uniforms } = renderer.skies[index];
  gl.useProgram(program);
  gl.uniform2f(uniforms.size, width, height);
  runProgram(renderer.skies[index], target, width, height);
}

function drawScreen() {
  updateView();
  if (renderer === null) return;
  const { targets } = renderer;
  gl.bindVertexArray(renderer.emptyShape);
  drawSky();

  uploadTexture(UNITS.light, lightWidth, lightHeight, gl.RGBA, gl.UNSIGNED_BYTE, lightBytes,
    getFirstLightRow());
  if (hasLiquid) {
    uploadTexture(UNITS.pools, poolWidth, poolHeight, gl.RG, gl.FLOAT, pools, (topRow >> CHUNK_SHIFT) * 2);
    updateSurface();
    uploadTexture(UNITS.waves, WAVE_COUNT, 1, gl.RG, gl.FLOAT, surfaceData);
    // Steps 1 and 2, only where the shape of a liquid has changed.
    runOnChunks(renderer.blurRows, targets.rows, reshaped, 0, 2, 1);
    runOnChunks(renderer.blurColumns, targets.amounts, reshaped, 1, 2, 2);
    reshaped.fill(0);
    // Only the visible rows, and a few more for smooth edges.
    const first = Math.max((firstVisibleRow >> 1) - 4, 0);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, first, halfWidth, halfHeight - first);
    runProgram(renderer.liquids, targets.liquids, halfWidth, halfHeight);
    gl.disable(gl.SCISSOR_TEST);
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
  gl.uniform2f(uniforms.cellsPerPixel, 1 / view.scale, 1 / view.scale);
  gl.uniform1f(uniforms.canvasHeight, canvas.height);
  gl.uniform2f(uniforms.canvasSize, canvas.width, canvas.height);
  runProgram(screenProgram, null, canvas.width, canvas.height);

  drawPlants();
  drawForce();
  drawFireworks();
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

const streakData = new Float32Array(STREAKS * 3);

function drawForce() {
  if (wave !== null) drawForceLight(3, wave, wave.age / WAVE_TIME, [wave.color, wave.color]);
  if (force === null || !force.kind.look || force.strength <= 0) return;
  const { kind, strength, tint, feeding, streaks } = force;
  const { program, uniforms } = renderer.force;
  streaks.forEach(([red, green, blue], i) => streakData.set([red / 255, green / 255, blue / 255], i * 3));
  gl.useProgram(program);
  gl.uniform3fv(uniforms.streaks, streakData);
  gl.uniform1f(uniforms.feeding, feeding);
  drawForceLight(kind.look, force, strength, kind.look === 2 ? [tint, tint] : kind.colors);
}

function drawForceLight(look, { x, y, radius }, strength, colors) {
  const { program, uniforms } = renderer.force;
  gl.useProgram(program);
  gl.uniform1i(uniforms.look, look);
  gl.uniform4f(uniforms.force, x, y, radius, strength);
  gl.uniform3fv(uniforms.colors, toShader(colors));
  gl.uniform2f(uniforms.view, view.x, view.y);
  gl.uniform1f(uniforms.canvasHeight, canvas.height);
  gl.uniform1f(uniforms.pixels, view.scale);
  gl.bindVertexArray(renderer.emptyShape);
  gl.enable(gl.BLEND);
  gl.enable(gl.SCISSOR_TEST);
  const size = Math.ceil(2 * radius * view.scale) + 2;
  gl.scissor(Math.floor(view.x + (x - radius) * view.scale) - 1,
    Math.floor(canvas.height - view.y - (y + radius) * view.scale) - 1, size, size);
  runProgram(renderer.force, null, canvas.width, canvas.height);
  gl.disable(gl.SCISSOR_TEST);
  gl.disable(gl.BLEND);
}

// Draws only the square around the circle, not the whole screen.
function drawOutline() {
  const x = view.x + cursor.x * view.scale;
  const y = canvas.height - (view.y + cursor.y * view.scale);
  // Without a brush, a small circle shows where a rocket goes. Forces show how far they reach.
  const size = selectedForce !== null ? 2 * getReach(brushSize) :
    MATERIALS[selectedMaterial].single ? 6 * UNIT : brushSize;
  const radius = Math.max((size / 2) * view.scale, 4);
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
  for (let y = topRow >> CHUNK_SHIFT; y < CHUNKS_Y; y++) {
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

// Vines hardly change, so they are kept in a picture that is as sharp as the screen. A part of
// it is drawn again in each frame, which is often enough for the slow movement of the leaves.
// Only growing tips, and what burns or withers, are drawn directly in every frame.
const PLANT_PARTS = 6; // Frames for the whole picture.
const plantPicture = { texture: null, target: null, width: 0, height: 0, partsLeft: 0 };
let plantPart = 0;

const MAX_LIVE_NODES = 3000;
const LIVE_TIP = 3; // Nodes at the tip of a branch.
const liveNodeData = new Float32Array(MAX_LIVE_NODES * NODE_VALUES);
let liveNodeCount = 0;

const MAX_SEEDS = 400;
const SPRITE_VALUES = 11;
const MAX_SPRITES = MAX_BRANCHES + MAX_FLOWERS + MAX_POLLEN + MAX_SEEDS + MAX_PLANTS;
const spriteData = new Float32Array(MAX_SPRITES * SPRITE_VALUES);
let spriteCount = 0;

function createPlantRenderer() {
  createTexture(UNITS.branches, gl.RG32F, BRANCH_COLUMNS, MAX_BRANCHES / BRANCH_COLUMNS, gl.NEAREST);
  plantPicture.texture = null; // Created again with the right size.
  changedPages.fill(1);
  branchesChanged = true;

  const createPlantProgram = (corners, look) => {
    const program = createProgram(corners, look);
    setTextures(program.program, program.uniforms);
    if (program.uniforms.unit) gl.uniform1f(program.uniforms.unit, UNIT);
    return program;
  };
  // Every instance is a square with its own values from a buffer.
  const createShape = (program, { buffer, stride }, attributes) => {
    const shape = gl.createVertexArray();
    gl.bindVertexArray(shape);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [name, size, offset] of attributes) {
      const attribute = gl.getAttribLocation(program.program, name);
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, stride * 4, offset * 4);
      gl.vertexAttribDivisor(attribute, 1);
    }
    return { ...program, shape };
  };
  const createBuffer = (data, stride) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    return { buffer, stride };
  };
  const stems = createPlantProgram(STEM_CORNERS, STEMS);
  const leaves = createPlantProgram(LEAF_CORNERS, LEAVES);
  const flowers = createPlantProgram(FLOWER_CORNERS, FLOWERS);
  const createGroup = (nodes, sprites) => {
    const node = [["end", 3, 3], ["stem", 4, 6], ["ending", 2, 10]];
    return {
      nodes: nodes.buffer,
      sprites: sprites.buffer,
      stems: createShape(stems, nodes, [["start", 3, 0], ...node]),
      leaves: createShape(leaves, nodes, [["leaf", 3, 12], ...node]),
      flowers: createShape(flowers, sprites, [["shape", 4, 0], ["look", 4, 4], ["color", 3, 8]]),
    };
  };
  return {
    kept: createGroup(createBuffer(nodeData, NODE_VALUES), createBuffer(spriteData, SPRITE_VALUES)),
    live: createGroup(createBuffer(liveNodeData, NODE_VALUES), createBuffer(spriteData, SPRITE_VALUES)),
    picture: createPlantProgram(FULL_TARGET, PLANT_PICTURE),
  };
}

function addSprite(x, y, radius, angle, kind, open, petals, burnt, [red, green, blue]) {
  if (spriteCount === MAX_SPRITES) return;
  const i = spriteCount++ * SPRITE_VALUES;
  spriteData[i] = x;
  spriteData[i + 1] = y;
  spriteData[i + 2] = radius;
  spriteData[i + 3] = angle;
  spriteData[i + 4] = kind;
  spriteData[i + 5] = open;
  spriteData[i + 6] = petals;
  spriteData[i + 7] = burnt;
  spriteData[i + 8] = red / 255;
  spriteData[i + 9] = green / 255;
  spriteData[i + 10] = blue / 255;
}

const SEED_COLOR = [176, 245, 96];

function addFlower(flower) {
  const open = getOpenness(flower);
  const pulse = getPulse(flower);
  const isBurnt = flower.end === BURNING;
  const size = flower.size * FLOWER_MARGIN * (0.16 + 0.84 * open) * Math.min(flower.age, 1) *
    (isBurnt ? 1 - (1 - flower.fade) ** 3 : flower.fade) * (0.97 + 0.03 * pulse);
  addSprite(flower.x, flower.y, size, flower.angle, FLOWER_SHAPE, open, flower.petals,
    isBurnt ? 1 - flower.fade : 0, flower.color.map((value) => value * pulse));
}

function collectLiveSprites() {
  spriteCount = 0;
  for (const list of seedsOfChunk.values()) {
    for (const index of list) {
      addSprite((index % WIDTH) + 0.5, Math.floor(index / WIDTH) + 0.5 - 0.4 * UNIT, 2.6 * UNIT,
        (index % 7) * 0.2 - 0.6, SEED_SHAPE, 1, 0, 0, SEED_COLOR);
    }
  }
  for (const { x, y, age, branches } of plants) {
    // The seed shrinks while the plant grows out of it.
    if (age < 240) addSprite(x, y - 0.4 * UNIT, 2.6 * UNIT * (1 - age / 240), 0, SEED_SHAPE, 1, 0, 0, SEED_COLOR);
    for (const branch of branches) {
      if (branch.glow < 0.02) continue;
      const size = (branch.isTendril ? 1.4 : 2.8) * (0.6 + 0.4 * branch.glow) * UNIT;
      addSprite(branch.x, branch.y, size, 0, SPOT, branch.glow * 0.75, 0, 0, TIP_COLOR);
    }
  }
  for (const flower of flowers) if (flower.end !== 0) addFlower(flower);
  for (const { x, y, age, color, phase } of pollen) {
    const visible = Math.min(age * 6, (1 - age) * 2, 1) * (0.75 + 0.25 * Math.sin(phase * 3));
    addSprite(x, y, 1.5 * UNIT, 0, SPOT, visible, 0, 0, color);
  }
}

function collectLiveNodes() {
  liveNodeCount = 0;
  const add = (node) => {
    if (node === undefined || liveNodeCount === MAX_LIVE_NODES) return;
    const first = node * NODE_VALUES;
    liveNodeData.set(nodeData.subarray(first, first + NODE_VALUES), liveNodeCount++ * NODE_VALUES);
  };
  for (const { node } of endingNodes) add(node);
  for (const { branches } of plants) {
    for (const { nodes, isStill } of branches) {
      if (!isStill) for (const node of nodes.slice(-LIVE_TIP)) if (nodeState[node] === ALIVE) add(node);
    }
  }
}

function copyToBuffer(buffer, data, first, count) {
  if (count === 0) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferSubData(gl.ARRAY_BUFFER, first * 4, data, first, count);
}

// Draws stems, leaves and flowers. The target must be as large as the canvas.
function drawPlantShapes({ stems, leaves, flowers: sprites }, nodes, isLive) {
  for (const [{ program, uniforms, shape }, count] of [[stems, nodes], [leaves, nodes], [sprites, spriteCount]]) {
    if (count === 0) continue;
    gl.useProgram(program);
    gl.uniform4f(uniforms.view, view.x, view.y, view.width, view.height);
    gl.uniform2f(uniforms.canvasSize, canvas.width, canvas.height);
    gl.uniform1i(uniforms.hasPuffs, isLive && puffCount > 0 ? 1 : 0);
    if (uniforms.isLive) gl.uniform1i(uniforms.isLive, isLive ? 1 : 0);
    if (uniforms.time) gl.uniform1f(uniforms.time, effectTime);
    gl.uniform1f(uniforms.pixels, view.scale);
    gl.bindVertexArray(shape);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }
}

// Brings the next part of the picture up to date, or all of it if its size has changed.
function updatePlantPicture(group) {
  const { width, height } = canvas;
  let parts = 1;
  if (plantPicture.texture === null || plantPicture.width !== width || plantPicture.height !== height) {
    if (plantPicture.texture !== null) {
      gl.deleteTexture(plantPicture.texture);
      gl.deleteFramebuffer(plantPicture.target);
    }
    plantPicture.texture = createTexture(UNITS.plantPicture, gl.RGBA8, width, height, gl.NEAREST);
    plantPicture.target = createTarget(plantPicture.texture);
    plantPicture.width = width;
    plantPicture.height = height;
    parts = PLANT_PARTS;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, plantPicture.target);
  gl.viewport(0, 0, width, height);
  gl.enable(gl.SCISSOR_TEST);
  gl.clearColor(0, 0, 0, 0);
  for (; parts > 0; parts--) {
    plantPart = (plantPart + 1) % PLANT_PARTS;
    const bottom = Math.floor((height * plantPart) / PLANT_PARTS);
    gl.scissor(0, bottom, width, Math.floor((height * (plantPart + 1)) / PLANT_PARTS) - bottom);
    gl.clear(gl.COLOR_BUFFER_BIT);
    drawPlantShapes(group, nodeCount, false);
  }
  gl.disable(gl.SCISSOR_TEST);
}

function drawPlants() {
  const { kept, live, picture } = renderer.plants;
  collectLiveSprites();
  if (plants.length > 0 || endingNodes.length > 0) plantPicture.partsLeft = PLANT_PARTS;
  if (plantPicture.partsLeft === 0 && spriteCount === 0) return;

  gl.enable(gl.BLEND);
  copyToBuffer(live.sprites, spriteData, 0, spriteCount * SPRITE_VALUES);
  const liveSprites = spriteCount;
  if (plantPicture.partsLeft > 0) { // A few more times after the last plant is gone.
    plantPicture.partsLeft--;
    for (let page = 0; page < changedPages.length; page++) {
      if (changedPages[page] === 0) continue;
      changedPages[page] = 0;
      const first = page * NODE_PAGE * NODE_VALUES;
      copyToBuffer(kept.nodes, nodeData, first, Math.min(NODE_PAGE * NODE_VALUES, nodeData.length - first));
    }
    if (branchesChanged) {
      uploadTexture(UNITS.branches, BRANCH_COLUMNS, MAX_BRANCHES / BRANCH_COLUMNS, gl.RG, gl.FLOAT, branchData);
      branchesChanged = false;
    }
    spriteCount = 0;
    for (const flower of flowers) if (flower.end === 0) addFlower(flower);
    copyToBuffer(kept.sprites, spriteData, 0, spriteCount * SPRITE_VALUES);
    updatePlantPicture(kept);

    // Put it on the screen, from the highest plant down.
    let top = 0;
    while (top < crowd.length && crowd[top] === 0) top++;
    const highest = view.y + (Math.floor(top / crowdWidth) * CROWD_SIZE - 12 * UNIT) * view.scale;
    gl.bindVertexArray(renderer.emptyShape);
    gl.useProgram(picture.program);
    gl.uniform1i(picture.uniforms.hasPuffs, puffCount > 0 ? 1 : 0);
    gl.uniform4f(picture.uniforms.view, view.x, view.y, view.width, view.height);
    gl.uniform2f(picture.uniforms.canvasSize, canvas.width, canvas.height);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, canvas.width, Math.max(Math.ceil(canvas.height - highest), 0));
    runProgram(picture, null, canvas.width, canvas.height);
    gl.disable(gl.SCISSOR_TEST);
  }

  collectLiveNodes();
  copyToBuffer(live.nodes, liveNodeData, 0, liveNodeCount * NODE_VALUES);
  spriteCount = liveSprites;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, canvas.width, canvas.height);
  drawPlantShapes(live, liveNodeCount, true);
  gl.disable(gl.BLEND);
  gl.bindVertexArray(renderer.emptyShape);
}

const ROCKET_VALUES = 14;
const rocketData = new Float32Array(MAX_ROCKETS * ROCKET_VALUES);

function createFireworkRenderer() {
  const createShape = (corners, look, data, stride, divisor, attributes, buffer) => {
    const { program, uniforms } = createProgram(corners, look);
    setTextures(program, uniforms);
    if (uniforms.unit) gl.uniform1f(uniforms.unit, UNIT);
    const shape = gl.createVertexArray();
    gl.bindVertexArray(shape);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    for (const [name, size, offset] of attributes) {
      const attribute = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, stride * 4, offset * 4);
      gl.vertexAttribDivisor(attribute, divisor);
    }
    return { program, uniforms, shape };
  };
  const glints = gl.createBuffer();
  const bodies = gl.createBuffer();
  const glint = [["origin", 4, 0], ["timing", 4, 4], ["shape", 4, 8], ["look", 4, 12]];
  const light = createProgram(FULL_TARGET, BURST_LIGHT);
  setTextures(light.program, light.uniforms);
  return {
    glints, bodies, light,
    trails: createShape(TRAIL_CORNERS, TRAILS, glintData, GLINT_VALUES, 1, glint, glints),
    heads: createShape(HEAD_CORNERS, HEADS, glintData, GLINT_VALUES, 0, glint, glints),
    rockets: createShape(ROCKET_CORNERS, ROCKETS, rocketData, ROCKET_VALUES, 1,
      [["shape", 4, 0], ["look", 4, 4], ["color", 3, 8], ["second", 3, 11]], bodies),
  };
}

function useFireworkProgram({ program, uniforms, shape }) {
  gl.useProgram(program);
  gl.uniform4f(uniforms.view, view.x, view.y, view.width, view.height);
  gl.uniform2f(uniforms.canvasSize, canvas.width, canvas.height);
  gl.uniform1f(uniforms.pixels, view.scale);
  if (uniforms.time) gl.uniform1f(uniforms.time, effectTime);
  gl.bindVertexArray(shape);
}

function drawFireworks() {
  if (rockets.length === 0 && glintCount === 0 && burstLights.length === 0) return;
  const group = renderer.fireworks;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.enable(gl.BLEND);
  if (burstLights.length > 0) drawBurstLight(group.light);

  if (rockets.length > 0) {
    rockets.forEach(collectRocket);
    copyToBuffer(group.bodies, rocketData, 0, rockets.length * ROCKET_VALUES);
    useFireworkProgram(group.rockets);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, rockets.length);
  }
  if (glintCount > 0) {
    copyToBuffer(group.glints, glintData, 0, glintCount * GLINT_VALUES);
    useFireworkProgram(group.trails);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (TRAIL_PARTS + 1) * 2, glintCount);
    useFireworkProgram(group.heads);
    gl.drawArrays(gl.POINTS, 0, glintCount);
  }
  gl.disable(gl.BLEND);
  gl.bindVertexArray(renderer.emptyShape);
}

function collectRocket({ id, x, y, angle, palette, phase, start, time, flight }, i) {
  const row = (MATERIALS.length + palette) * COLORS_PER_ROW;
  const color = getTableColor(row + (((phase * 256) | 0) & 255));
  const second = getTableColor(row + ((((phase + 0.25) * 256) | 0) & 255));
  const fuse = flight !== null ? 0 : id === LIT_FIREWORK ? Math.max(1 - time / FUSE_TIME, 0.02) : 1;
  const size = paused ? 1 : mix(0.4, 1, Math.min((effectTime - start) * 7, 1)); // Does not pop up.
  rocketData.set([x, y, angle, size, fuse, id === LIT_FIREWORK ? 1 : 0, flight !== null ? 1 : 0,
    id === WET_FIREWORK ? 1 : 0, color[0] / 255, color[1] / 255, color[2] / 255,
    second[0] / 255, second[1] / 255, second[2] / 255], i * ROCKET_VALUES);
}

const lightPlaces = new Float32Array(MAX_BURST_LIGHTS * 4);
const lightColors = new Float32Array(MAX_BURST_LIGHTS * 3);

function drawBurstLight({ program, uniforms }) {
  lightPlaces.fill(0);
  let left = WIDTH;
  let right = 0;
  let top = HEIGHT;
  let bottom = 0;
  burstLights.forEach((burstLight, i) => {
    const { x, y, color } = burstLight;
    lightPlaces.set([x, y, getBurstStrength(burstLight)], i * 4);
    lightColors.set([color[0] / 255, color[1] / 255, color[2] / 255], i * 3);
    left = Math.max(Math.min(left, x - BURST_LIGHT_RADIUS), 0);
    right = Math.min(Math.max(right, x + BURST_LIGHT_RADIUS), WIDTH);
    top = Math.max(Math.min(top, y - BURST_LIGHT_RADIUS), 0);
    bottom = Math.min(Math.max(bottom, y + BURST_LIGHT_RADIUS), HEIGHT);
  });
  gl.useProgram(program);
  gl.uniform4fv(uniforms.lights, lightPlaces);
  gl.uniform3fv(uniforms.colors, lightColors);
  gl.uniform2f(uniforms.view, view.x, view.y);
  gl.uniform1f(uniforms.canvasHeight, canvas.height);
  gl.uniform1f(uniforms.pixels, view.scale);
  gl.uniform1i(uniforms.hasLiquid, hasLiquid ? 1 : 0);
  gl.uniform1i(uniforms.hasStone, hasStone ? 1 : 0);
  gl.uniform1i(uniforms.hasPlants, plantPicture.partsLeft > 0 ? 1 : 0);
  gl.bindVertexArray(renderer.emptyShape);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(view.x + left * view.scale, canvas.height - view.y - bottom * view.scale,
    (right - left) * view.scale, (bottom - top) * view.scale);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disable(gl.SCISSOR_TEST);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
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
let dropSteps = 0; // How long single things have been falling while the button is held.
let dropDistance = 0; // The same for moving the brush, in cells.
let strokeX = 0;
let strokeY = 0;
let strokeStart = []; // Cells that were drawn before the direction was clear.

function startStroke() {
  strokeIsUpright = false;
  strokeX = 0;
  strokeY = 0;
  strokeStart = [];
  dropSteps = 0;
  dropDistance = MATERIALS[selectedMaterial].single ? ROCKET_SPACING : DROP_SPACING;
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

// Lets single things fall from random places inside the brush.
const DROP_SPACING = 14 * UNIT;

function dropInto(id, centerX, centerY, count) {
  for (; count > 0; count--) {
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.sqrt(Math.random()) * Math.max(brushSize / 2, 4 * UNIT);
    const x = Math.floor(centerX + Math.cos(angle) * distance);
    const y = Math.floor(centerY + Math.sin(angle) * distance);
    if (canEnter(DENSITY[id], x, y)) setCell(x, y, id);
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
      if (!isInside(x, y)) continue;
      const node = stemNode[y * WIDTH + x] - 1;
      if (node >= 0 && nodeState[node] === ALIVE) cutStem(node); // Nothing grows inside of solids.
      if (cells[y * WIDTH + x] !== selectedMaterial) {
        setCell(x, y, selectedMaterial, pourPhase);
        if (IS_WOOD[selectedMaterial] !== 0) {
          colorIndex[y * WIDTH + x] = selectedMaterial * COLORS_PER_ROW + (strokeIsUpright ? 1 : 0);
          if (strokeX + strokeY < 3 * UNIT) strokeStart.push(y * WIDTH + x);
        }
      }
    }
  }
  eraseRockets(centerX, centerY, radius);
  if (selectedMaterial !== EMPTY) return;
  erasePlants(centerX, centerY, radius);
  for (let i = puffCount - 1; i >= 0; i--) {
    if (Math.hypot(puffX[i] - centerX, puffY[i] - centerY) < radius) removePuff(i);
  }
}

// Draws along a line, so fast mouse moves leave no gaps.
function drawLine(x1, y1, x2, y2) {
  if (selectedForce !== null) {
    if (force === null) return;
    force.dragX += x2 - x1;
    force.dragY += y2 - y1;
    return;
  }
  const length = Math.hypot(x2 - x1, y2 - y1);
  const { spray, air, drops, single } = MATERIALS[selectedMaterial];
  followStroke(x2 - x1, y2 - y1);
  if (single) {
    for (; dropDistance <= length; dropDistance += ROCKET_SPACING) {
      placeRocket(mix(x1, x2, dropDistance / length), mix(y1, y2, dropDistance / length));
    }
    dropDistance -= length;
    return;
  }
  if (drops) {
    dropDistance -= length;
    if (dropDistance > 0) return;
    dropDistance = DROP_SPACING;
    dropInto(selectedMaterial, x2, y2, 1);
    return;
  }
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
  if (selectedForce !== null) {
    if (force === null || !force.isHeld) startForce(selectedForce, cursor);
    return;
  }
  const { spray, air, drops, single } = MATERIALS[selectedMaterial];
  const { x, y } = cursor;
  if (single) {
    if (dropSteps === 0) placeRocket(x, y);
    dropSteps++;
    return;
  }
  if (drops) {
    if (dropSteps === 0) dropInto(selectedMaterial, x, y, drops);
    else if (dropSteps % 30 === 0) dropInto(selectedMaterial, x, y, 1);
    dropSteps++;
    return;
  }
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
  const { left, bottom, width } = canvas.getBoundingClientRect();
  const cellSize = width / WIDTH;
  return { x: (event.clientX - left) / cellSize, y: HEIGHT - (bottom - event.clientY) / cellSize };
}

// Pointer events cover mouse, touch and pen.
canvas.addEventListener("pointerdown", (event) => {
  if (drawingPointer !== null || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId); // Keep tracking outside the canvas.
  closeMenu();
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
  releaseForce();
  // Hide the outline if the pointer is gone: fingers do not hover, and a mouse
  // may have been released outside the canvas.
  const isOverCanvas = document.elementFromPoint(event.clientX, event.clientY) === canvas;
  if (event.pointerType === "touch" || !isOverCanvas) cursor = null;
});

canvas.addEventListener("pointerleave", () => {
  if (drawingPointer === null) cursor = null;
});

// --- Controls --------------------------------------------------------------

const panel = document.getElementById("panel");
const materialButtons = document.getElementById("materials");
const forceButtons = document.getElementById("forces");
const brushControl = document.getElementById("brush");
const brushInput = document.getElementById("brush-size");
const brushValue = document.getElementById("brush-value");
const backgroundButton = document.getElementById("background");
const pauseButton = document.getElementById("pause");
const clearButton = document.getElementById("clear");
const autoButton = document.getElementById("auto");
const fullscreenButton = document.getElementById("fullscreen");
const paletteMenu = document.getElementById("palette-menu");
const paletteButtons = document.getElementById("palettes");
const paletteName = document.getElementById("palette-name");
const backgroundMenu = document.getElementById("background-menu");
const backgroundButtons = document.getElementById("backgrounds");
const fpsCounter = document.getElementById("fps");

let paused = false;

// Marks one button of a group as selected.
function selectButton(selected) {
  for (const button of selected.parentElement.children) {
    button.setAttribute("aria-pressed", button === selected);
  }
}

// Only one tool of both groups is active.
function selectTool(selected) {
  for (const button of [...materialButtons.children, ...forceButtons.children]) {
    button.setAttribute("aria-pressed", button === selected);
  }
  releaseForce();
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

// Small menus that open next to a button of the panel. Only one at a time.
const MENU_GAP = 8; // Pixels to the panel and to the edges of the window.
let openMenu = null; // { menu, button }

function showMenu(menu, button) {
  closeMenu();
  openMenu = { menu, button };
  placeMenu();
  menu.classList.add("is-open");
  button.setAttribute("aria-expanded", true);
}

function closeMenu() {
  if (openMenu === null) return;
  openMenu.menu.classList.remove("is-open");
  openMenu.button.setAttribute("aria-expanded", false);
  openMenu = null;
}

function toggleMenu(menu, button) {
  if (openMenu !== null && openMenu.menu === menu && openMenu.button === button) closeMenu();
  else showMenu(menu, button);
}

// To the right of the panel, or above it if it is at the bottom.
function placeMenu() {
  if (openMenu === null) return;
  const { menu, button } = openMenu;
  const bar = panel.getBoundingClientRect();
  const { left, top, width, height } = button.getBoundingClientRect();
  const isBelow = bar.width > bar.height;
  const x = isBelow ? left + (width - menu.offsetWidth) / 2 : bar.right + MENU_GAP;
  const y = isBelow ? bar.top - menu.offsetHeight - MENU_GAP : top + (height - menu.offsetHeight) / 2;
  const keepInside = (value, size, limit) => Math.max(Math.min(value, limit - size - MENU_GAP), MENU_GAP);
  menu.style.left = `${keepInside(x, menu.offsetWidth, window.innerWidth)}px`;
  menu.style.top = `${keepInside(y, menu.offsetHeight, window.innerHeight)}px`;
}

window.addEventListener("resize", placeMenu);
panel.addEventListener("scroll", placeMenu);

// Dark colors get lighter, so that every icon can be seen on the panel.
function getIconColors(colors) {
  if (colors === MATERIALS[EMPTY].colors) return [[214, 218, 232], [150, 156, 178]];
  const gain = Math.max(190 / Math.max(...colors.flat()), 1);
  return colors.map((color) => color.map((value) => Math.min(Math.round(value * gain), 255)));
}

function createIcon({ colors, icon }) {
  const element = document.createElement("span");
  element.className = "icon";
  // Materials without their own colors show the palette.
  element.style.background = colors ? toCssGradient(getIconColors(colors)) : "var(--palette)";
  element.style.clipPath = icon ? `path(evenodd, "${icon}")` : "circle(9px)";
  return element;
}

function addMaterialButton(id) {
  const { name, colors, palette, single } = MATERIALS[id];
  const hasPalette = !colors || palette === true;
  const button = document.createElement("button");
  button.type = "button";
  button.append(createIcon(MATERIALS[id]), name);
  if (hasPalette) {
    button.classList.add("has-menu");
    button.setAttribute("aria-expanded", false);
    button.setAttribute("aria-controls", paletteMenu.id);
  }
  const select = () => {
    selectedMaterial = id;
    selectedForce = null;
    selectTool(button);
    brushControl.hidden = single !== undefined;
  };
  button.addEventListener("click", () => {
    select();
    if (hasPalette) toggleMenu(paletteMenu, button);
    else closeMenu();
  });
  materialButtons.append(button);
  if (id === selectedMaterial) select();
}

function addForceButton(kind) {
  const button = document.createElement("button");
  button.type = "button";
  button.append(createIcon(kind), kind.name);
  button.setAttribute("aria-pressed", false);
  button.addEventListener("click", () => {
    selectedForce = kind;
    selectTool(button);
    brushControl.hidden = false;
    closeMenu();
  });
  forceButtons.append(button);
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
FORCES.forEach(addForceButton);
for (let index = 0; index < PALETTES.length; index++) addPaletteButton(index);

// Each preview is a small picture of the background itself.
const PREVIEW_WIDTH = 224;
const PREVIEW_HEIGHT = 132;

function addBackgroundButton(index) {
  const { name } = BACKGROUNDS[index];
  const button = document.createElement("button");
  const preview = document.createElement("canvas");
  preview.width = PREVIEW_WIDTH;
  preview.height = PREVIEW_HEIGHT;
  button.type = "button";
  button.append(preview, name);
  button.addEventListener("click", () => {
    selectBackground(index);
    selectButton(button);
  });
  backgroundButtons.append(button);
  if (index === selectedBackground) selectButton(button);
}
for (let index = 0; index < BACKGROUNDS.length; index++) addBackgroundButton(index);

function drawPreviews() {
  if (renderer === null) return;
  const texture = createTexture(UNITS.sky, gl.RGBA8, PREVIEW_WIDTH, PREVIEW_HEIGHT, gl.LINEAR);
  const target = createTarget(texture);
  const image = new ImageData(PREVIEW_WIDTH, PREVIEW_HEIGHT);
  const rows = new Uint8Array(image.data.length);
  const rowSize = PREVIEW_WIDTH * 4;
  gl.bindVertexArray(renderer.emptyShape);
  [...backgroundButtons.children].forEach((button, index) => {
    drawBackground(index, target, PREVIEW_WIDTH, PREVIEW_HEIGHT);
    gl.readPixels(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, rows);
    // The first row is the lowest one.
    for (let y = 0; y < PREVIEW_HEIGHT; y++) {
      image.data.set(rows.subarray(y * rowSize, (y + 1) * rowSize), (PREVIEW_HEIGHT - 1 - y) * rowSize);
    }
    button.firstChild.getContext("2d").putImageData(image, 0, 0);
  });
  gl.deleteTexture(texture);
  gl.deleteFramebuffer(target);
  gl.activeTexture(gl.TEXTURE0 + UNITS.sky); // It has used this place.
  gl.bindTexture(gl.TEXTURE_2D, skyPicture.texture);
}

backgroundButton.addEventListener("click", () => {
  drawPreviews();
  toggleMenu(backgroundMenu, backgroundButton);
});

function updateBrushSize() {
  brushSize = Number(brushInput.value) * UNIT;
  brushValue.textContent = brushInput.value;
}
brushInput.addEventListener("input", updateBrushSize);
updateBrushSize(); // Browsers may restore the old slider position on reload.

pauseButton.addEventListener("click", () => {
  paused = !paused;
  pauseButton.lastElementChild.textContent = paused ? "Play" : "Pause";
  pauseButton.title = paused ? "Play" : "Pause";
  pauseButton.setAttribute("aria-pressed", paused);
});

clearButton.addEventListener("click", clearGrid);

autoButton.addEventListener("click", () => {
  autoMode = !autoMode;
  isDraining = false;
  autoButton.setAttribute("aria-pressed", autoMode);
});

window.addEventListener("keydown", (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === "Escape" && openMenu !== null) {
    openMenu.button.focus();
    closeMenu();
  }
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

// The cursor and the outline of the brush disappear when nobody uses them.
const IDLE_DELAY = 3000; // Milliseconds.
let isIdle = false;
let idleTimer = 0;

function setIdle(value) {
  isIdle = value;
  document.body.classList.toggle("idle", value);
}

function showCursor() {
  setIdle(false);
  clearTimeout(idleTimer);
  idleTimer = setTimeout(setIdle, IDLE_DELAY, true);
}

for (const type of ["pointermove", "pointerdown", "keydown", "focusin"]) {
  window.addEventListener(type, showCursor);
}
showCursor();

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
  const isActive = awakeNext.includes(1) || newStone.includes(1) || ((hasGrains || plants.length > 0 ||
    rockets.length > 0 || glintCount > 0 || force !== null || wave !== null) && !paused);
  quietFrames = isActive || drawingPointer !== null ? 0 : quietFrames + 1;
  if (quietFrames < 180) renderGrid(elapsed / STEP_TIME);
  fadeBackgrounds(elapsed / 1000);
  drawScreen();
}

if (gl) {
  createRenderer();
  requestAnimationFrame(frame);
} else {
  document.body.textContent = "This simulation needs a browser with WebGL 2.";
}
