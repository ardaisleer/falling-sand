# Falling Sand

A calm, glowing falling sand simulation that runs in the browser. Plain HTML,
CSS and JavaScript, with no libraries and no build step.

## Run it

Double-click `index.html`.

## Controls

| Control | What it does |
| --- | --- |
| Click or touch and drag | Draw with the selected material. Hold still to keep pouring. |
| Sand, Water | Pour loose particles. They never replace anything heavier, so walls stay intact. |
| Wall, Eraser | Draw a solid shape that replaces whatever is there. |
| Colored circles | Choose the palette for new sand: Aurora, Sunset, Ocean, Candy or Classic Sand. Sand that is already there keeps its colors. |
| Brush | Set the brush size, from 1 to 60 cells. The outline at the cursor shows it. |
| Auto | Let a few streams pour by themselves. When the sand gets close to the top, it drains through the floor and starts again. |
| Pause / Resume | Stop and restart the simulation. You can still draw while it is paused. |
| Clear | Empty the screen. |
| Corners icon | Enter or leave fullscreen. |
| F key | Show or hide the FPS counter. |

The toolbar fades out after three seconds without input. Move the mouse, touch
the screen or press a key to bring it back.

## How it works

The world is a grid of about 130,000 cells. It is created once, in the shape of
the screen (480x270 on a 16:9 screen), and never changes after that. Each cell
holds one material, and all cell data is stored in typed arrays.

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
     sides faster the higher it stands, so tall columns collapse quickly.
3. A particle moves by swapping places with a less dense cell. This is why sand
   sinks through water. Each particle takes one turn per step.

The grid is divided into chunks of 16x16 cells. Chunks where nothing happens are
skipped until something moves in or next to them.

### Color and light

- While you pour, the color moves slowly through the palette and back. Each grain
  keeps the color it was poured with, which creates the layers.
- Each grain has a heat value. It is high while the grain falls and fades after it
  settles, so grains shine first and then cool down to a soft, permanent glow.
- `renderGrid()` colors every cell and collects the light of all grains in a much
  smaller image. `updateLight()` blurs that light and `combineImage()` adds it on
  top. Light follows its sources with a short delay, so it never flickers.
- Water and air receive all of the light, but grains only a part of it. This keeps
  the color bands of big piles clear. `RESTING_GLOW` sets the strength of the glow
  of settled sand.
- Liquid cells are blurred into one soft shape. Ripples move its surface up and
  down when something falls in. They only change the picture, not the physics.

## Add a material

All materials are defined in the `MATERIALS` list at the top of `main.js`. Add
an entry at the end of the list, and its button appears automatically. For
example, oil that floats on water, and snow:

```js
{ name: "Oil", colors: [[214, 160, 84], [84, 48, 28]], density: 0.5, liquid: true, spray: 1.6, spread: 6, update: updateLiquid },
{ name: "Snow", colors: [[200, 214, 236], [240, 246, 255]], density: 0.8, glow: true, spray: 0.7, update: updatePowder },
```

| Property | Meaning |
| --- | --- |
| `name` | Button label. |
| `colors` | Two `[red, green, blue]` colors. Grains and solids get a random blend that stays with each particle. Liquids go from the first color at the surface to the second one deep down. Leave it out to use the selected palette. |
| `density` | Particles push aside anything less dense. Empty space is 0, water 1, sand 2. |
| `glow` | `true` makes particles shine while they fall and keep a soft glow after they settle. |
| `liquid` | `true` draws the material as one soft, continuous body. |
| `spray` | How much the brush pours. Leave it out to draw a solid shape. |
| `splash` | Optional. Chance (0 to 1) that a particle bounces after a hard landing. |
| `spread` | Liquids only. How many cells they can flow sideways per step. |
| `update` | `updatePowder`, `updateLiquid` or your own function. Leave it out for materials that never move. |

For new behavior, write a function that takes `(x, y, material)`. Check target
cells with `canStep()` and move the particle with `move()`. If the particle waits
but should be updated again in the next step, call `wake(x, y)`.

## Add a palette

Add an entry with a name and at least two colors to the `PALETTES` list in
`main.js`. Its button appears automatically.

## Files

- `index.html`: page structure
- `style.css`: layout and colors
- `main.js`: materials, palettes, simulation, rendering and controls
