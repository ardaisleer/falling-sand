# Falling Sand

A smooth falling sand simulation that runs in the browser. Plain HTML, CSS and
JavaScript, with no libraries and no build step.

## Run it

Double-click `index.html`.

## Controls

| Control | What it does |
| --- | --- |
| Click or touch and drag on the canvas | Draw with the selected material. Hold still to keep pouring. |
| Sand, Water | Spray loose particles. They never replace anything heavier, so walls stay intact. |
| Wall, Eraser | Draw a solid shape that replaces whatever is there. |
| Brush | Set the brush size, from 1 to 60 cells. The outline at the cursor shows it. |
| Pause / Resume | Stop and restart the simulation. You can still draw while it is paused. |
| Clear | Empty the canvas. |
| F key | Show or hide the FPS counter. |

## How it works

The world is a grid of 480x270 cells (270x480 if the window is taller than it is
wide when the page loads). Each cell holds one material, and all cell data is
stored in typed arrays.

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

### Rendering

`renderGrid()` colors one image with one pixel per cell, and `drawScreen()`
scales it up smoothly.

- Liquid cells are blurred into one soft shape. Their color depends on the depth
  below the surface.
- Moving particles leave a short fading trail.
- The glow is a blurred copy of the image, added on top before scaling.

## Add a material

All materials are defined in the `MATERIALS` list at the top of `main.js`. Add
an entry at the end of the list, and its button appears automatically. For
example, oil that floats on water:

```js
{ name: "Oil", colors: [[214, 160, 84], [84, 48, 28]], density: 0.5, liquid: true, spray: 2, spread: 6, update: updateLiquid },
```

| Property | Meaning |
| --- | --- |
| `name` | Button label. |
| `colors` | Two `[red, green, blue]` colors. Grains and solids get a random blend that stays with each particle. Liquids go from the first color at the surface to the second one deep down. |
| `density` | Particles push aside anything less dense. Empty space is 0, water 1, sand 2. |
| `liquid` | `true` draws the material as one soft, continuous body. |
| `spray` | How much the brush sprays. Leave it out to draw a solid shape. |
| `splash` | Optional. Chance (0 to 1) that a particle bounces after a hard landing. |
| `spread` | Liquids only. How many cells they can flow sideways per step. |
| `update` | `updatePowder`, `updateLiquid` or your own function. Leave it out for materials that never move. |

For new behavior, write a function that takes `(x, y, material)`. Check target
cells with `canStep()` and move the particle with `move()`. If the particle waits
but should be updated again in the next step, call `wake(x, y)`.

## Files

- `index.html`: page structure
- `style.css`: layout and colors
- `main.js`: materials, simulation, rendering and controls
