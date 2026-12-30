# Falling Sand

![Neon sand pours onto a dune beside a pond with glowing flowers and a lava fall, while fireworks burst under an aurora](images/hero.gif)

A calm, glowing sandbox for the browser. Pour neon sand, water and lava, grow vines, light
fireworks, and watch what happens when they meet.

### **[▶ Play it in your browser](https://ardaisleer.github.io/falling-sand/)**

Written in plain JavaScript and WebGL 2, without libraries or a build step.

| ![Fireworks in many shapes rain neon sand onto dunes](images/fireworks.jpg) | ![Lava runs down a volcano into the sea and steam rises](images/lava.jpg) |
| :---: | :---: |
| Fireworks that rain neon sand | Lava turning to stone in the sea |
| ![Vines with neon flowers grow from ponds and stone bowls](images/garden.jpg) | ![Three streams of sand build dunes with neon layers](images/layers.jpg) |
| A garden of glowing vines | Layers of neon sand |

## Features

- **Eight materials**: sand, water, wall, lava, wood, fire, seeds and fireworks. Steam, smoke and
  embers appear when they react.
- **Ten sand palettes**: the color shifts while you pour, so every dune gets its own layers.
- **Living vines**: seeds sprout in water, climb along walls and open neon flowers.
- **Fireworks**: they burst into balls, rings, willows, hearts and spirals, and some of the sparks
  land as real sand.
- **Forces**: blow things around with wind, swirl them in a vortex or feed them to a black hole.
- **Six backgrounds**: Night, Dawn, Sunny, Cloudy, Sunset and Aurora.
- **Any screen**: it fills the window, keeps your scene when you resize it, and works with mouse and
  touch.
- **Easy on the eyes**: bursts never flash the whole screen and follow one another at a calm pace.

## Reactions

| When | Then |
| --- | --- |
| Lava touches water | The lava turns into stone and the water into steam. |
| Lava or fire touches wood | The wood catches fire. |
| Wood burns | It glows as embers, gives off flames and smoke, spreads the fire and disappears. |
| Water touches fire or embers | The fire goes out and makes steam. Charred wood stays behind. |
| Steam cools down | It fades, and sometimes turns back into drops of water. |
| Water touches a seed | The seed sprouts once it lies still. |
| Water touches a vine | The vine drinks it and grows until it has reached its full size. |
| Fire, embers or lava touch a vine | Fire races along the whole plant and leaves embers and smoke. |
| Sand or water falls onto a vine | It slows down and flows around the stems. |
| Fire, embers, lava or sparks touch a firework | Its fuse burns for about a second, then it takes off. |
| Water touches a firework | The fuse goes out. It works again when it is dry. |
| A rocket hits a wall or wood | It bursts there, without breaking anything. |

Sand sinks in water and lava, and lava sinks in water.

## Controls

| Control | What it does |
| --- | --- |
| Click or touch, and drag | Draw with the selected material or use the selected force. Hold still to keep going. |
| Sand, Firework | Select the material and choose its colors. |
| Eraser | Remove anything. |
| Wind | Drag to blow loose things in that direction. Faster drags blow harder. |
| Vortex | Hold to swirl things around the cursor. Let go to fling them outward. |
| Black hole | Hold to swallow things. Let go, and part of the sand bursts out again. |
| Brush | Set the size of the brush and the reach of the forces. |
| Background | Choose the sky. It is remembered for your next visit. |
| Auto | Let streams of sand pour by themselves. |
| Pause / Play | Stop and continue. You can still draw while it is paused. |
| Clear | Empty the screen. |
| Full | Enter or leave fullscreen. |
| F key | Show or hide the FPS counter. |

Forces move everything that is loose. Walls, wood and vines stay where they are.

## Run it yourself

1. Download or clone this repository.
2. Open `index.html` in a browser with WebGL 2, which includes all current ones.

There is nothing to install.

## Add a material

Add an entry at the end of the `MATERIALS` list in `main.js`. Its button appears by itself. For
example, oil that floats on water:

```js
{ name: "Oil", colors: [[214, 160, 84], [84, 48, 28]], density: 0.5, liquid: true, spray: 1.6, spread: 6, update: updateLiquid },
```

| Property | Meaning |
| --- | --- |
| `colors` | Two `[red, green, blue]` colors to blend. |
| `density` | Heavier particles sink through lighter ones. Water is 1, sand is 2. |
| `update` | How it moves: `updatePowder` or `updateLiquid`. Leave it out if it never moves. |
| `spray` | How much the brush pours. Leave it out to draw a solid shape. |
| `drops` | Use this instead of `spray` for single things, like seeds. |
| `icon` | The shape on its button, as an SVG path. Leave it out for a circle. |

To make it react with something, add a line to the `REACTIONS` table right below. For example, this
lets lava slowly melt walls:

```js
{ when: "Lava", meets: "Wall", chance: 0.001, otherInto: "Lava" },
```

The comments above both lists explain all other options. Backgrounds and forces work the same way,
in the `BACKGROUNDS` and `FORCES` lists.
