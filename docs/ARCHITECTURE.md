# Architecture

This is the technical guide to The Galleal Age. It is for programmers.

The game is a first-person puzzle game in the browser. It uses [three.js](https://threejs.org/) and has no build step. The code builds all geometry when the game starts. All sound is synthesised with the Web Audio API.

## Run the game

Start a static web server in the project folder. Any static server works. For example:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000/`. Do not open `index.html` directly from the disk. Browsers do not load JavaScript modules from a file.

[index.html](../index.html) gets two things from the internet:

| Item | Source |
| --- | --- |
| three.js 0.170.0 | jsDelivr CDN, through the import map (the name `three`) |
| Fonts "Architects Daughter" and "IM Fell DW Pica" | Google Fonts |

The tests are Playwright scripts in [tests/](../tests/). The script [tests/run-all.sh](../tests/run-all.sh) starts its own server and runs the list in [tests/tests.txt](../tests/tests.txt). The tests need Node.js, Playwright and Python 3.

## Folders

| Folder | Contents |
| --- | --- |
| [js/](../js/) | All game code |
| [tx/](../tx/) | Baked textures (WebP) |
| [ink/](../ink/) | Transparent cut-outs of the drawings |
| [scans/](../scans/) | Page pictures that the game shows |
| [drawings/](../drawings/) | The original scans |
| [tools/](../tools/) | Python scripts that bake textures and cut the scans |
| [screenshots/](../screenshots/) | Pictures of the game |

## Module dependencies

Each arrow means "imports from". The diagram comes from the `import` lines. [text.js](../js/text.js) imports nothing. [mode.js](../js/mode.js) also imports nothing. [light.js](../js/light.js) imports only three.js.

```mermaid
graph LR
  main --> core & world & game & text & post & power & greenrock & iron & life & flow & ages & lod & mode
  ages --> core & world & game & power & flora
  power --> core & world & game & flora
  greenrock --> core & world & game & flora & power
  iron --> core & world & game & power & greenrock
  life --> core & world & game & flora & post & lod
  flora --> core & world & game & post & lod
  flow --> core & world
  game --> core & world & text
  post --> core & lod
  world --> core
  lod --> core
  core --> three & mode & light
  light --> three
```

## Start sequence

[js/main.js](../js/main.js) controls the start.

1. The imports run. [core.js](../js/core.js) makes the renderer, the scene, the camera, the sky and the sea. [game.js](../js/game.js) adds the input listeners. The island modules make their `Island` objects.
2. `boot()` calls the builders in this order: `buildPower`, `buildGreen`, `buildIron`, `buildSpiral`, `buildShaft`, `buildRuin`. The title button shows the progress.
3. `landings()` joins each bridge end to the shore.
4. `landscape()` computes drainage and trails.
5. `life()` adds plants and animals.
6. `depthFirst()` prepares the depth pass for large rocks. The light picture calls `simpler()` in its place, and then builds all shaders (`compileAsync`).
7. `boot()` gives each portal pad a zone and a facing direction. It also sets the three holes in the sea (`U.uHole`).
8. It waits for the textures, for 16 seconds at most.
9. It reads the save and enables the title buttons. The camera holds a fixed title view (`G.pin`).
10. `go()` restores the state and starts play.

`loop()` then runs once for each frame. It calls `G.frame(dt, t)` and then `render(dt)`. It limits `dt` to 0.05 seconds.

## The files in js/

### core.js

Shared base: renderer, sky, sea, materials and geometry helpers.

| Group | Main exports |
| --- | --- |
| Maths | `clamp`, `lerp`, `smooth`, `rng`, `noise`, `fbm`, `fbmN`, `ridge`, `warp`, `sdPoly`, `dLine` |
| Renderer | `LOW`, `canvas`, `renderer`, `scene`, `camera`, `sun`, `hemi` |
| Textures | `tex`, `tile`, `ink`, `canvasTex`, `loading` |
| Sky and sea | `U` (shared uniforms), `skyMat`, `seaMat`, `sea`, `reflect` |
| Materials | `mat`, `M`, `glow`, `inkMat`, `outdoors` |
| Geometry | `merge`, `geo`, `box`, `cyl`, `ball`, `lathe`, `prism`, `tube`, `stick`, `worn`, `crust`, `boulder` |

`LIGHT` is true when the light picture is on (see [The light picture](#the-light-picture)). `LOW` is true on small screens. Then the game uses smaller textures, a smaller shadow map and less grass.

### world.js

Islands, the walker and shared machines.

| Export | Purpose |
| --- | --- |
| `Island`, `islands` | Build and find islands |
| `spring`, `onTick`, `settle`, `step` | Movement of machines and per-frame functions |
| `hot`, `hots` | Things that you can click |
| `me`, `floorAt`, `walk`, `fall`, `probe` | The walker |
| `lever`, `door`, `powerHouse`, `conduit` | Shared machine parts |
| `pad`, `pads` | Portal pads |
| `bridge`, `landings`, `ways` | Suspension bridges and their landings |
| `whirlpool`, `torch`, `brazier`, `lamps` | Water and fire |
| `walls`, `floors`, `doors` | Lists that other modules read |

### game.js

State, save, sound, light, input, pages, maps and travel.

| Export | Purpose |
| --- | --- |
| `S`, `save`, `read`, `restore`, `wipe` | State and saving |
| `audioOn`, `sfx`, `mute`, `hums` | Sound and machine hum |
| `ZONES`, `zone`, `enter` | Places and their light |
| `say`, `gotPage`, `showPage`, `showMap`, `hint`, `bag` | Text, pages, maps and hints |
| `transit`, `link`, `blackout`, `climb`, `run`, `wait`, `put`, `putAt`, `locked`, `unlock`, `relock` | Travel and scripted movement |
| `views`, `hold` | Hold up a drawing against the world |
| `frame`, `start`, `pin`, `busy`, `keys` | Frame update and input |

### text.js

`PAGES` holds the pages that the player collects. `HINTS` holds the hints. `CREDITS` holds the credit lines. In `PAGES`, the comment `SJT` marks text that is copied from the 2001 pages.

### power.js

`buildPower(goPad)` builds the Island of Power. It also exports the rock material (`land`, `LAND`), the island object `P`, the helpers `main` and `book`, and `petal`. It sends `tufts` from [flora.js](../js/flora.js) on to other modules.

### greenrock.js

`buildGreen(goPad)` builds Greenrock Island. It exports `LANDG` (the land colours) and `GR` (the island object). [iron.js](../js/iron.js) uses `GR`.

### iron.js

`buildIron(goPad)` builds Iron Island and the rooms below the sea. It has its own shape tools, for example a smooth surface from a distance function. It also exports `IR` and `ironOn`.

### ages.js

`buildSpiral(goPad)` builds Observatory Island (the code name is `spiral`). `buildShaft()` builds the inside of the spiral. `buildRuin()` builds the Ruin Age.

### flora.js

Grass, stones, moss, reeds, vines, stems and conifers. Main exports: `survey`, `habitat`, `tufts`, `sow`, `ground`, `bough`, `root`, `pines`, `leaves`, `leafMat`, `wind`.

### life.js

Trees, ferns, lantern flowers and animals. `life()` is the entry point. It also exports `deepState` and `walkState`, which give the state of two animals. No module imports them.

### flow.js

`landscape()` is the only export. See [Drainage and trails](#drainage-and-trails).

### post.js

The final picture. Main exports: `render`, `Q` (quality state), `size`, `ratio`, `depthFirst`, `noMirror` (objects that do not appear in the water).

### lod.js

Levels of detail: `pair`, `detail` and `simpler`.

### mode.js

Chooses the full or the light picture before anything is built. Main exports: `LIGHT`, `APPLE`, `CHOSEN`, `GPU`, `weak`, `change`.

### light.js

The shaders of the light picture. Main exports: `simple`, `chunks`, `sky`, `sea`, `surface`.

### main.js

Start, the portal pad rules (`goPad`) and the main loop.

## State and springs

All progress is in one object, `S`, in [game.js](../js/game.js). The function `FRESH()` lists each field and its start value. Examples are `gen` (small generator), `main` (main power) and `spikes` (temple trap).

A machine does not move itself when the player clicks it. The click changes `S`. A spring reads `S` and moves the parts.

```js
spring(target, apply, rate = 2.5, linear = false)
```

- `target()` returns the wanted value, usually 0 or 1.
- `apply(v, dv)` puts the value on the 3D objects. `dv` is the change in this step.
- `rate` is the speed. A linear spring moves `rate` units in each second. Other springs slow down near the target.

`step(dt, t)` updates all springs. Then it calls all `onTick` functions.

A new spring has no value. In its first step it jumps to the target. `restore()` calls `settle()`, which removes all values. Thus a loaded game shows each machine in its saved position at once, with no animation.

## Saving

`save()` writes `S` as JSON to `localStorage` under the key `galleal-age-1`. It first adds the position of the walker (`S.pos`) and the zone (`S.zone`).

The game saves:

- every 5 seconds during play,
- after each use of a hot spot,
- after portal travel, linking and climbing,
- when the player gets a page.

`read()` accepts only data with `v: 1`. `restore()` puts the data on top of `FRESH()`, so a new field gets its start value in an old save. `wipe()` removes the save. If the browser does not permit storage, the game continues without a save.

`save()` and `boot()` also look for `window.claude.hot`. This is an optional hook that a host page can supply. A normal browser does not have it.

## Islands

`new Island(name, ox, oz, realm = 'main')` makes a group in the scene at the position `(ox, oz)`. All builder coordinates are local to the island.

The island maps are 1008 pixels wide. `isl.P(mx, my)` changes a map pixel to metres: 10 pixels are 1 m, and north is up. `isl.poly(list)` does this for a list. Thus you can trace a shape directly from a map.

| Island | Offset (x, z) | Realm |
| --- | --- | --- |
| `power` | 0, 0 | `main` |
| `green` | 202, -70 | `main` |
| `iron` | 260, -210 | `main` |
| `spiral` | -29, 118 | `main` |
| `shaft` | 2000, 0 | `shaft` |
| `ruin` | -2000, 0 | `ruin` |

### How an island is built and merged

| Method | Use |
| --- | --- |
| `add(geometry, material, x, y, z, ry, ...)` | A fixed part. It goes into a list for its material. |
| `dyn(geometry, material, x, y, z, parent)` | A part that moves or that you can click. It stays a separate mesh. |
| `node(x, y, z, ry, parent)` | An empty group, for example a hinge |
| `decal(texture, w, h, x, y, z, ry, options)` | A drawing on a surface |
| `terrain(bounds, res, h, material, skip, tag)` | Land from a height function |
| `cave({ d, floor, ceil, bounds, ... })` | A hollow space from a distance function |
| `lamp(x, y, z, options)` | A lamp or a flame |
| `bake()` | Merge the fixed parts |

`bake()` merges all geometry of one material into one mesh. This keeps the number of draw calls low. Each builder calls `bake()` near its end.

Lamps are data. The game has a pool of 8 point lights. It gives them to the lamps that are most important near the camera (`lights()` in [game.js](../js/game.js)).

## Walking

The game has no physics engine. The walker uses floors and walls. Both are simple lists in [world.js](../js/world.js).

### Floors

A floor is a function `fn(x, z, y)` with a bounding box. It returns a height, or `null`. `floorAt(x, z, y)` returns the highest floor that is not more than 0.56 m above `y`. This permits steps and stops high ledges.

| Method | Floor type |
| --- | --- |
| `flat(poly, y)` | Flat polygon |
| `disc(x, z, r, y)` | Disc |
| `ramp(a, ya, b, yb, w)` | Ramp between two points |
| `steps(...)` | Stair blocks plus a ramp |
| `floor(fn, bounds, tag)` | Any shape |
| `terrain(...)`, `cave(...)` | Add their own floor |

Terrain gives no floor below a height of 0.12 m. So the walker does not go into the sea. A `tag` with `on()` makes a floor that exists only at some times.

### Walls

`wall(ax, az, bx, bz, y0, y1, r, on)` is a line segment with a thickness. `block` makes a round post. `ring` makes a closed outline. `wallLine` builds a visible wall and its collision together. `push()` moves the walker out of walls.

`walk(dx, dz)` moves in small parts of 0.14 m. If a part is blocked, it tries angles to the side, so the walker slides along walls. It refuses a drop of more than 3.4 m. `fall(dt)` moves the walker's height smoothly to the floor. For a larger drop it applies gravity.

### Doors

`door()` makes a stone frame and a leaf that goes down into the ground. The argument `open()` controls it. The door wall stays active until the leaf is 80 % open. The test tools set `probe.on`. Then the wall opens as soon as `open()` is true.

### Moving floors

A floor function can read the state each time. These are examples on Greenrock Island:

- The well pad has the `sink` option. It rises from below when the well drains (`S.well`). Its floor follows `sink()`.
- The floor on the stone lid of the well exists only while `S.well` is 0.

## Hot spots

`hot(object, label, fn, { range = 4.2, when })` makes an object clickable.

- `label` is a string or a function. It shows as a tip.
- `range` is the largest distance for use.
- `when()` can turn the hot spot off.

`pick()` in [game.js](../js/game.js) casts a ray at the hot spots. The player uses a hot spot with a click or a tap. The keys E, Enter and Space use the hot spot at the screen centre. If there is no hot spot, a click on the ground walks there.

Many hot spots are invisible boxes that are larger than the machine.

## Zones and linking

`ZONES` in [game.js](../js/game.js) lists seven places.

| Zone | Light group (`env`) | How the player gets there |
| --- | --- | --- |
| `power`, `green`, `iron`, `spiral` | `main` | On foot or by portal pad |
| `under` | `under` | Near Iron Island and below a height of -1.2 m |
| `shaft` | `shaft` | By `link()` |
| `ruin` | `ruin` | By `link()` |

`whichZone()` finds the zone from the position in each frame. `enter()` shows only the islands of that realm, sets the sea and updates the reflection light. The light changes smoothly between zones.

In the `main` group, the time of day follows the story: dawn at first, noon when `S.well` is set, and gold when `S.kit` is set.

`link(zone, island, x, z, y, yaw, pitch)` fades the screen and moves the player to another realm. The code links Observatory Island with the shaft, and Greenrock Island with the Ruin Age. `blackout()` is a similar move after a trap. `climb()` moves the walker along points, for example on a ladder.

## Portal pads

`pad(isl, id, x, y, z, r, options)` in [world.js](../js/world.js) builds a pad and stores it in `pads`. The `power()` option lights it. The hub calls `use(pad)`.

`goPad()` in [main.js](../js/main.js) has the travel rules.

| Pad pair | |
| --- | --- |
| `powerG` | `greenP` |
| `greenW` | `ironG` |
| `ironU` | `spiralP` |

- A pad with power sends the player to its pair.
- The pads `arrive`, `powerR`, `greenR` and `ironR` have no pair.
- The Transport Line is on when `S.main` and `S.trans` are set. Then each pad can send. A list shows the islands that the player knows.

`transit(from, to)` raises the blades of the first pad, fades the screen, moves the player and lowers the blades of the second pad.

## Materials

`mat(options)` in [core.js](../js/core.js) starts from the three.js standard material. It changes the shader in `onBeforeCompile`. `M` holds the common materials.

### Baked triplanar textures

The pictures in [tx/](../tx/) come from the Python scripts in [tools/](../tools/). Each baked surface has two files:

- `NAME_a.webp`: colour detail.
- `NAME_n.webp`: normal x, normal y and roughness.

The shader puts the picture on the surface from three sides (`tri()` in the `SURF` shader text). The geometry needs no texture coordinates. With `proj: 'face'`, it puts the picture on each face instead. This is for cut stone and iron. The colour comes from two tints, `a` and `b`. `SIZE` gives the size of one repeat in metres.

### De-tiling

With triplanar projection, the shader uses each picture two times at different offsets (`lay()`). Slow noise selects the mix, so repeats are hard to see. Layered rock and terrain also use a larger copy far away. All surfaces use a smaller copy close to the eye.

### Weathering

The `AGE` table gives each surface a colour and a strength. The shader then adds:

- runs on steep faces,
- lichen and moss,
- earth and damp near the ground (attribute `aG`),
- on terrain: grass, sand, loose stones, a wet tide line, water colour below the sea and foam at the edge.

The `doors` option cuts openings in cliff materials.

### World flow attributes

Terrain materials read the attribute `aF` with four values: water flow, trail, hollow and foot of a cliff. [flow.js](../js/flow.js) computes them. The shader makes damp ground where water goes and bare ground where people walk.

### Cloud shadows

[core.js](../js/core.js) changes two three.js shader chunks one time. The sun light gets slow cloud shadows. The fog gets the sun colour when you look towards the sun. A material gets the cloud shadows and the sun colour in the fog only if it calls `outdoors(shader)`. `mat()` does this.

## Drainage and trails

[flow.js](../js/flow.js) computes marks from the finished islands. So the marks agree with the shapes, doors and machines.

| Function | What it does |
| --- | --- |
| `water()` | Fills the land from the sea, lowest place first. In the reverse order it sums the rain into streams. |
| `trails()` | Finds cheap ways between pads, hot spots, doors and bridge ends. Walls and steep ground block the way. New ways join old ways. |
| `mark()` | Writes `aF` and sets `isl.flowAt`, `isl.trailAt`, `isl.hollowAt` and `isl.footAt` |
| `skins()` | Gives separate cliff meshes their marks |
| `feet()` | Writes `aG`, the height above the ground, on fixed parts |

The plant code uses `isl.flowAt` and `isl.trailAt` too.

## Sea, sky and mirror

The sky (`skyMat`) is a shader on a large sphere. It draws the colour gradient, the sun and the clouds. `reflect()` renders this sky into an environment map, which lights all standard materials.

The sea (`seaMat`) is one flat plane at height 0. It draws waves, reflection, sun glint, foam and haze. `U.uHole` cuts up to three holes for places that go below the sea. A second plane at depth is the bed of the sea.

The mirror is in `mirror()` in [post.js](../js/post.js). A second camera looks from below the water surface. Its near plane is tilted to the water plane, so objects below the water do not show. It renders layer 1 only. It does not render the sea or the objects in `noMirror`.

## Render passes

`render(dt)` in [post.js](../js/post.js) does these steps in order:

1. Speed control (`pace`) and level of detail (`detail`).
2. Water reflection (`mirror`), when the sea is visible.
3. The scene, into a target with multisampling and depth. The camera moves by a part of a pixel in each frame. The depth-only copies of large rocks are drawn first.
4. Temporal anti-aliasing (`taaM`). It mixes the frame with earlier frames and builds the full screen size.
5. Contact shadows (`aoM`), then a blur in two directions (`blurM`).
6. Bloom: a chain of smaller pictures (`downM`), then the sum back up (`upM`).
7. Sun rays (`rayM`).
8. Final pass (`endM`): sharpen, contact shadows, bloom, rays, vignette, saturation, tone mapping, colour space and fine grain.

## Levels of detail

[lod.js](../js/lod.js) has two methods.

- `pair(island, a, b, x, z, r, d, end)` shows version `a` near and version `b` beyond the distance `d`. Beyond `end` it shows nothing. Grass, stones, moss, reeds, ferns, trees, flowers and conifers use this.
- `detail(camera)` checks a part of all small meshes in each frame. It removes a mesh from layer 0 (main picture) or layer 1 (reflection) when the mesh is very small on the screen.

## Plants and animals

`life()` in [life.js](../js/life.js) works on `power`, `green` and `spiral`.

1. `survey()` in [flora.js](../js/flora.js) records what is built, where the ways are and how steep the ground is. So plants do not stand in machines or on paths.
2. It plants trees, ferns and flowers in groups.
3. `sow()` adds grass and stones that the builders asked for with `tufts()`.
4. `ground()` adds cushion moss, reeds and vines.
5. It adds the animals: birds, shore walkers on stilts, lantern bells in the water and one large sea animal.

`habitat()` gives moisture, dryness and shade for a place. Many plants that repeat use instanced meshes. The wind moves them in the vertex shader. Some flowers close when the player is near. Birds fly away when the player is near. A shore walker runs into the water. If something is in its way, `route()` finds a way round it. If there is no way, it stands still until the player has gone.

## Automatic speed control

`pace()` in [post.js](../js/post.js) measures 50 frames at a time, or 2 seconds on a very slow computer.

- Two slow results (below 40 frames per second) lower the render scale by one step.
- If that step does not make the game at least 6 % faster, the game goes back. It then stops going down.
- Five fast results (above 56 frames per second) raise the scale again, at most three times.

There are five steps. The screen picture keeps its full size, and anti-aliasing stays on. At lower steps, the mirror and the shadows update in alternate frames. The control ignores pauses of half a second or longer, and hidden or unfocused windows. The world itself never moves more than 0.05 seconds in one frame.

`ratio()` also limits the total number of pixels.

## The light picture

The light picture is for old and small computers. [mode.js](../js/mode.js) chooses it once, before the game builds anything. A change loads the page again and keeps the story.

The choice, in this order:

1. The address: `?light` or `?full`.
2. The choice that the player made before (`galleal-picture` in the local storage).
3. The name of the graphics chip. A chip by Apple always gets the full picture. `weak()` gives the light picture to drawing by the processor, to Intel HD and UHD graphics, and to Chromebooks without a strong chip.

On a computer with another chip, the full picture starts. If it stays below 16 frames per second for two periods of 7 seconds, `watch()` in [main.js](../js/main.js) offers the light picture one time.

| Part | Full picture | Light picture |
| --- | --- | --- |
| Drawing | Scene, reflection and 17 screen passes | Scene only, straight to the screen |
| Materials | Standard, with up to 49 texture reads for each point of rock | Matt (`surface()`), with 2 noise reads and usually 2 picture reads |
| Metal | Reflects a picture of the sky | Reflects a computed sky colour |
| Shadows | 4096 x 4096, in each frame, 16 samples | 1024 x 1024, when the player has moved 2 m or after 45 frames, 4 samples |
| Lamps near the player | 8 | 5 |
| Textures | `tx/` | `tx/light/` |
| Grass | Blades near, cards far | Cards only |
| Far islands | Same shape at all distances | Simpler shape (`simpler()`) |
| Pixels | Render scale .42 to 1, screen size kept | Canvas scale .42 to 1 (`paceLight()`) |

Rules for a change:

- Walls, floors, machines, trees and their places must stay the same in both pictures. `tests/modes.cjs` compares them.
- `POSTS` in [life.js](../js/life.js) holds the resting places of the birds for the light picture. If the test finds a difference, copy the new places into the list.
- Do not switch lights or shadows on and off in the light picture. The library then builds all shaders again, and that stops a slow computer for some seconds.
- three.js adds the haze after the colour curve when it draws straight to the screen. `chunks()` moves it to the correct place.
- If you change `mat()`, change `surface()` too.

## Debug handle and URL options

After the start, `window.__g` holds these objects:

`Q`, `S`, `G` (all of game.js), `me`, `islands`, `pads`, `hots`, `probe`, `walk`, `fall`, `T` (three.js), `scene`, `camera`, `renderer`, `floorAt`, `step`, `go`, `goPad`.

`window.__ready` is true when the loop runs. `window.__df` is `depthFirst`.

`?light` and `?full` choose the picture. If the hash contains `shot` (`index.html#shot`):

- speed control is off,
- the mirror and the shadows update in each frame,
- the canvas keeps its picture for screenshots.

## How to add a machine

The secret lever on Greenrock Island is a small real example. It removes the trip cords and spikes at the temple. Its parts are these.

**1. Add a state field** in `FRESH()` in [game.js](../js/game.js):

```js
spikes: 0,
```

**2. Build the parts and let springs move them**, in the island builder ([greenrock.js](../js/greenrock.js)). `I` is the island and `G` is the ground height at the temple. `tx`, `ta` and `tb` give the place of the cords. A second spring, not shown, hides the cords.

```js
const sp = I.node(tx - .15, 0, 0);          // group for the spikes
for (let i = 0; i < 70; i++) {
  const z = lerp(ta + 1, tb - 1, i / 69), r = noise(i, 4);
  I.dyn(new T.ConeGeometry(.07, 1.1 + r * .5, 6), M.dark, (r - .5) * .9, G + .5, z, sp);
}
spring(() => S.spikes ? 1 : 0, v => { sp.position.y = -1.9 * v; sp.visible = v < .99; }, .9, true);
```

Use `dyn()` for parts that move. Do not use `add()`, because `bake()` merges those parts.

**3. Add the control.** `lever()` builds the post, the handle, the hot spot, the collision and the handle movement.

```js
{ const q = p(623, 437);                    // map pixels
  lever(I, q[0], at(...q), q[1], Math.PI, 'Secret lever', () => S.spikes, () => {
    S.spikes = S.spikes ? 0 : 1;
    sfx('lever'); setTimeout(() => sfx('stone'), 200);
    say(S.spikes ? 'The cords go slack and the spikes sink into the ground.' : 'The spikes come back.');
  });
}
```

**4. Add the effect.** Here an `onTick` function catches a player who walks into the cords:

```js
onTick(() => {
  if (S.spikes || locked || zone.id !== 'green') return;
  const x = me.x - I.ox, z = me.z - I.oz;
  if (Math.abs(x - tx + .3) < .75 && z > ta && z < tb && me.y < 4)
    blackout('A cord caught your foot. ...', 'green', tx - 7, (ta + tb) / 2, G, -Math.PI / 2);
});
```

The message is shortened here.

**5. Add a hint** to `HINTS` in [text.js](../js/text.js). The form is `T(id, done, ...tips)`. The hint for this lever has the id `spikes` and `done` is `s => s.spikes`. The game shows the first hint in the list whose `done(S)` is false, so the order is important.

You do not need to save by hand. The game saves after each use of a hot spot.
