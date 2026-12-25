# Falling Sand

A small falling sand simulation that runs in the browser. Plain HTML, CSS and
JavaScript, with no libraries and no build step.

## Run it

Double-click `index.html`.

## Controls

| Control | What it does |
| --- | --- |
| Click or touch and drag on the canvas | Draw with the selected material. Hold still to keep pouring. |
| Sand, Water, Wall, Eraser | Choose what to draw. Drawing replaces whatever is already there. |
| Brush | Set the brush size, from 1 to 20 cells. |
| Pause / Resume | Stop and restart the simulation. You can still draw while it is paused. |
| Clear | Empty the canvas. |

## How it works

The world is a grid of 200x150 cells, and each cell holds one material. About
60 times per second, `step()` in `main.js` updates the whole grid:

1. Rows are processed from bottom to top, so a falling column moves together.
2. Each row is scanned left to right or right to left at random, which avoids a
   bias to one side.
3. Each particle follows the movement rule of its material:
   - **Sand** falls down, or else diagonally.
   - **Water** does the same, or else flows sideways.
4. A particle moves by swapping places with a less dense cell. This is why sand
   sinks through water. Both particles are then marked as moved, so neither
   moves again in the same step.

## Add a material

All materials are defined in the `MATERIALS` list at the top of `main.js`. Add
an entry at the end of the list, and its button appears automatically. For
example, oil that floats on water:

```js
{ name: "Oil", color: [120, 84, 48], density: 0.5, spread: 3, update: updateLiquid },
```

| Property | Meaning |
| --- | --- |
| `name` | Button label. |
| `color` | Base color as `[red, green, blue]`. |
| `variation` | Optional. How much the brightness of each particle may differ. |
| `density` | Particles push aside anything less dense. Empty space is 0, water 1, sand 2. |
| `spread` | Liquids only. How many cells they can flow sideways per step. |
| `update` | `updatePowder`, `updateLiquid` or your own function. Leave it out for materials that never move. |

For new behavior, write a function that takes `(x, y, material)`, checks target
cells with `canEnter()` and moves the particle with `swap()`.

## Files

- `index.html`: page structure
- `style.css`: layout and colors
- `main.js`: materials, simulation, rendering and controls
