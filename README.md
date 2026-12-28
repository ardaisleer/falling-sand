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
- **Seed** falls like sand, a few with each click. In water it sprouts and becomes a glowing
  vine. The vine drinks the water it touches, climbs along walls and wood, and opens neon
  flowers. When the water runs out, it waits for more.
- **Firework** is a small rocket, one with each click. Light its fuse with fire, lava or sparks.
  It rises and bursts into a ball, a ring, a willow, a heart or a spiral in the colors of the
  sand palette. Some of its sparks come down as real sand.

Steam, smoke and embers have no button. They appear when materials react:

| When | Then |
| --- | --- |
| Lava touches water | The lava turns into stone, the same as a wall, and the water into steam. |
| Lava or fire touches wood | The wood catches fire. |
| Wood burns | It glows as embers, gives off flames and a little smoke, spreads the fire to wood nearby and disappears. |
| Water touches fire or embers | The fire goes out and makes steam. Charred wood stays behind. |
| Water touches a seed at rest | The seed sprouts. |
| Water touches a vine | The vine drinks it and grows, until it has reached its full size. |
| Fire, embers or lava touch a vine | Fire races along the whole plant and leaves glowing embers and thin smoke. |
| Sand or water falls onto a vine | It slows down and flows around the stems. |
| Fire, embers, lava or sparks touch a firework | Its fuse burns for about a second, then it takes off. It also lights other rockets nearby. |
| A rocket hits a wall or wood | It bursts there. The burst pushes loose sand and water a little, but it breaks nothing and sets nothing on fire. |
| Water touches a firework | The fuse goes out. It works again when it is dry. |
| Steam cools down | It fades, and sometimes turns back into drops of water. |

## Forces

The tools in the "Forces" group move loose materials instead of drawing them.

- **Wind**: drag to blow things in that direction. Faster drags blow harder. Liquids come off in
  drops.
- **Vortex**: hold to swirl everything around the cursor in a glowing spiral. When you let go, it
  flies outward a little and falls.
- **Black hole**: hold to pull things in and swallow them for good. When you let go, it closes with
  a soft burst that returns up to half of the swallowed sand, but only some of a very large amount.

They move sand, water, lava, seeds, fire, smoke and steam. Walls, wood and vines stay where they
are, and what is behind a wall is not reached. Fireworks that are not lit are only pushed a little.
The brush size sets how far a force reaches, and it gets weaker toward the edge. Only the black hole
removes anything.

## Controls

The panel on the left holds all buttons. On an upright phone, it is a strip at the bottom that
scrolls sideways. It never covers the simulation.

| Control | What it does |
| --- | --- |
| Click or touch and drag | Draw with the selected material, or use the selected force. Hold still to keep going. |
| Sand, Firework | Select the material and choose its colors in a small menu. |
| Eraser | Remove anything. The part of a vine above a cut withers. |
| Wind, Vortex, Black hole | Move materials, see Forces. A circle shows how far they reach. |
| Brush | Set the size of the brush and the reach of the forces. Fireworks do not need it. |
| Background | Choose what is behind the simulation. |
| Auto | Let streams of sand pour by themselves. |
| Pause / Play | Stop and continue. You can still draw while it is paused, but forces do nothing. |
| Clear | Empty the screen. |
| Full | Enter or leave fullscreen. |
| F key | Show or hide the FPS counter. |

The simulation always fills the whole area beside the panel. You can resize the window or go
fullscreen at any time without losing anything. A lower window hides the upper part, and it comes
back when the window gets taller again. In a narrower window, everything looks smaller.

Bursts never flash the whole screen. When many rockets are lit at once, they burst one after
the other, less than three per second.

## Backgrounds

- **Night**: dark, with faint stars and a soft moon.
- **Dawn**: pink and lilac, with light mist.
- **Sunny**: blue sky, a warm sun and a few small clouds.
- **Cloudy**: layers of gray clouds that drift slowly.
- **Sunset**: orange, pink and purple, with a low sun.
- **Aurora**: a dark sky with slow green and purple waves. This is the default.

They only change the look, never the simulation. Your choice is remembered for the next visit.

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
- `drops`: use this instead of `spray` for single things, like seeds.
- `update`: how it moves, `updatePowder` or `updateLiquid`. Leave it out if it never moves.
- `icon`: the shape on its button, as an SVG path. Leave it out for a circle.

To make it react with something, add a line to the `REACTIONS` table right below. For
example, this lets lava slowly melt walls:

```js
{ when: "Lava", meets: "Wall", chance: 0.001, otherInto: "Lava" },
```

The comments above both lists explain all other options. Backgrounds work the same way: each one is
an entry in the `BACKGROUNDS` list. The tools for forces are in the `FORCES` list.
