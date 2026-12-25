# Falling Sand

A calm, glowing falling sand simulation that runs in the browser. Plain HTML,
CSS and JavaScript, with no libraries and no build step.

## Run it

Double-click `index.html`. The browser needs WebGL 2, which all current browsers have.

## Controls

| Control | What it does |
| --- | --- |
| Click or touch and drag | Draw with the selected material. Hold still to keep pouring. |
| Sand, Water | Pour loose particles. They never replace anything heavier, so walls stay intact. |
| Wall, Eraser | Draw a solid shape that replaces whatever is there. |
| Colored circles | Choose the palette for new sand. Neon Mix moves slowly through all neon colors. There are also Neon Green, Hot Pink, Electric Yellow, Neon Orange, Ultraviolet, Aurora, Sunset, Candy and Classic Sand. Sand that is already there keeps its colors. |
| Brush | Set the brush size, from 1 to 60. The outline at the cursor shows it. |
| Auto | Let a few streams pour by themselves. When the sand gets close to the top, it drains through the floor and starts again. |
| Pause / Resume | Stop and restart the simulation. You can still draw while it is paused. |
| Clear | Empty the screen. |
| Corners icon | Enter or leave fullscreen. |
| F key | Show or hide the FPS counter. |

The toolbar fades out after three seconds without input. Move the mouse, touch
the screen or press a key to bring it back.

## How it works

The world is a grid of up to 518,400 cells. It is created once, in the shape of
the screen, and never changes after that. Each cell covers 2x2 screen pixels, so
a 1920x1080 screen gets a grid of 960x540 cells. Larger screens use 3x3 pixels or
more, because the number of cells is limited by `MAX_CELLS`. Each cell holds one
material, and all cell data is stored in typed arrays.

Speeds, the brush size and the amount that is poured are given in units instead of
cells. A screen always holds 480x270 units, or the same area in another shape, so
the simulation looks the same on every grid.

Resizing the window only scales the picture. It keeps its proportions and stays
centered, and the space around it is filled with the same background. In
fullscreen the picture fills the whole screen.

### Physics

Physics runs in fixed steps, 60 per second, no matter how fast the screen
refreshes. In `step()`:

1. Rows are processed from bottom to top, so a falling column moves together.
   Each row is scanned in a random direction to avoid a bias to one side.
2. Each particle follows the movement rule of its material:
   - **All particles** accelerate as they fall, up to a maximum speed. Every cell
     along the path is checked, so nothing passes through walls.
   - **Sand** may splash when it lands hard. It then tumbles down slopes and
     rolls until friction stops it.
   - **Water** flows toward the nearest lower spot. If there is none it stays
     still, so a level surface does not jitter. Pressure pushes it out of open
     sides at every height, faster the deeper it is. So it pours over the edge of
     a wall or out of a hole.
   - Only particles that are `grounded`, with no gap below them down to the floor
     or a wall, can carry others. Particles in mid-air never do, even if they
     block each other, so nothing piles up in the air.
   - Sand that falls into water pushes it aside, to the surface beside the sand.
     Otherwise the water would climb up inside the falling sand.
3. A particle moves by swapping places with a less dense cell. This is why sand
   sinks through water. Each particle takes one turn per step.

After that, `levelPools()` evens out the surface of every moving pool by taking
particles from its highest columns to its lowest ones. Only water that is really
connected counts as one pool, so nothing passes through walls. While you move the
mouse, only a limited amount of water is poured per step.

The grid is divided into chunks of 16x16 cells. Chunks where nothing happens are
skipped until something moves in or next to them. In the other chunks, particles
that are enclosed on all sides are skipped too. If a step takes too long, the
simulation runs in slow motion instead of dropping frames.

### Color and light

- While you pour, the color moves slowly through the palette and back. Each grain
  keeps the color it was poured with, which creates the layers.
- Each grain has a heat value. It is high while the grain falls and fades after it
  settles, so grains shine first and then cool down to a soft, permanent glow.
- `renderGrid()` draws one pixel per cell, but only in chunks that have changed. The
  result is scaled up without smoothing, so every grain has crisp edges.
- The light of all grains is collected in a much smaller image, and `updateLight()`
  blurs it. The grains themselves are never blurred. Light follows its sources with
  a short delay, so it never flickers. `RESTING_GLOW` sets the strength of the glow
  of settled sand.
- Blue is reserved for water. No sand palette uses it.

### Water, stone and WebGL

The final picture is put together on the graphics card with WebGL 2, in this order:

1. `BLUR_ROWS` and `BLUR_COLUMNS` measure how much liquid is around each cell. The
   edge of the liquid is where this amount crosses a limit. This turns separate
   particles into smooth surfaces, streams and drops. Only chunks that have changed
   are measured again.
2. `LIQUID_COLORS` calculates the colors inside: turquoise near the surface and
   deeper blue below, with slowly moving light, rays, a soft sheen and the glow of
   the sand. Falling water gets bright edges and moving streaks. Steps 1 and 2 are
   smooth, so half the size of the grid is enough for them.
3. `STONE_ROWS`, `STONE_COLUMNS` and `STONE_PICTURE` draw the walls as stone, with
   smooth outlines, lighter tops and darker undersides. They only run where a wall
   was drawn or erased, and the result is kept. Its pattern, `STONE_SURFACE`, is
   drawn once at the start, so it never moves or flickers.
4. `getScreenShader()` returns the shader that runs for every pixel of the screen. It
   cuts a sharp edge around the liquid and combines it with the background, the
   glow, the stone and the grains. Sand lights up the stone close to it. Grains are
   drawn last, so they keep their full color under water.
5. `BUBBLES` draws the bubbles that rise where sand falls in, and `OUTLINE` draws the
   circle around the brush.

Waves, ripples and bubbles are only drawn. They do not take part in the physics, so
still water sleeps and costs almost no time.

## Add a material

All materials are defined in the `MATERIALS` list at the top of `main.js`. Add
an entry at the end of the list, and its button appears automatically. For
example, oil that floats on water, and snow:

```js
{ name: "Oil", colors: [[214, 160, 84], [84, 48, 28]], density: 0.5, liquid: true, spray: 1.6, spread: 6, update: updateLiquid },
{ name: "Snow", colors: [[222, 222, 226], [250, 250, 252]], density: 0.8, glow: true, spray: 0.7, update: updatePowder },
```

| Property | Meaning |
| --- | --- |
| `name` | Button label. |
| `colors` | Two `[red, green, blue]` colors. Grains and solids get a random blend that stays with each particle. Liquids go from the first color near the surface to the second one deep down. Leave it out to use the selected palette. |
| `density` | Particles push aside anything less dense. Empty space is 0, water 1, sand 2. |
| `glow` | `true` makes particles shine while they fall and keep a soft glow after they settle. |
| `liquid` | `true` draws the material as one smooth body with moving light. |
| `stone` | `true` draws the material as smooth rock in a mix of its two colors. |
| `spray` | How much the brush pours. Leave it out to draw a solid shape. |
| `splash` | Optional. Chance (0 to 1) that a particle bounces after a hard landing. |
| `spread` | Liquids only. How far they can flow sideways per step, in units. |
| `update` | `updatePowder`, `updateLiquid` or your own function. Leave it out for materials that never move. |

For new behavior, write a function that takes `(x, y, material)`. Check target
cells with `canStep()` and move the particle with `move()`. If the particle waits
but should be updated again in the next step, call `wake(x, y)`.

## Add a palette

Add an entry with a name and at least two colors to the `PALETTES` list in
`main.js`. Its button appears automatically. The brightness varies slightly from
grain to grain by itself, so even a palette with very similar colors shows layers.

## Files

- `index.html`: page structure
- `style.css`: layout and colors
- `main.js`: materials, palettes, simulation, rendering and controls
