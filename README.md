# The Galleal Age

**Really fancy fan art/fiction.** A first-person puzzle island game in the spirit of *Myst* and *Riven*, built from one person's pencil maps, drawings and journal of 2001. You can play it from start to end.

### [Play it in your browser](https://captainvalor.github.io/game-galleal-age/)

![The title page: the Island of Power at dawn, with the Stadium in the mist](screenshots/title.jpg)

In July 2001, SJT drew a set of islands in pencil: maps with a label on each lever and door, two pages of an invented script, a journal, a note, and three pictures of places.

In 2026 those pages became a world that you can walk through. The machines work, the script means something, and the story has an end.

The drawings are on the left. The game is on the right.

![The pencil drawing "Spiral Island" beside the same island in the game](screenshots/drawing-and-world-spiral-island.jpg)
![The pencil drawing "The Last Look" beside the same cave in the game](screenshots/drawing-and-world-the-last-look.jpg)
![The pencil drawing of the shaft beside the same shaft in the game](screenshots/drawing-and-world-shaft.jpg)

At these three places in the game, a button lets you hold the original drawing up over the world.

## Play it

Open <https://captainvalor.github.io/game-galleal-age/>. There is nothing to install.

You need:

- a computer or a tablet with a recent browser (there is no phone version). A good graphics chip gives the best picture
- an internet connection, because three.js and two fonts come from public servers

The first start can take up to half a minute, and longer on an old computer. The game saves your progress in your browser.

### On an old or slow computer

The game has a **light picture** with simpler stone, water and plants. The islands, the machines and the puzzles are the same.

- Chromebooks and small Intel graphics chips start with it automatically.
- On other computers, use the switch on the first page. The game also offers it when it runs slowly.
- To choose it yourself, add `?light` to the address: <https://captainvalor.github.io/game-galleal-age/?light>. Use `?full` for the full picture.

### Run it on your own computer

The game has no build step. It needs a local web server, because browsers do not load JavaScript modules from a plain file.

```bash
git clone https://github.com/CaptainValor/game-galleal-age.git
cd game-galleal-age
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Controls

| Action | Mouse and keyboard | Touch |
|---|---|---|
| Look | Drag | Drag |
| Walk | `W` `A` `S` `D`, arrow up and down, or click the ground | Stick, or tap the ground |
| Turn | Drag, arrow left and right, or `Q` | Drag |
| Run | Hold `Shift` | |
| Use a machine | Click it, or aim the centre at it and press `E` | Tap it |
| Read your pages | `J` | **Pages** |
| See the map | `M` | **Map** |
| Get a hint | `H` | **Hint** |
| Hold up the drawing | `V` | **Hold up the drawing** |

You can finish the game without help. If you are stuck, press **Hint**. The first hint is a small one. The [walkthrough](docs/WALKTHROUGH.md) has every answer.

## Pictures

| | |
|:--:|:--:|
| ![Greenrock from the air](screenshots/greenrock.jpg) Greenrock Island | ![Inside the temple](screenshots/greenrock-temple.jpg) The temple on Greenrock |
| ![The green tower on Iron Island](screenshots/iron-island.jpg) Iron Island | ![An idol above a bowl of oil](screenshots/god-of-the-black-water.jpg) The God of the Black Water |
| ![The large generator](screenshots/great-generator.jpg) The great generator | ![A brass egg with three dials](screenshots/brass-egg.jpg) The brass egg |
| ![A cave with two openings to a sunset sea](screenshots/ruin-age-cave.jpg) The Ruin Age | ![A ladder down a deep round shaft](screenshots/inside-the-last-pillar.jpg) Inside the last pillar |

SJT took these pictures during play. The Iron Island picture shows an earlier version of the game:

| | |
|:--:|:--:|
| ![Spiral Island behind the small generator at dusk](screenshots/sjt-spiral-island-at-dusk.jpg) | ![The cave of the last look](screenshots/sjt-the-last-look.jpg) |
| ![The mask house in the shaft](screenshots/sjt-mask-house.jpg) | ![Iron Island in an earlier version](screenshots/sjt-iron-island-earlier-version.jpg) |

## The original drawings

All eleven pages are in [`drawings/`](drawings/). This is the map of the first island:

<img src="drawings/09-map-island-of-power.jpg" width="700" alt="Pencil map of the Island of Power, with labels for each machine and door">

[The world and its drawings](docs/WORLD.md) shows how each page became a place, what is from 2001, and what is new. It contains spoilers.

## Documents

| Document | Contents |
|---|---|
| [Walkthrough](docs/WALKTHROUGH.md) | Gentle hints, then the full solution. Spoilers. |
| [The world and its drawings](docs/WORLD.md) | Each drawing, its place in the game, the story and the scripts. Spoilers. |
| [Architecture](docs/ARCHITECTURE.md) | How the code works, file by file, and how to add a machine. |
| [Assets, tools and tests](docs/ASSETS-AND-TOOLS.md) | How the textures and cut-outs are made, and how to test the game. |

## How it is made

- The code is plain JavaScript modules with [three.js](https://threejs.org).
- All shapes are made in code. There are no 3D model files.
- All textures are computed by the Python programs in [`tools/`](tools/). There are no photographs.
- All sounds are made in the browser while you play.
- The signs, maps and pages in the game are cut from the original scans.

## Credits

- Islands, maps, scripts, journal and drawings: SJT, 2001
- Code, textures and sound: Claude (Anthropic), 2026, with direction and play-testing by SJT
- 3D library: [three.js](https://threejs.org) (MIT license)
- Fonts: Architects Daughter and IM Fell DW Pica, from Google Fonts (SIL Open Font License)

## License

The original work in this repository is under [Creative Commons Attribution-NonCommercial-ShareAlike 4.0](LICENSE) (CC BY-NC-SA 4.0). You can share it and change it if you give credit, do not sell it, and share your version under the same license.

This is an unofficial fan work. Cyan Worlds did not make, approve or sponsor it. *Myst*, *Riven*, Atrus and the D'ni belong to Cyan Worlds, and this license gives no rights to them. The game contains no files from the Myst games.
