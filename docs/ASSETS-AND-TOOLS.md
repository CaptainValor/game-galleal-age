# Assets, tools and tests

This guide tells you where the pictures and sounds come from, how to make them again, and how to test the game.

Run all commands from the top folder of the repository.

## Assets

| Folder | Contents | Made by |
| --- | --- | --- |
| [`drawings/`](../drawings/) | 11 scans of the drawings and pages of July 2001 | The author (SJT) |
| [`scans/`](../scans/) | 11 page pictures that the game shows | `tools/cut_galleal.py` |
| [`ink/`](../ink/) | Transparent cut-outs of symbols and lines of script | `tools/cut_galleal.py` |
| [`tx/`](../tx/) | 30 texture files | Three texture tools |

All files in `tx/` are computed by Python tools in [`tools/`](../tools/). The files in `scans/` and `ink/` come from the author's drawings. The tools use no photographs and no third-party art.

The repository has no audio files. The game makes all sound in the browser with the Web Audio API (see [`js/game.js`](../js/game.js)). It uses oscillators, filtered noise and a computed echo.

The game loads these items from the internet: the three.js library (jsDelivr) and two fonts (Google Fonts: Architects Daughter and IM Fell DW Pica). They are not part of this repository and have their own licenses.

The license of this repository is CC BY-NC-SA 4.0. See [LICENSE](../LICENSE). The names Atrus, D'ni, Myst and Riven belong to Cyan Worlds. This game is unofficial fan fiction.

### Drawings and their numbers

`tools/cut_galleal.py` does not read the file names in `drawings/`. It reads files with the names `15.jpg` to `25.jpg`. The order is the same as the order of the drawings.

| Number | File in `drawings/` | Page picture in `scans/` |
| --- | --- | --- |
| 15 | `01-the-last-look.jpg` | `lastlook.jpg` |
| 16 | `02-atrus-journal.jpg` | `journal.jpg` |
| 17 | `03-note-from-atrus.jpg` | `note.jpg` |
| 18 | `04-ancient-script-iron.jpg` | `script_iron.jpg` |
| 19 | `05-ancient-script-greenrock.jpg` | `script_green.jpg` |
| 20 | `06-map-greenrock.jpg` | `map_green.jpg` |
| 21 | `07-map-iron-underwater.jpg` | `map_under.jpg` |
| 22 | `08-map-iron-surface.jpg` | `map_iron.jpg` |
| 23 | `09-map-island-of-power.jpg` | `map_power.jpg` |
| 24 | `10-spiral-island.jpg` | `spiral.jpg` |
| 25 | `11-mask-house-shaft.jpg` | `shaft.jpg` |

### Page pictures and ink

- A page picture is the full drawing in greyscale, with a new width, saved as JPEG.
- An ink file is a small area of a drawing. The tool enlarges it and makes it smoother. Dark pencil becomes opaque white. Paper becomes transparent. The game then gives the ink its colour.

The tool makes some ink files that the game does not use at this time: `hive`, `houses`, `idol`, `keys`, `panel`, `sticks` and `trees`.

### Textures

Most materials have two files. `NAME_a.webp` holds colour. `NAME_n.webp` holds the surface direction (x and y) and the roughness.

| Files in `tx/` | Size in pixels | Tool |
| --- | --- | --- |
| `cliff`, `rock`, `masonry` (`_a`, `_n`) | 2048 x 2048 | `bake_surfaces.py` |
| `grass` (`_a`, `_n`) | 1536 x 1536 | `bake_surfaces.py` |
| `sand`, `stone`, `iron`, `brass`, `copper`, `dark`, `wood`, `bark`, `moss` (`_a`, `_n`) | 1024 x 1024 | `bake_surfaces.py` |
| `plants.webp`: two kinds of grass, a needle branch, broad leaves | 2048 x 512 | `bake_galleal.py`, job `cards` |
| `sea_n.webp`: sea waves | 1024 x 1024 | `bake_galleal.py`, job `water` |
| `noise.webp`: general noise, cells and foam lines | 1024 x 1024 | `bake_galleal.py`, job `water` |
| `life.webp`: blade fan, curled frond, hanging strands, ribbed sail | 2048 x 512 | `bake_life.py` |

The folder `tx/light/` holds small copies for the light picture. `plants` and `life` are 1024 x 256, `noise` is the same file, and all others are 512 x 512. The tool is `make_light.py`.

## Tools

You need Python 3. You do not need to run these tools to play the game, because their output is in the repository.

| Tool | Python packages | Other programs |
| --- | --- | --- |
| `cut_galleal.py` | `numpy`, `Pillow` | none |
| `bake_surfaces.py` | `numpy`, `Pillow`, `scipy` | `cwebp` (part of libwebp) |
| `bake_galleal.py` | `numpy`, `Pillow` | none |
| `bake_life.py` | `numpy`, `Pillow` | none |
| `make_light.py` | `Pillow` | none |

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install numpy Pillow scipy
```

Do not commit the `.venv` folder.

The tools replace files without a question. Commit your work before you run them.

### cut_galleal.py

Purpose: make the page pictures and the ink files from the drawings.

```sh
python3 tools/cut_galleal.py SOURCE_FOLDER OUTPUT_FOLDER
```

- Input: `15.jpg` to `25.jpg` in `SOURCE_FOLDER`.
- Output: files in `OUTPUT_FOLDER/scans/` and `OUTPUT_FOLDER/ink/`. These two folders must exist.

To use the drawings of this repository, make numbered copies first:

```sh
src=$(mktemp -d)
n=15; for f in drawings/*.jpg; do cp "$f" "$src/$n.jpg"; n=$((n+1)); done
python3 tools/cut_galleal.py "$src" .
```

The cut areas are pixel positions. If you replace a drawing with a scan of a different size, you must change the positions in the tool.

### bake_surfaces.py

Purpose: make the 13 surface materials. This is the second and current texture tool for these materials.

```sh
python3 tools/bake_surfaces.py tx cliff,rock,masonry,grass,sand,stone,iron,brass,copper,dark,wood,bark,moss
```

- Arguments: the output folder, then a list of material names with commas. Both are necessary.
- Input: none. The tool uses fixed random seeds.
- Output: `NAME_a.webp` and `NAME_n.webp` for each name.

### bake_galleal.py

Purpose: this is the first texture tool. `bake_surfaces.py` replaces all of its surface materials. You still need it for `plants.webp`, `sea_n.webp` and `noise.webp`.

```sh
python3 tools/bake_galleal.py tx cards,water
```

- Arguments: the output folder, then a list of jobs with commas.
- Input: none.
- Output: `plants.webp`, `sea_n.webp`, `noise.webp`, and a preview file `_p_plants.png`. Delete the preview file.

**Caution:** always give the list `cards,water`. Without a list, the tool also makes the old surface materials. They replace the current ones.

### bake_life.py

Purpose: draw the leaves and wings for the trees and animals.

```sh
python3 tools/bake_life.py tx/life.webp life-preview.png
```

- Arguments: the output file, then a preview file.
- Input: none.
- Output: `life.webp` and the preview. Delete the preview after you look at it.

### make_light.py

Makes `tx/light/` from `tx/`. Run it after each change to a texture.

```sh
python3 tools/make_light.py
```

## Tests

The tests open the game in a Chromium browser and use it.

### What you need

- Node.js.
- Playwright, in the project or installed globally, with its Chromium browser.
- Python 3, for the local web server.
- An internet connection, because the game loads three.js from a server.
- A graphics processor. The browser starts with GPU options (and Metal on macOS).

```sh
npm install -g playwright
playwright install chromium
```

### Run all tests

```sh
tests/run-all.sh
```

The script starts a web server on port 8017 (change it with `PORT`). It runs each line of [`tests/tests.txt`](../tests/tests.txt), four at a time. Then it stops the server.

To run all tests with the light picture, set `PICTURE`. The logs then go to `tests/out/log-light/`.

```sh
PICTURE=light tests/run-all.sh
```

For each line it prints `ok` or `FAIL`, and at the end `N of M passed`. The full output of line 1 is in `tests/out/log/01.txt`, of line 2 in `02.txt`, and so on.

A test fails if its output contains `FAIL`, `PROBLEMS`, `ERR`, `STUCK`, `open false`, `closed false`, `traps:` with a number above 0, or an exit code that is not 0.

`CANNOT REACH` lines do not cause a failure. Read them yourself.

### Run one test

Start a server in one terminal:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Run a test in a second terminal. Set `PORT` to the port of your server. The default is 8000.

```sh
PORT=8000 node tests/reach.cjs green
```

### The tests

| Script | Arguments | What it does | How to read the result |
| --- | --- | --- | --- |
| `play.cjs` | Part: `a`, `b`, `c`, `d` or `e` | Plays one part of the game. It finds a walking path to each machine that it uses. | `PART x: PASS` is good. `PROBLEMS` comes with `FAIL` lines and the game state, or with `ERR` lines for page errors. |
| `reach.cjs` | Island | Walks over all ground that it can get to from the arrival places. | Lists machines that are too far from this ground. See below. |
| `trap.cjs` | Island | Looks for areas that a player cannot walk out of. | The last line must be `traps: 0`. A `TRAP` line gives the position. `second area` and `no floor near` are information. |
| `doors.cjs` | First door, step (`0 3` means doors 0, 3, 6) | Walks through each door in both directions on three lines. Measures the free height. | `ok` or `STUCK` for each walk. Pictures `d_*.png` show both sides. A free height of `-1.00` means that a sample point has no floor. |
| `hid.cjs` | Game state as JSON | Looks at each ink symbol from the front. | Gives the number of symbols, then the symbols that other objects partly cover. |
| `slow.cjs` | Extra milliseconds for each frame (default 110) | Simulates a slow graphics chip. Checks that the game lowers its render scale and becomes faster. | One `ok` or `FAIL` line. |
| `modes.cjs` | none | Checks which computer gets the full or the light picture, the switch, the offer on a slow computer, and that both have the same walls, floors, machines and bird places. | One `ok` or `FAIL` line for each check. |
| `walkers.cjs` | none | Goes near each shore walker from 6 sides, at up to 6 places. The animal must get into the water, not run in place, and come home later. | One `ok` or `FAIL` line for each animal. |
| `ui.cjs` | Size `WxH`, a name, then `1` for a touch device | Uses real clicks and keys: walk, look, journal, map, hint, saved game. | One `ok` or `FAIL` line for each check. |
| `scope.cjs` | none | Opens and closes the telescope, with power off and on. | `open true` and `closed true`. Pictures `s0*.png` and `s1*.png`. |

`play.cjs` has these parts:

| Part | Area |
| --- | --- |
| `a` | Start: Island of Power and Greenrock Island |
| `b` | Island of Power and Greenrock Island, second visit |
| `c` | Iron Island, above and below the sea |
| `d` | Spiral (Observatory) Island and the shaft |
| `e` | The end of the game |

Part `e` also writes a picture of the ending to `tests/out/end.png`.

The file `browser.cjs` is not a test. The other scripts use it to find Playwright and to get the port, the output folder and the browser options.

The island names are `power`, `green`, `iron`, `spiral`, `shaft` and `ruin`.

### Expected CANNOT REACH lines

`reach.cjs` sets many puzzle switches to "done", but it only walks. It does not climb ladders or raise pillars as a player does. Thus some places stay closed to it.

| Island | Expected lines | Also used by `play.cjs` |
| --- | --- | --- |
| `power` | None. The five named places must show `reached on foot`. `run-all.sh` does not fail on `NOT reached`. | Not applicable |
| `green` | Iron key, Drill power, Round button, Strength lever, Broken lever, Half of a lever | Yes, parts `a` and `b` |
| `green` | Iron grating | No. It only shows a message that the grating is locked. |
| `spiral` | Door in the last pillar | Yes, part `d` |
| `spiral` | Six lines `Brass stud: down` | No. Part `d` walks the pillars but does not click these studs. |

The distances in these lines can change a little from run to run. A new machine name in the list is a possible fault.

`tests.txt` runs `reach.cjs` only for `power`, `green` and `spiral`. For `shaft` and `ruin`, the walk does not get away from its start point, so the list is not useful.

## Picture helpers and floating parts

These scripts are not part of `run-all.sh`. They need the server and `PORT`.

### shots.cjs

Takes a fixed set of views.

```sh
PORT=8000 node tests/shots.cjs TAG [name ...]
```

The names are `shore`, `hill`, `power_n`, `green_e`, `green_s`, `green_in`, `iron_a`, `iron_b`, `under_a`, `ruin` and `shaft`. Without names, it takes all views. The script also has an entry `god`, but it takes no picture for it. The files are `tests/out/TAG_name.png`. If the tag is `info`, it prints the position of each island and takes no pictures.

### pages.cjs

Takes pictures of the title page, the pages window, the map window, and three drawings held over the world. Each of the three drawings has a picture as drawing, as a blend and as world.

```sh
PORT=8000 node tests/pages.cjs [OUTDIR]
```

The default folder is `tests/out/`. The pictures are 1920 x 1080.

### look.cjs

Takes pictures from any camera position.

```sh
PORT=8000 node tests/look.cjs OUTDIR '[{"n":"a","z":"power","p":[0,8,30],"to":[0,4,0]}]' '{}' 1200x800
```

| Key | Meaning |
| --- | --- |
| `n` | File name of the picture |
| `z` | Zone: `power`, `green`, `iron`, `under`, `spiral`, `shaft` or `ruin` |
| `i` | Island, if it is different from the zone (for example `iron` for `under`) |
| `p` | Camera position in metres from the island centre: x east, y up, z south |
| `to` | Point that the camera looks at |
| `f` | Field of view in degrees (default 62) |

The third argument changes the game state. The fourth argument is the picture size.

### float.cjs and float.py

These two scripts find parts that float in the air. `float.cjs` writes the triangles of one island to `tests/out/`. `float.py` finds groups that touch nothing which connects to the ground. `float.py` needs `numpy` and `scipy`.

```sh
PORT=8000 node tests/float.cjs green
python3 tests/float.py 8000 green
```

- `float.cjs` accepts a game state as JSON after the island name.
- `float.py` accepts a maximum number of lines after the island name (default 60).
- Each result line gives the area, the centre, the size and the materials of one group.
- A gap of more than about 6 cm counts. A `*` marks a moving part. Such a part can be correct.
- A `copies` line reports repeated objects (for example plants) that start more than 25 cm from a surface.
