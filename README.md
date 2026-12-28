# Falling Sand

A calm, glowing falling sand simulation for the browser, written in plain JavaScript.

> **Work in progress.** More materials are coming.

## Run it

Download the project and open `index.html` in a browser with WebGL 2. There is nothing
to install or build.

## Materials

- **Sand** falls, piles up and glows. It sinks in water and lava.
- **Water** flows, levels out and runs through gaps.
- **Wall** is solid stone. It never moves.
- **Lava** is a thick, slow, glowing liquid. It sinks in water.
- **Wood** is solid and burns.
- **Fire** rises, flickers and dies out quickly without wood.

Steam, smoke and embers have no button. They appear when materials react:

| When | Then |
| --- | --- |
| Lava touches water | The lava turns into stone, the same as a wall, and the water into steam. |
| Lava or fire touches wood | The wood catches fire. |
| Wood burns | It glows as embers, gives off flames and a little smoke, spreads the fire to wood nearby and disappears. |
| Water touches fire or embers | The fire goes out and makes steam. Charred wood stays behind. |
| Steam cools down | It fades, and sometimes turns back into drops of water. |

## Controls

| Control | What it does |
| --- | --- |
| Click or touch and drag | Draw with the selected material. Hold still to keep pouring. |
| Eraser | Remove anything. |
| Colored circles | Choose the colors of new sand. |
| Brush | Set the brush size. |
| Auto | Let streams of sand pour by themselves. |
| Pause / Resume | Stop and continue. You can still draw while it is paused. |
| Clear | Empty the screen. |
| Corners icon | Enter or leave fullscreen. |
| F key | Show or hide the FPS counter. |

The toolbar fades out after three seconds. Move the mouse, touch the screen or press a
key to bring it back.

## Add a material

Add an entry at the end of the `MATERIALS` list in `main.js`. Its button appears by
itself. For example, oil that floats on water:

```js
{ name: "Oil", colors: [[214, 160, 84], [84, 48, 28]], density: 0.5, liquid: true, spray: 1.6, spread: 6, update: updateLiquid },
```

The main properties:

- `colors`: two `[red, green, blue]` colors to blend.
- `density`: heavier particles sink through lighter ones. Water is 1, sand is 2.
- `spray`: how much the brush pours. Leave it out to draw a solid shape.
- `update`: how it moves, `updatePowder` or `updateLiquid`. Leave it out if it never moves.

To make it react with something, add a line to the `REACTIONS` table right below. For
example, this lets lava slowly melt walls:

```js
{ when: "Lava", meets: "Wall", chance: 0.001, otherInto: "Lava" },
```

The comments above both lists explain all other options.
