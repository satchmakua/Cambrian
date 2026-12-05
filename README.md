# Cambrian

> Start with a randomly generated alien. Put it through "evolution time." Watch its body
> mutate across generations into wildly different forms: steer a blob toward a rodent, a
> rodent toward a shark, a shark toward a tiger. Purely for fun and curiosity.

**Play it in the browser: [satchmakua.github.io/Cambrian](https://satchmakua.github.io/Cambrian/).** Nothing
to install. It needs a desktop browser with WebGL 2; Chrome is the one it has been checked in.

![Ten generations of a wyvern in the breeder: pick one of nine offspring and it becomes the next parent](docs/img/breed.gif)

A 3D artificial-evolution toy. Creatures are *grown* from a generative genome, mutated and
selected, either by you (a Biomorphs-style breeder) or by directed pressures, so you can
walk a lineage from a scurrying blob to a finned giant to a striped quadruped. Then you
can release them into a world and watch what becomes of them.

![Sixteen of the thirty body plans the genome grows: a cat, a dog, a deer, a bear, a hawk, a songbird, a dragon, a wyvern, a crocodile, a spider, an insect, a crab, an octopus, a shark, a tortoise and a ratite](docs/img/creatures.jpg)

![One line of wyverns bred for ten generations, with two branches: slate-blue turning violet along the main line, the first branch growing into a heavier, crested dragon](docs/img/tree.jpg)

<p>
  <img src="docs/img/planet.jpg" alt="A planet from orbit: continents and a sea, clouds from its weather fronts, ice at the poles, the atmosphere's rim" width="49%">
  <img src="docs/img/designer.jpg" alt="The planet designer in the new-game menu: presets, the planet's map baked from its design, and the first creature shown behind the menu" width="49%">
</p>
<p>
  <img src="docs/img/world.jpg" alt="The World screen: a valley in the rain, with a census of the species living in it" width="49%">
  <img src="docs/img/ranges.jpg" alt="Ranges on the planet: where each species lives, in its census colour" width="49%">
</p>
<p>
  <img src="docs/img/postcard.jpg" alt="A postcard from a valley: two canids courting on a lake shore, with their species' card laid over the view: seven alive, the founder beside what the species is now, and how its body has changed" width="49%">
  <img src="docs/img/clip.jpg" alt="Four frames of a clip of that line changing: its founder on day 2, generation 1 on day 6, generation 5 on day 13, and the species as it is now, on day 24" width="49%">
</p>

![The Studio screen: a dragon from four views, with its measurements and body plan](docs/img/studio.jpg)

**Status:** 🟢 Parts 1 and 2 are complete (the breeder, the creature grammar, fidelity), and
**Part 3 is live: the creatures have a world** and evolve in it. That world is a valley, or
**a planet of your own design**. The game opens on a **main menu**: Continue, New game (name,
first creature, a valley or a planet, its seed, its cast, its size, or a scenario), Load
game, Codex, Settings, Controls, Quit. `Esc` opens the in-game menu (save, load, settings,
exit) over any of its three screens. A new player's first game can be **guided**: ten minutes or less from
breeding three generations to letting them into a valley, watching them meet a hunter, passing a year and
reading what it did. The **Codex** keeps what your worlds discover by their
own evolution across every game (a line that takes to the air, fish that come ashore, a new
body plan, a line a century old…). Each discovery earns insight, which unlocks kinds of
animal, planets and scenarios, and a weekly challenge gives everyone the same world, with a
result code to compare. Evolution shows as it happens: a split, a new name, a discovery or the
end of a line slows time, turns the camera to it and dissolves the ancestor's body into the
descendant's. A pass of time ends on its moments replayed. On a planet, the **ranges** button (a globe) draws where
each species lives on the globe and replays how it spread over a century. Creatures go by their
build (a trot, a bound, a stride, a waddle, a scuttle) with their feet planted on the ground,
uphill and down. They call through a vocal tract made from the body (a bear's long and low, a
bird's short and bright), and their faces show what they are going through: eyes wide and ears
laid back in flight, a stare on the stalk, a wince when bitten. The world's sound is that of the
place you look at: wind and little else on ice and desert, birds and leaves in the woods, insects
and frogs through a jungle's night, surf on a coast. Over it a few notes of music come and go, in a
key of the world's own, darker by night and sparser in the cold. A planet has **air**: a blue sky that
pales toward the horizon and reddens at sunset, far hills and water fading into it, and a thin blue rim
seen from space. Beside its body each creature has a **temperament**,
inherited and selected as the body is: how bold it is, how close it keeps to its kind, when it wakes, how
far it ranges, how it keeps its young, and whether a meat-eater hunts or scavenges. A hunted kind grows
warier, and its species card shows how far it has moved. A world can be **shared**: as a link that
starts anyone in the same valley or on the same planet, as a postcard of a species (the view with its card
laid over it), or as a short clip of its line changing, recorded by the browser itself. The screens:

- **Breed.** The Biomorphs loop: nine divergent mutant offspring, click one to make it the parent;
  directed pressures, the Menagerie (MAP-Elites), lineage tree, `CAM2:` sharing, glTF export,
  and the creature walking or running in place on the gait it has in the valley.
- **Studio.** A naturalist's bench: the creature from lateral / anterior / dorsal plates (true
  orthographic proportions, scale bars) and a face close-up, an x-ray skeleton, an inspector, a
  motion preview (walk / run / eat / sleep), and a **Bestiary** of every morphotype side by side.
- **World.** Release creatures into a living ecosystem: a lake, meadows that yellow where herds
  graze, fruit-bearing woods, day and night, seasons, weather and dry years. Every creature's diet,
  speed, senses, weapons, armour, and how well it swims, walks and flies, are read off its anatomy;
  it eats, sleeps, flees, hunts, mates and dies. Mates mix their genes; a species is a population,
  and splits when its members fall into two groups that stay apart. Bodies that are badly made are
  stillborn, or cost more to keep. Selection is real: a coat matched to its ground hides, a showy one
  draws mates and hunters, a small warm-blooded body pays more for a hard winter, and a grazer or a
  swimmer breeds only where its food can carry one more. Water, land and air are by degree: fins can become legs, legs
  flippers; wings grow from flaps, a web of skin between the legs is a glider's; big fliers soar and
  roost in the trees. A census (with who is aloft), species cards (trends, deaths, a film of the
  body over the generations), a tree of life and a journal narrate it. Adopt a line to be told when it
  splits or dies out; take a creature home, breed it, and release it back as its own branch; clone
  one, or boost a species. Levers on the climate (a colder or warmer age, drier or wetter, an ice age,
  an ash winter, a meteor, a plague), an optional god mode (heal, carry, smite, cull, make breed, a
  bloom, a glut, rain or drought), and three scenarios with goals. The valley is stepped in a worker;
  far animals are drawn as markers, so a valley can hold 165, 330 or 600. **Pass time** runs it on
  for a day or a century and tells what happened; a year or more can be passed **fast**, about 2½× as
  quick and less exact, and the card says what that trades before it starts. `F` frames the valley,
  `Shift+1…4` saves a view (`1…4` returns), `P` is a photo mode. **Share**, the last button on the bar,
  gives the world as a link, and a species as a postcard or as a clip of its line from its founder to now.
- **A planet.** The same life on a world made to your design: one of seven planet types (earthlike,
  an archipelago, one great continent, a desert world, an ice world, a hothouse, highlands) moved on
  from by nine sliders (size, land, continents, relief, ruggedness, temperature, wetness, seasons,
  shallow seas), with a map of it as you go. Its ground is baked from its seed: plates that raise ranges,
  rivers that carve their valleys, lakes and rivers a fish can or cannot swim, winds and rain shadows,
  biomes from tundra to jungle and the food each grows, seasons half a year apart north and south, and
  weather fronts that drift with the wind bands: clouds from orbit, and down on the ground the rain or
  snow of the place you are looking at. Life starts in a homeland and spreads over the
  generations; a stock lost from the world wanders back where it last lived. The sea is a lever: a lower
  sea lays the shelves bare and closes straits into land bridges, a higher one drowns the low coasts.
  A globe camera spins it from orbit and comes down to the ground (`1…4`: orbit, a region, the ground,
  low; `F` the whole planet); it holds up to 1,200 animals, stepped in a worker, and two scenarios are
  its own (across the water, life on the ice).

Creatures are smooth organic bodies (an implicit round-cone field, welded and skinned) with
anti-aliased procedural coverings: fur, scales, feathers, chitin, slime, plates, crystal. Full variety spec in
[MORPHOLOGY.md](MORPHOLOGY.md); milestones in [ROADMAP.md](ROADMAP.md).

**Saves and settings.** The game in progress is kept in the browser as you play (Continue returns to
it; the valley itself is kept in IndexedDB, as a fifty-year valley runs to a few megabytes; a planet is
kept as its design and seed, and made again from them, checksummed, when it is loaded). Named
saves (the lineage and the valley together) live in IndexedDB too, and can be exported to a `.json`
file and imported back. A saved valley reloads and carries on exactly as it would have. Settings cover graphics (a Low / Medium / High level,
or resolution, shadows, grass, weather and creature detail one by one), sound (its volume, and the
music's), and the game (autosave, mood icons, hints, the turntable).

**Sharing.** A world is made from its seed and its design and nothing else, so a link holds just those
(`…#w=CAMW1:…`): whoever opens it starts in the same valley or on the same planet, with the same life let
into it, and breeds a creature of their own for it. A link made in the
[hosted game](https://satchmakua.github.io/Cambrian/) opens for anyone. A copy running on your own computer
makes links to itself, which open only there: anywhere else, paste one into the World link row on New game.
A postcard is saved as a PNG (1800 × 1200). A clip is recorded by the browser as it plays (1200 × 800, four to
ten seconds): an MP4 where the browser writes one, a WebM where it does not.

## Stack

TypeScript · Vite · React 18 + react-three-fiber (Three.js) + drei · Zustand · Vitest.
A **pure, headless evolution engine** (`src/engine/`) drives a thin R3F viewer. See
[DESIGN.md](DESIGN.md) for the full rationale.

## Run

```bash
npm install      # once
npm run dev      # dev server at http://localhost:5180
npm test         # engine unit + determinism + fuzz tests
npm run typecheck
npm run lint     # every export has a TSDoc comment and a declared return type
npm run build    # tsc + vite production build
```

Open **http://localhost:5180**: the main menu. Start or continue a game and an alien rotates on the
left; click an offspring on the right to make it the next parent; the family tree along the bottom lets
you revisit/branch from any ancestor. Copy the `CAM2:` string to share a creature, or paste one and
hit Load to regrow it. The **Studio** and **World** tabs next to the title open the inspection bench
and the ecosystem; `Esc` (or ☰) opens the menu.

`npm run build` writes `dist/`: plain files that ask for one another by relative paths, so the folder runs
from whatever address it is served at. Every push to `main` is built and published at
<https://satchmakua.github.io/Cambrian/> by [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

How temperaments move over the years, each starter valley beside itself without its hunters:
`npx vite-node scripts/temper-report.ts -- --seeds 1,2,3 --years 6`.

What a fast pass of time trades, the same worlds at full detail and fast: `npx vite-node
scripts/fast-report.ts -- --seeds 1,2,3,4 --years 5` (`--planet earthlike --cap 600` for a planet).

A valley run on for years with no browser, and what evolution did in it (species that last, bodies
that hold together, the lines' depth in generations): `npx vite-node scripts/valley-report.ts -- --seeds
11,12 --years 50` (`--scenario shore` sets a crowded lake beside a rich marsh; `--save-check` saves the
last year's valley, loads it, and checks that both run on alike).

Headless captures (dev server running): `node scripts/shoot.mjs out/ "seed=3&morph=felid&bare=1&spin=0"`.
See `src/main.tsx` and the Studio/World sources for the dev URL params (`?studio=1`, `?bestiary=1`,
`?world=1&warm=120&follow=felid`, …; `?world=1&crowd=600` fills a valley of 600, to see what it costs
to draw, `&worker=0` steps it on the page instead of in its worker, `&coarse=0` builds each body's wanted
skin alone). A dev page opened with parameters skips the menu; `?menu=1`
shows it (`&screen=new|load|settings|controls`), `?pause=1` the in-game one; `?juvenile=1` puts a
youngster on the Studio bench, and `?failstage=1` makes the stage fail to draw, to see the failure
card and its way back to the menu.

If the page is slow to answer, open it with `?safe=1` (there is a link at the foot of the main menu):
safe mode draws the lowest graphics and no 3D backdrop for that visit, and keeps nothing it changes.
The menu also goes without its backdrop on its own where the browser draws without a graphics card,
or where the backdrop's first frames are measured slow
(`?menu=1&forcestage=1`, dev only, mounts it there anyway, to watch the stage measure itself and be taken down).

Each game screen opens behind a loading screen, and is let in once its shaders are built, its creatures
drawn and its frames measured; where those frames are slow it lowers the graphics first (if the game may
adjust them) and measures again. The first visit takes longest, while the browser builds the creature
shaders: on Windows, Chrome builds them through Direct3D, seconds each. On a laptop with two graphics
chips, check which one the browser draws with: the loading screen names a computer's built-in graphics
when it finds them slow. Capture pages (`?seed=`, `?world=1`, `?bare=1` and the like) go without it.

## Layout

```
src/engine/   # pure, dependency-free: rng, genome, random, grow, mutate, selection, lineage, share
src/sim/      # pure, deterministic ecosystem: terrain, traits-from-anatomy, the world step (world.ts
              # over model / species / population / behaviour / motion / fields), selection, levers,
              # scenarios, god mode, saves, and the mirror the view draws from (replica.ts)
src/viewer/   # R3F: creature mesh + smooth skin + rig, materials, wings, Studio, breeder UI
src/world/    # the World screen: landscape, actors and markers, sky/day-night, HUD; the simulation
              # worker and its host (simWorker.ts, simHost.ts); the sound (audio.ts and music.ts, over
              # what a place sounds like in soundscape.ts and the score in score.ts); sharing
              # (ShareCard.tsx over postcard.ts, clip.ts and recordClip.ts)
src/ui/       # React + Zustand store (lineage tree + current + litter + view, localStorage),
              # the menus (ui/menu), saved games (saves.ts, game.ts), settings (settings.ts), the
              # player's codex and unlocks (profile.ts), the guided first game (guide.ts) and a
              # world as a link (worldLink.ts, invite.ts)
tests/        # engine / sim / viewer: determinism, fuzz, anatomy, rig, ecosystem behaviour
```

## Docs

- [DESIGN.md](DESIGN.md): vision, the genome/growth core, architecture, milestones.
- [MORPHOLOGY.md](MORPHOLOGY.md): the creature-variety system (genome v2: morphotypes,
  traits, parts, covering); drives Phase 3.
- [ROADMAP.md](ROADMAP.md): milestone checklist with Test steps.
- [docs/adr/](docs/adr/): architecture decision records.

## License

[MIT](LICENSE).
