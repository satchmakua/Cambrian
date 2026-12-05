# ROADMAP — Cambrian

The milestone checklist.

**Rules of the road:**
- Each milestone is an **independently runnable** slice — something actually
  testable end-to-end, not an internal-only refactor.
- Every milestone ends with explicit **Test** steps: what to do and what should
  happen. These are the acceptance criteria.
- Build **top-down**: a thin end-to-end slice first, then deepen.
- Check a box **only after its Test passes**.

---

## Phase 0 — Walking skeleton

- [x] **M0 — Skeleton & it runs.** Vite + R3F app boots; a fixed-seed genome →
  `grow()` → capsule-union mesh on a turntable with an orbit camera. Engine↔viewer
  wired end to end, one creature on screen. Determinism + 4000-genome fuzz tests pass.
  **Test:** `npm install` then `npm run dev` → open http://localhost:5173, a little
  alien rotates on a turntable; "Re-roll jitter" re-grows it. `npm test` → green;
  `npm run build` → succeeds. _(built 2026-06-27)_

## Phase 1 — A complete, fun toy

- [x] **M1 — Random creatures + RNG discipline.** A bounds-driven `randomGenome(seed)`
  in the engine; "New random creature" button shows its seed. Full schema exercised
  (segments, appendages, bilateral symmetry). Determinism + fuzz tests stay green.
  **Test:** click "New random creature" repeatedly → visibly different, always-valid
  creatures appear; the same seed always regrows the same one.
  _(built 2026-06-27, checked in the browser)_

- [x] **M2 — Mutate + breeder loop.** The four mutation operators (point / structural /
  duplication / macro) + a 3×3 offspring gallery; click a child → it parents the next
  generation. **This is the core toy.**
  **Test:** from a creature, pick offspring across ~10 generations and steer the body
  toward a target (e.g. "longer, more limbs"); the lineage visibly trends that way.
  _(built 2026-06-27, checked in the browser)_

- [x] **M3 — Lineage + sharing.** Family-tree view, snapshots, `CAM1:` genome-string
  import/export, regrow-from-string, localStorage session.
  **Test:** copy a creature's string, reload the page, paste it → the exact same
  creature returns; the lineage tree shows the path and lets you branch from an ancestor.
  _(built 2026-06-27, checked in the browser)_

## Phase 2 — Direction & polish

- [x] **M4 — Directed pressures.** `scorePhenotype` + a pressure vector + auto-select +
  `runGenerations` headless fast-forward, then show the result and the path taken.
  **Test:** set "bigger + aquatic", run 50 generations → the result is larger and more
  fin/streamlined than the start; running again with the same seed reproduces it.
  _(built 2026-06-28, checked in the browser)_

- [x] **M5 — Better bodies & motion.** Radial symmetry, terminals (fins/claws/feet/eyes)
  rendered as distinct tips, procedural undulation/walk animation, palette/materials.
  **Test:** evolve a radial creature and a many-legged one; both animate plausibly
  (undulating spine, limbs in phase) without visual blow-ups.
  _(built 2026-06-28: distinct terminals + countershaded skin + procedural motion. The motion was taken
  out on 2026-07-18 and came back as the gaits of Phase 7's G3.)_

## Phase 3 — The creature grammar (v2)  ·  **next priority**

The big variety push. Full spec in **[MORPHOLOGY.md](MORPHOLOGY.md)** — a genome v2 that
throws out recognizable *and* uncanny creatures (cats, crabs, herons, dragons, aliens) from a
morphotype → trait → part → covering grammar. Takes priority over the M6/M7 stretch below.

- [x] **M8 — Genome v2 + spherical aim.** New schema with **spherical part aim** (azimuth +
  elevation + roll — unlocks tails/wings/horns/necks); migrate `grow` + the generator; bump
  share to `CAM2:`; raise `NODE_MAX`. (Gallery `<View>` consolidation rides here if convenient;
  the remount churn is already fixed by stable keys.)
  **Test:** roll creatures with tails pointing back, fins up, horns forward — all expressible.
  _(built 2026-06-28, checked: aim test + 2000-genome v2 fuzz + in-browser; pending a visual read)_

- [x] **M9 — Part vocabulary (core).** A `style` gene (0..1) selects render variants per
  part. Built the high-impact set: **5 eye styles** (round/beady/slit/compound/glowing),
  **5 mouth styles** (maw/beak/mandibles/sucker/baleen), **horns** (smooth spikes), **pincers**
  (new terminal — crabs!), **wings** (crude membranes), and fins. _Deferred to polish (M16):
  frills, ears, antennae, carapace, articulated wing struts, leg-posture geometry._
  **Test:** build creatures with a beak vs. a fanged maw vs. pincers; each reads distinctly.
  _(built 2026-06-28, checked: 42 tests + in-browser pincers/styles + no errors; pending a visual read)_

- [x] **M10 — Morphotype library + trait sampler.** **24 morphotype priors** (16 familiar +
  8 uncanny) as terse data tables, a generic compiler (morphotype → genome via the M9 parts),
  and the **bimodal sampler** (45% familiar / 35% uncanny / 20% the wild compositional tail).
  Each morphotype is a multivariate prior — coupled ranges + characteristic parts — so rolls
  read as their kind but keep surprising.
  **Test:** random rolls read clearly as cat / crab / heron / dragon / cephalopod and keep
  surprising over a long session.
  _(built 2026-06-28, checked: 42 tests + in-browser variety (28% radial, finite, no
  errors); pending a visual read on whether the species read clearly)_

- [x] **M11 — Divergence engine.** A computed **morphospace** (`morphospace.ts`: 8-D descriptor +
  attractor centroids sampled per morphotype + a **coherence** label), and **niched litters**
  — the 9 offspring spread across morphospace (conservative · exploratory · **saltation** ·
  one **confluence** hybrid) instead of near-clones. HUD shows "≈ shark · 96%" / "~ valley near
  X". _(Coherence-pull-in-mutation deferred — saltation + confluence + the spread deliver the
  divergence; revisit if lineages don't settle.)_ See MORPHOLOGY §11.
  **Test:** a lineage visibly drifts *between* morphotypes instead of staying one shape; each
  litter offers genuinely divergent choices.
  _(built 2026-06-28, checked: 47 tests + in-browser coherence labels; pending a visual read)_

- [x] **M12 — Covering & texture.** A `Covering` gene (type + pattern + scale/contrast/sheen),
  sampled per-morphotype, mutated, and `CAM2:`-shared. The skin shader gained an 8-pattern color
  field (plain/stripes/bands/spots/ocelli/reticulate/mottle/gradient) + a per-covering in-shader
  surface bump (scales=lens cells · fur=streaks · feathers=shingles · chitin/plates=plated seams ·
  slime=wet ripple) via screen-space-derivative normal perturbation, + per-covering roughness/
  metalness presets + a sheen→iridescence term. No asset files. MORPHOLOGY §7.
  **Test:** the same silhouette in fur vs. scales vs. chitin looks like a different animal.
  _(built 2026-06-29, checked: 51 tests + typecheck + build; in-browser the default reads as
  matte spotted fur, a roll came out wet glossy slime, another a hard scaled lizard — all distinct,
  shader compiles with no console errors)_

- [x] **M13 — Motion styles.** The animation rig generalized from "undulation + gait" to **8
  styles** (walk / swim / slither / scuttle / flap / drift / ooze) picked from the creature's own
  morphology (leg/fin/wing/tentacle counts + trunk length + symmetry), each parameterizing shared
  per-node oscillation terms applied by **role** (spine/leg/wing/fin/tail/tentacle): a fish's caudal
  body wave + fin sway, a crab's many-leg metachronal ripple, a bird's wing-beat + body-bob, a
  serpent's lateral wave, a cephalopod's tentacle drift + mantle pulse. Still pure viewer math
  (`grow()` stays static). MORPHOLOGY §8.
  **Test:** a fish swims, a crab scuttles, a bird flaps, a serpent slithers — in character.
  _(built 2026-06-29, checked: 52 tests incl. a style-classification test (fish→swim · crab→
  scuttle · bird→flap · serpent→slither · cephalopod→drift · felid→walk) + deterministic/bounded
  motion; in-browser 8 rolls produced slither/scuttle/drift/flap/walk/swim each matching its body
  plan, no console errors; pending a visual read on the foregrounded animation)_

- [x] **M14 — The Menagerie.** A **MAP-Elites** archive (`src/viewer/archive.ts`) over two
  morphospace axes (limb count × elongation) — every creature that appears (the current one + its
  9-strong divergent litter) is binned and each cell keeps its **most-coherent** specimen. A
  browsable SVG grid (`Menagerie.tsx`, no extra WebGL) fills as you play; click a cell to pull that
  creature as a fresh parent; "you are here" marks the current bin. Plus a **novelty** axis in the
  pressure vector — `scorePhenotype`/`runGenerations` reward morphospace distance from the archive
  (novelty search), so directed runs hunt forms unlike what's been seen. Archive lives in the store
  (engine stays pure) + persists with the session. See MORPHOLOGY §11.4–11.5.
  **Test:** after a session the menagerie holds a wide grid of distinct creatures; the novelty
  steer reliably produces forms unlike what's already there.
  _(built 2026-06-29, checked: 57 tests incl. a novelty-steer test (drives away from the
  reference set) + archive tests (binning in-range, the grid spreads, highest-coherence elite per
  cell, idempotent); in-browser the grid filled 3→25/49 over 20 rolls, clicking a cell loaded that
  specimen (gen→0, seed from the archive), the novelty run advanced gen 0→15, no console errors;
  pending a visual read)_

- [x] **M15 — Smooth skin** *(elevated from far-stretch — biggest "less crude" win)*.
  `src/viewer/smoothSkin.ts`: a signed-distance field = the **smooth union** of the skeleton's
  capsules, polygonized by **marching tetrahedra** (6 tets/cell — watertight, no opaque metaball
  tuning; the iso-surface is exactly the smoothed capsule union, so it hugs the body). Adaptive,
  budget-bounded grid resolution; built once per creature off the render loop (~25–85ms). A HUD
  **skin** toggle (capsules ⇄ smooth, persisted) gates it; the per-covering material carries over
  unchanged (the shader is world-space). Smooth is the **main view** only — thumbnails keep capsules,
  so they stay at framerate; the smooth body is static (motion pauses while shown).
  **Test:** toggle smooth skin → one organic surface replaces the capsule kit without breaking
  on weird topologies; thumbnails still render at framerate.
  _(built 2026-06-29, checked: 61 tests incl. 4 smooth-skin tests (non-empty + finite +
  within padded bounds + spans the body across 30 creatures; deterministic; survives serpent/radial);
  in-browser the toggle flips capsules⇄smooth and rebuilds on every roll with no console errors, and
  a direct in-browser build of the default creature gave a 12,688-triangle surface in 84ms; pending
  a visual read on the organic look)_

- [x] **M16 — Dials & polish.** New directed-evolution axes — **Wings** (reward wing parts),
  **Neck** (reward the head reaching forward of the bulk), and a categorical **Skin** steer (hold
  a covering, e.g. scales; the store seeds the start skin so it's reachable). A **morphotype filter**
  by the "New random creature" roll (bias to one of the 23 kinds). Realized the dormant **frill**
  part (a fanned collar — distinct geometry) that the priors set but never built.
  **Test:** the directed-evolution panel can steer toward "winged + long-necked + scaled".
  _(built 2026-06-29, checked: 63 tests incl. wings/neck steers moving their trait in most
  lineages + the covering steer holding "scales" through a run; in-browser the Wings/Neck/Skin
  controls + a 45-gen run took a furred creature → scales + a wing + a long forward reach, and the
  morphotype filter rolled crab/cephalopod/bird/serpent correctly (right symmetry + motion), no
  console errors. **Phase 3 complete.** Pending a visual read)_

## Phase 4 — Stretch

- [x] **M6 — (stretch) Physics fitness.** `src/physics/fitness.ts` builds the skeleton as a jointed
  ragdoll in **Rapier** (`@dimforge/rapier3d-deterministic-compat`, **lazy-loaded** — its own 2.3 MB
  chunk, kept out of the main bundle), drives the limbs with an oscillating mass-scaled muscle
  torque, drops it on a floor, and measures how far the centre of mass travels; `runPhysicsGenerations`
  selects the movers (greedy + elitism). An **Evolve to walk** panel runs it and shows the distance.
  Self-collision is disabled (collision groups) so the overlapping capsule-union doesn't explode.
  **Test:** run physics fitness for N generations → later creatures travel measurably
  farther than earlier ones; identical seed → identical run.
  _(built 2026-06-29, checked: 69 tests incl. 3 physics tests — distances are deterministic
  (bit-identical replays), finite + non-exploding (< 100 bu) across 14 creatures, and a run strictly
  improves with elitism + replays identically; in-browser "Evolve to walk" lazy-loaded Rapier and
  evolved an 8-gen walker travelling 3.76 bu, lineage advanced, no console errors. **The roadmap is
  complete.** Pending a visual read)_
  **Removed 2026-11-30.** The visual read, months on, was a shambling, twitching mass of legs, for
  four reasons: only the body evolved, under a drive fixed by each joint's place in a list; the joints
  were loose ball joints with no limits and no stiffness, and the limbs passed through each other; the
  score counted toppling over as distance; and playback replaced the body's pose with each node's raw
  physics position, so the creature lost its shape. Since G3 every body has a rig with a gait by its
  build, and that is what the breeder now shows: its stage's **motion** buttons (stand, walk, run; a
  swimmer holds, swims, darts) run the rig in place at a stroll (0.6× its cruising speed) or at its
  sprint, as the valley would. The physics module, its panel, its three tests and the Rapier dependency
  are gone. Making the walkers good would have meant evolving the drive with the body, jointed limits,
  motors, self-collision and an upright score, and such walkers tend to read as toys.

- [x] **M7 — (stretch) glTF export.** `src/viewer/exportGltf.ts` bakes the current creature
  (capsule-union *or* the M15 smooth surface) + simplified feature solids into a static THREE.Group
  with plain PBR materials, and `GLTFExporter` writes a binary **`.glb`** (the procedural covering
  shader can't carry into glTF, so the export keeps the base colour + roughness, not the in-shader
  patterns). An **Export .glb** button in the share bar downloads `cambrian-<seed>.glb`.
  **Test:** export a creature; it opens correctly in another glTF viewer.
  _(built 2026-06-29, checked: 66 tests incl. 3 export-group tests (real meshes, finite
  geometry, non-empty across 20×2 creatures); in-browser the exporter produced a **valid GLB** for
  both modes — `glTF` magic, version 2, intact JSON chunk + length, glTF-2.0 doc with 59 meshes
  (capsules) / 12 (smooth) + materials; the button renders, no console errors. Pending an
  open-in-Blender check)_

---

## Phase 5 — Fidelity & the full grammar (Part 2)

Part 1 (M0–M16) shipped every *system* in [MORPHOLOGY.md](MORPHOLOGY.md), but **not the whole
catalogue**, and playtesting surfaced real fidelity bugs. Part 2's mandate is blunt: **implement
MORPHOLOGY.md in full — every morphotype, part, motion style, and body region the doc specifies —
and fix the visual defects. No simplifying, no cheesing, no "folded into X".** Same rules of the
road: each milestone is an independently-runnable, **tested** slice; the engine stays pure &
deterministic; growth stays bounded & meshable; the 4000-genome fuzz test stays green.

### 5.A — Reported defects (fix these first)

- [x] **M17 — Textures welded to the body (stop the swimming).** The covering shader keyed patterns
  on **world** position, so on a deforming/animated creature the pattern flowed across the skin.
  `CreatureMesh` now bakes a per-vertex **`aBodyPos`** attribute (the vertex's rest-pose / body-space
  position — `restTransform · localVertex`) onto every body geometry (spheres, capsules, and the
  smooth surface), and the shader reads the colour pattern **and** the surface relief from `aBodyPos`
  instead of world position. Because the attribute is fixed to the mesh, the texture is painted into
  the body's own frame and rides the animation/rotation. (The Mikkelsen screen-space-derivative bump
  is kept — it's view-*consistent*; what mattered was making its height field body-locked.) §7.
  **Test:** a surface point keeps the same pattern/relief as the creature animates and the camera
  orbits — the texture is fixed to the body, no swimming.
  _(built 2026-06-29: typecheck + 72 tests + build green; in-browser the shader compiles across all
  covering types (fur/slime/scales/chitin/skin) + the smooth path with no console errors; the
  body-locked mechanism replaces the world-space sampling — pending a visual read that the
  swimming is gone)_

- [x] **M18 — Strict bilateral symmetry.** Bilateral creatures are now **exactly** mirror-symmetric.
  Three breakers were fixed in `grow`: (1) the lateral (yaw) spine bend is dropped for bilateral, so
  the trunk stays on the X=0 plane (the wind/S-curve now comes from the slither *animation*, not the
  static body); (2) `pair:false` parts are snapped to the midline — aimed in the X=0 plane with their
  roll + lateral curl zeroed so a multi-segment tail can't wander off; (3) paired parts are grown by
  **exact reflection** of the first limb (position x→−x, orientation (x,−y,−z,w)) rather than
  re-growing from a flipped aim — quaternion curl/roll don't mirror, so the old approach drifted.
  **Test:** a new invariant — every bilateral phenotype is exactly symmetric under x→−x (each node has
  a mirror within ε) — asserted over 400 forced-bilateral creatures.
  _(built 2026-06-29: probe shows worst mirror error **0.0** across 300 creatures (was up to 2.0),
  Σx ≈ 1e-17; 73 tests incl. the new invariant; morphospace coherence + motion classification stay
  green despite the straighter spine)_

- [x] **M19 — The face: eyes & mouth always read.** Eyes were tiny (≈¼ the head, mean r/bodyR ≈ 0.25)
  and radial creatures only got eyes 60% of the time / never a mouth; ⅓ of all rolls had no mouth.
  Now: eyes are **~2× bigger** (sized to the head, mean r/bodyR ≈ 0.43, **floored at 0.16 bu** so even
  a small-headed creature has a clear eye), **guaranteed** on every creature (bilateral head/face +
  radial crown, no more chance gate); the **mouth is guaranteed** everywhere (head, face-on-body, and
  a new **central maw** for radials — aimed near the +Z axis so grow's radial array collapses it onto
  the front centre) and enlarged.
  **Test:** every creature has ≥1 eye and a mouth; the largest eye is ≥ 0.15 bu (never tiny).
  _(built 2026-06-29: probe → eyes 200/200, mouths 200/200 (were 29/30 and 20/30), mean eye r/bodyR
  0.25→0.43; 74 tests incl. the face invariant; in-browser every fresh roll shows 2 eyes + a mouth
  (radial: a clustered central maw), no console errors — pending a visual read that the face pops)_

- [x] **M20 — Right-rail / gallery layout.** The rail aside was `overflow: hidden` with the gallery as
  `flex: 1`, so the M16 sliders + M6 physics panel squeezed it and the 3×3 grid's rows clipped.
  Fixed in CSS: the rail is now `overflow-y: auto` (scrollable) and the gallery/grid size to their
  content (the grid's three rows come from the thumbs' `aspect-ratio`), so all nine thumbnails stay
  at a usable size and the panels coexist below.
  **Test:** at the standard window size all nine thumbnails render distinctly with no clipping or
  stacking, and every panel stays reachable.
  _(built 2026-06-29: in-browser DOM geometry → 9 thumbnails, 3 rows, 92×92 px each, 0 overlaps, the
  rail scrolls; no console errors)_

- [x] **M21 — Silhouette differentiation (de-samey).** The "sheep with swept-back legs" came from one
  uniform leg builder (azimuth ~4.2, single-direction curl → a back-swept arc). Two fixes: (1) `grow`
  now folds legs at a **real knee** — the shin bends back (the curl reverses + amplifies ×1.5 after the
  first joint) so a leg reads as a leg in a stance, not a curved tentacle; (2) a **posture** system
  (§6.1) — sprawling / digitigrade / plantigrade / hooved / upright — sets each morphotype's leg
  azimuth/curl/articulation/proportion/terminal, so a sprawled croc, a digitigrade cat, a hooved
  ungulate, and a plantigrade bear stand differently. All 15 legged morphotypes assigned a posture.
  (First-class body regions deepen this in M24.) MORPHOLOGY §1/§6/§10.
  **Test:** a battery of morphotypes yields measurably distinct silhouettes (limb posture, stance
  width), not variations on one body.
  _(built 2026-06-29: probe → foot-spread varies by posture (croc 0.57 / lizard 0.45 sprawl vs
  ungulate 0.23 / bird 0.30 tucked), feet reach below the torso; **bilateral symmetry stays exact
  (0.0)** through the knee + mirror; 74 tests + build green — pending a visual read that creatures
  now look distinct)_

### 5.B — Complete the catalogue

- [x] **M22 — Full morphotype library (§4).** Add every named morphotype the doc lists and the build
  lacks: **primate, mustelid, chelonian (turtle), ratite, chimera, arthro-alien, crystalline** (keep
  urchin/starfish), each a real multivariate prior with characteristic parts, covering, and motion.
  **Test:** each new morphotype reads clearly as its kind; coherence stays healthy (mean > 0.45, none
  in the void) with the larger library.
  _(built 2026-06-29: 7 new priors → **30 morphotypes** (20 familiar + 10 uncanny); each a coupled
  multivariate prior (primate = upright grasping ape · mustelid = long tube + short legs · chelonian =
  deep domed plated body + beak · ratite = feathered biped on stilt legs · chimera = winged horned
  tailed mishmash with spliced fins + clashing skin · arthro-alien = 10-leg compound-eyed scuttler ·
  crystalline = spiked glowing-eyed plated rigid form). Centroids + the morphotype filter are
  data-driven off `MORPHOTYPE_IDS`, so they wire in automatically. typecheck + **78 tests** (4 new
  M22 tests: catalogue present ≥30 · all new types grow valid/in-bounds over 280 seeds · each reads
  structurally as its kind [4-leg/2-leg/10-leg/winged/spiked] · each stays coherent > 0.3; the
  existing morphospace test's mean > 0.45 / min > 0.2 holds over the 30-type library) + build green;
  in-browser each new kind rolled a distinctive valid creature (motions walk/flap/scuttle in character;
  coverings fur/plates/feathers/chitin/skin all compile) with no console errors. Fixed one fidelity
  nit found in-browser: turtle/ostrich stub tails no longer render a fish-fin tip. Pending a
  visual read that each new kind reads clearly.)_

- [x] **M23 — Full part vocabulary (§6).** Implement every deferred part with distinct crude geometry:
  **ears, whiskers, gills, plate/scute/carapace** (a shell over a region), **crest, club/barb** tail
  terminals; the missing **mouth styles** (lamprey, proboscis, tusked/fanged); a real **stalked eye**
  on an eyestalk; **articulated wing struts**. Each reachable by the generator + mutation, bounded &
  meshable.
  **Test:** each new part renders distinctly and appears across a sample; the fuzz test stays green.
  _(built 2026-06-29: 7 new `Terminal`s (club/barb/ear/gill/crest/carapace/whisker) + 5 new `PartKind`s
  (plate/ear/gill/crest/whisker), each with a crude distinct renderer; the mouth went 5→**8 styles**
  (added fanged/lamprey/proboscis) via a centralized `partStyles.ts` band lookup (single source of
  truth, re-banded the ~25 morphotype `mouthStyle` ranges to match); stalked eyes = multi-segment
  eyestalks (crab); **articulated wing struts** (finger-bones into the membrane). New builders wired
  into the priors (felid ears+whiskers, fish/shark gills, turtle/crab carapace, songbird crest, wyvern
  barb / dragon barb+club tails, crab stalked eyes) + the wild tail + reachable by mutation. typecheck +
  **83 tests** (5 new: style bands cover all variants · each deferred part grows for its morphotype ·
  re-banded mouths read [bird→beak, crab→mandibles, shark→fanged, …] + the new styles reachable ·
  mutation reaches every new kind/terminal · 300-creature validity+bounds+exact-symmetry) + build green;
  in-browser every new part rendered as a feature across felid/fish/turtle/bird/wyvern/crab/shark/dragon
  with no console errors. (Updated the morphospace "dragon reads as a winged beast" test to admit chimera
  as a basin sibling — the descriptor can't see covering; M26's sheen/headedness dims separate them.)
  Pending a visual read.)_

- [x] **M24 — Bauplan: structural attractor basins, the guaranteed face & the mouth organ.**
  _(Re-scoped from "body regions" per playtest feedback — creatures were drifting into mouthless,
  eyeless, scatter-limbed blobs.)_ A pure, deterministic **bauplan pass inside `grow()`**
  (`developBauplan`) pulls the legs onto a canonical body-plan layout (biped/quadruped/hexapod/octopod
  slot table, lerped by a new **`coherence`** gene — the "weirdness" dial) and **guarantees a prominent
  face** (eye-set + mouth) on every creature, synthesizing it if mutation deleted it. Mutation now
  **respects structure**: the face is protected from removal/retyping, legs are never scattered
  (`reaim`/`addAppendage` are decorative-only; a new `changeBauplan` adds/drops a leg *pair*), and
  `confluence` grafts decorative parts while keeping the parent's face. The **mouth is a real organ**
  (open jaws, red interior, tongue, teeth — front-facing); the grown **eye bulb is floored** so it
  always reads. The **smooth surface** meshes only the body skeleton (features draw as solids) with a
  per-cell **radius floor**, fixing the floating/shredded thin-part gaps. A live **Coherence** slider
  (wild↔canonical) dials it. _(Neck/tail as first-class typed regions + the explicit trait-vector
  layer are deferred — not part of the reported defect.)_
  **Test:** legs land on canonical slots (symmetric); the face survives 20 generations of breeding (no
  eyeless/mouthless blobs); coherence dials the limb pull; smooth legs reach the body; fuzz + exact
  symmetry stay green.
  _(built 2026-06-29: typecheck + **91 tests** (8 new in `bauplan.test.ts` + a smooth-skin leg-coverage
  test; the `aim`/`morphospace` tests adjusted for the guaranteed face) + build green; in-browser every
  fresh roll AND every generation of harsh breeding (saltation/confluence ×6) kept eyes + a mouth (0
  faceless), legs stayed canonical, smooth mode built, the Coherence slider + all controls wired with
  no console errors. Pending a visual read on the mouth organ + smooth fix.)_

- [ ] **M25 — Full motion library (§8). — DEFERRED INDEFINITELY (2026-07-18).** Idle animation was
  removed from the project entirely: the procedural undulation/gait pass (`viewer/animation.ts`, the
  M13 motion styles, the jaw-gape idle) read as wobble rather than life and was judged not to earn
  its keep, so creatures now hold the static rest pose `grow()` produces. Building *more* gaits on
  top of a deleted system is moot. **Do not pick this up as "the next milestone."** Reviving it means
  first re-litigating whether idle motion belongs at all.
  _(Physics fitness (M6) and its recorded-gait playback were left in place then; both were removed on
  2026-11-30, when the breeder's stage took up the valley's rig and gaits: see M6.)_
  <sub>Original scope, for the record: **hop** (crouch→launch→land), **trot/gallop** (with a body
  bound), **glide** (wings held, slow bank), **jet** (mantle pulse), **writhe/hover** (uncanny idles);
  plus Spore-style **motion primitives keyed by limb role** (author abstract gaits, retarget per
  limb) for motion beyond pure sine math.</sub>

- [x] **M26 — Morphospace descriptor dims (§11.1).** Brought the descriptor to the doc's full
  dimension set by **adding headedness + sheen** (now 10-D: the eight structural dims plus these two).
  **headedness** is computed from the grown spine — the constriction between the body's widest point
  and the narrowest point of its forward half — so a heron or ungulate pinches toward a head while a
  slime or urchin scores a flat 0. **sheen** is read off `covering.sheen`, the one surface axis, which
  is what tells structurally identical basins apart (chitinous insectoid vs. furred ursid, wet
  cephalopod vs. dry horror).
  _(The structural **coherence pull** the original M26 specced was implemented in M24 as the bauplan
  pass + the tunable `coherence` gene, so this milestone was just the descriptor dims.)_
  **Test:** _(built + checked 2026-07-18)_ catalogue-wide self-labelling **47.1% → 57.3%**;
  chimera self-labels **22/40 → 27/40** and is misread as a dragon **4 → 1**; both new dims carry real
  variance (σ ≈ 0.26 / 0.29, on par with elongation's 0.20) so neither is a dead axis; `describe()`
  stays deterministic and every dim finite in [0,1]; the coherence + niching tests stay green.
  **168 tests** (5 new, in `tests/engine/morphospace.test.ts`). `binKey` reads dims 0–1 only, so the
  Menagerie grid is unaffected by the append.

---

## Phase 6 — See them, then set them loose (Part 3)

Two directions at once: an honest way to **look** at creatures (they were judged from a turntable
in software screenshots), and a **world** to drop them into — so the bodies you breed have to eat,
sleep, hunt, breed and die, and keep evolving there. Same rules of the road; `src/sim/` is held to
the engine's determinism discipline (seeded RNG only, headless-tested, `Math.random` banned).

- [x] **M27 — Offline rendering + headless capture.** The CDN HDR environment threw on any failed
  fetch and blanked the canvas; replaced by a procedural studio environment (PMREM'd once per
  renderer, shared by every viewport). `scripts/shoot.mjs` renders URL-param views headlessly.
  **Test:** with no network, the app renders; `node scripts/shoot.mjs out "seed=3&bare=1&spin=0"` writes a PNG.

- [x] **M28 — Skin that reads.** The covering looked like TV static: the bump fed a 0..1 relief in as
  a height in body units (slopes ~30 → saturated normals). Physical relief heights, every procedural
  term band-limited against the pixel footprint, `MeshPhysicalMaterial` (fur/feather sheen, slime/
  chitin clearcoat, iridescence by the sheen gene), baked crease AO; `?dbg=N` shows one shading term.
  **Test:** fur, scales, plates and slime read as distinct clean materials at any zoom.

- [x] **M29 — Smooth skin v2.** Round-cone field (tapering chains are one smooth limb, not beads),
  welded indexed mesh with gradient normals (no facets), SDF ambient occlusion, a narrow-band grid +
  exact primitive culling (3× the triangles at similar cost), per-primitive blend; hybrid is default.
  **Test:** bodies are single organic forms with soft creases; smoothSkin tests assert welded, outward,
  unit-normal surfaces.

- [x] **M30 — The Specimen Studio.** A main stage + lateral/anterior/dorsal orthographic plates with
  scale bars + a face close-up, all in one WebGL context (drei `View`); an x-ray skeleton overlay; an
  inspector (nearest kinds, measurements, 10-D descriptor, parts, covering); a **Bestiary** of every
  morphotype; a **motion preview** (walk / run / eat / sleep). Dev: `?studio=1 ?bestiary=1 ?bones=1
  ?motion= ?gaitphase= ?studiocam=`.
  **Test:** Breed → Studio shows the creature from every angle; the Bestiary adopts a specimen.

- [x] **M31 — Anatomy pass.** Carapaces are shells polygonized from the trunk's own field (not an egg);
  haunches no longer compound into a ball on short trunks; legs attach interpolated along the chain;
  hexapods+ grow slender **arched** arthropod legs; feet always reach the ground; wings are built from
  the shoulder — **folded feathered wings** shrink-wrapped to the flank and **membrane wings** with
  fingers and scalloped billowing skin — and birds get tail fans.
  **Test:** spiders read as spiders, turtles wear shells, birds fold their wings (anatomy/wings tests).

- [x] **M32 — The ecosystem engine.** `src/sim/`: a seeded terrain (lake, meadows, woods, rock),
  traits read off the anatomy (diet from the mouth, speed from leg reach, senses from eyes, weapons and
  armour, habitat, endo/ectotherm from the covering, allometric metabolism/lifespan), and a world of
  creatures with energy/fatigue/health/age choosing to flee, sleep, eat (graze/fruit/algae/scavenge/
  hunt), breed or wander. Breeding mutates with the breeder's operators; drift past a morphospace
  threshold founds a new species. Balanced over 20-day headless runs (predator-prey cycles, a rescue
  band so rare species can always breed).
  **Test:** `tests/sim/world.test.ts` — determinism, grazing, hunting, births/mutations/deaths,
  starvation, habitat constraints.

- [x] **M33 — The World view.** The ecosystem in 3D: biome terrain whose meadows yellow where grazed,
  a lake, fruit bushes showing their fruit, woods; a day/night sky; time-warp 1–48×; a census with a
  population chart, a creature card (needs, traits, follow-cam, take-home-to-breeder), a field
  journal of births/kills/speciation/extinction; release your creature or a stranger.
  **Test:** Breed → World: creatures graze, hunt, sleep at night, breed and die; the census moves.

- [x] **M34 — Living motion.** A bone per skeleton node, the smooth skin skinned to it (round-cone
  distance weights), features riding their bones; a procedural gait (trot / tripod / alternation from
  one phase rule, arched sweeps, slither and swim waves, tails, head bob, eat, sleep).
  **Test:** in the World and the Studio motion preview, legs step in phase and the skin deforms
  without tearing (rig tests).

- [x] **M35 — World performance.** Per-actor LOD (full / lite / silhouette), merged capsule kit,
  budgeted skin builds, hitbox picking: ~5–7k → ~520 draw calls at 150 creatures.

- [x] **M36 — Mouths that close.** Jaws hinge on the lip bisector and articulate in the World
  (shut at rest, chewing, agape on the hunt); a mammal's mouth rests shut everywhere.

- [x] **M37 — Mammals.** Necks between trunk and head (rising per link, the head held level),
  narrower skulls, a **cranium + muzzle** skull (two or three links: eyes and ears on the cranium,
  nose, whiskers and mouth on the muzzle), **muzzled mouths** (a thin lip line on the muzzle, only
  the mandible drops, canines/incisors only, the jaw wearing the coat, a wet nose pad), plain tails
  sized per kind (bear stub, horse switch, cat sweep), legs rooted inside the torso under the
  shoulders and hips, coat-covered paws with toes, forward-facing ears with an inner ear, upright
  apes and bipeds standing on their hips. Dev: `?studiocam=face|headside`.
  **Test:** cats, dogs, bears, deer and mice read as themselves in the Studio side and face views
  (mouthLine muzzled test, anatomy stance test).

- [x] **M38 — Flight.** Winged walkers take off, cruise, bank, stoop and land: an altitude in the
  sim (trips, escapes and approaches are flown; feeding and sleeping wait for touchdown; nothing
  lands on the lake; walkers can't reach a bird on the wing), spread feathered wings that beat
  about the shoulder, legs tucked in flight, a Studio `fly` preview.
  **Test:** in the World (`?world=1&warm=60&follow=aloft`) birds fly between meals and land to eat;
  `tests/sim/world.test.ts › flight`.

- [x] **M39 — Behaviour you can see.** Herd alarms (kin bolt together), the young keep to a parent,
  bites are lunges and the bitten flinch, mood bubbles (Zz / heart / ! / claws) with a `moods`
  toggle; eyelids that blink and close in sleep; jawed mouths of every kind rest shut.
  **Test:** in the World, a herd scatters together from a hunter, a courting pair shows hearts.

- [x] **M40 — A living landscape.** Grass tufts that sway and show grazing (cropped straw stubble,
  regrowth), wildflowers, lobed broadleaves and conifers, a depth-shaded rippling lake with a
  lapping foam line, world-space ground detail (turf patches, soil, rock strata).

- [x] **M41 — The tree of life.** A panel drawing every species ever as branches through time
  (founding, splits, extinctions), click to follow a living member. Plus: radial bodies arrayed
  about the vertical (sea stars lie flat, octopuses squat), slug-like slimes with eyestalks that
  reach their eyes, low-domed turtles.

- [x] **M42 — Seasons.** A twelve-day year: a spring flush of grass, summer fruit, an autumn of
  turning leaves, a lean, cold winter with snow on open ground and bare broadleaves. The ecology
  follows smooth climate curves; the look (`yearLook`) keeps snow and leaf-fall inside their own
  seasons, so the first morning of spring is green.
  **Test:** `tests/sim/world.test.ts › seasons`, `tests/sim/seasonLook.test.ts`.

- [x] **M43 — The documentary.** An auto-director that cuts between the most interesting things
  happening (hunts, births, flights), with narrated captions; synthesized ambience and spatial
  creature calls (Web Audio, no assets).

- [x] **M44 — Save & resume a world.** `saveWorld`/`loadWorld` (src/sim/persist.ts): the static
  world rebuilds from its seed, every dynamic piece — fields, creatures, carcasses, species, log,
  history and the RNG's own state — is restored, genomes stored once each as share strings with
  identity kept. A loaded world continues **bit-for-bit** as the original would. The World bar
  saves to a file and opens one; the world is also kept in the browser and resumed next visit.
  **Test:** `tests/sim/persist.test.ts` (save → load → both run on → identical serialisations).

- [x] **M45 — Anatomy pass III.** Toed feet (a bird's three-forward-one-back on bare scaly shanks
  coloured like its bill; a lizard's clawed fan; a frog's pad-tipped toes); eyes sunk into the
  skull with coat-covered lids; reptile and frog mouths that shut as a seam (only a croc's small
  teeth show); frogs that crouch on springing haunches (no more spider-arched vertebrates);
  primates whose arms hang from the shoulders with ears on the sides of the head and tails from
  the back; songbird-sized heads; every necked body plan grows a head; coat markings kin to the
  coat; and a proper hash for per-creature variety (every iris used to come out blue or red).
  Dev: `?studiocam=feet`, `?bseed=N`.
  **Test:** `tests/viewer/feet.test.ts`, `jawed.test.ts › seam`, `random.test.ts › marking
  colours`, `rng.test.ts › unitHash`.

- [x] **M46 — Courtship & young.** A pair circle each other for a display (head high and bobbing,
  tail raised, a bird's wings half-open and shivering) before they mate; an idle partner joins the
  dance. A juvenile bolts with its fleeing parent, even from sleep. Dev: `?follow=courting`.
  **Test:** `world.test.ts › courtship & young`.

- [x] **M47 — Weather.** Half-day spells, wet or dry by a hash of (seed, spell) with seasonal odds;
  a wet spell clouds over, rains (snows, in the cold) and clears. GPU rain streaks and snowflakes
  ride the camera; the sun dims, the sky greys, the fog closes in, soaked ground darkens and shines;
  a rain hiss joins the soundscape; showers bring the grass on. A pure function of seed and time.
  Dev: `?wx=rain|snow`. **Test:** `tests/sim/weather.test.ts`.

- [x] **M48 — Fast-forward.** Skip a day, a season or a year: the world runs in a Web Worker (shipped
  over as a save, folded back with `adoptWorld`), then a chronicle says what happened — births,
  deaths by cause, species that arose and died out. **Test:** `tests/sim/fastForward.test.ts`
  (worker round-trip ≡ running in place, bit for bit).

- [x] **M49 — A balance that lasts.** Guild caps (water / hunters / grazers), stalk-and-pounce
  hunting (prey notice a crouching stalker late; a failed dash is given up), cover (small prey dive
  into bushes), recolonisation (a lost founding stock may wander back in), lineages that keep their
  heads under segment mutations. Over 4 seeds × 2 years every kind survives in most runs (before:
  three species left). **Test:** `world.test.ts › a living balance`, `mutate.test.ts › head`.

- [x] **M50 — Evolution you can read.** Species portraits (an offscreen R3F root renders any genome,
  cached by share string) on the census rows, the creature card and the fast-forward chronicle; the
  card sets a species' founder beside the animal you're watching and says what changed, in words
  (`howItDiffers`), and where the species branched from. **Test:** `tests/sim/lineage.test.ts`.

- [x] **M51 — A river and a voice.** Every valley drains its lake through a meandering stream (a
  valley lowered toward meadow height, a channel cut in its floor); the documentary's captions can
  be read aloud by the browser's speech synthesis. Dev: `?look=river`.

- [x] **M52 — Faces and fur.** Readable mammal eyes, muzzles that narrow to the nose, a lip line that
  ends under the eye, no lip fold hanging under the chin, no beaked cats (a mouth-band audit and
  test); leopard rosettes break into arcs; new sessions start on a russet fox-dog, framed closer;
  **shell fur** — twelve combed, tapering strand layers over a pelt in the close-up views (hero,
  Studio, portraits, the World's selected animal), skinned on the rig, fading out where a strand
  would be sub-pixel.

- [x] **M53 — Nests, eggs and ambient life.** Egg-layers lay clutches in nests that hatch a third of a
  day later; a hungry hunter raids an unguarded nest; the narrator and the documentary director tell
  and film it. Fireflies on warm nights, butterflies by day; leafy clumped tree crowns, conifers and
  bushes instead of faceted gems. **Test:** `world.test.ts › nests and eggs`.

- [x] **M54 — Two review passes.** A verified review of Part 3 and an adversarial check of its fixes:
  19 bugs fixed — species bookkeeping and caps counting eggs and pending clutches, deferred
  speciation for eggs, recolonised and re-released species, a river that never raises a lake bed,
  the leg-only bare shanks. **Test:** `world.test.ts › bookkeeping that holds`.

- [x] **M55 — Visual audit I: eyes, coats, tails, body plans.** No merged eye pairs; gaze by kind
  (cats and apes forward, deer sideways); every lidded eye seated in the real skin with a curved,
  fibred iris; coats read as sRGB (no more bleached greige), bellies in the coat's own hue; reptile
  tails that rest on the ground; quadrupeds deepest at the chest, on longer legs whose knees and
  elbows bend the right way; head-heavy fish, rope snakes, bipeds standing over their feet.
  **Tests:** `tests/engine/eyes.test.ts`, `tails.test.ts`, `bodyplan.test.ts`,
  `tests/viewer/eyeSeat.test.ts`, `creatureMaterial.test.ts`.

- [x] **M56 — Visual audit II: faces, wings, plumage, and the odd ones out.** Fish with lidless
  metallic eyes on the sides of the head and seam mouths; feathered wings as one continuous sheet
  painted in feather tiers (folded and spread); bills running on from the brow; imbricated plumage
  instead of turtle scutes; teardrop birds; frogs with broad flat heads, crown eyes and folded
  jumping legs; turtles with a horn shell over leathery skin; dragons with long reptilian skulls and
  elbowed membrane wings; primates with a chest and some muscle; flat nose pads with nostrils;
  clumped fur; the followed World creature in the fine skin. **Tests:** `wings.test.ts › plumage
  sheets`, `beak.test.ts`, `bodyplan.test.ts › frog / dragon`, `jawed.test.ts`.

- [x] **M57 — Bodies at rest and in their prime.** Apes wear bare faces (a skin mask the coat and
  the fur shells give way to, a matte skin nose, brown eyes); sleepers lie down on their bellies with
  their legs folded (the last joint's fold solved against the floor, so a deer's long cannons don't
  drive through it); carcasses go limp with their eyes shut; the young wear a youngster's
  proportions (big head and eyes, short legs, stub tail) until well on to maturity. Dev:
  `?motion=sleep|dead`, `?juvenile=1`, `?follow=young`, `?look=carcass`. **Tests:**
  `tests/viewer/face.test.ts`, `tests/engine/juvenile.test.ts`, `rig.test.ts › asleep / carcass`.

- [x] **M58 — Gaits that grip.** A walk takes shorter steps than a run; quadrupeds break into a
  rotary gallop with a flexing back; a steady stance stroke, a per-leg swing sized to its reach and
  the trunk's sway undone at the hips keep a planted foot planted (slip from ~35% of the body's speed
  to 1–8%); feeders solve their neck bend and chest dip so the mouth reaches the grass with every
  foot planted. **Tests:** `rig.test.ts › walk / gallop / feeder / planted foot`.

- [x] **M59 — Watching them.** The follow camera sees through leaves, trunks and berries along its
  sightline (a dithered tunnel that widens toward the creature); heads turn to what a creature is
  dealing with — prey, predator, mate, attacker. **Tests:** `tests/world/foliage.test.ts`,
  `rig.test.ts › look`.

- [x] **M60 — Bodies by their plan: arthropods of tagmata.** An insect is a head, a thorax carrying
  all six legs and a legless abdomen; a spider a cephalothorax carrying its eight legs, its eyes and
  its chelicerae, with a big abdomen behind it on a narrow waist (one trunk with the legs spaced
  down it read as a caterpillar and a tick). The legs radiate from the thorax — front pairs reaching
  forward, hind pairs back — and a spider's knees peak over its back; beetles close glossy wing-cases
  over the abdomen, split by a dark seam and wearing the body's own markings. Arthropods lie down
  with their feet still on the floor and die with their legs curled under them. The rig's trunk runs
  through the leg-bearing section, and a lineage keeps its thorax (legs come and go a pair at a
  time). Three silhouettes retuned: ratites (a long neck held up on long legs), mustelids (a thick
  low tail, small round ears), cats (long and lean, a round head with big ears). **Tests:**
  `bodyplan.test.ts › insect / spider / crab / ratite`, `rig.test.ts › insect glance / arthropod lies
  down / dead arthropod`, `mutate.test.ts › arthropod keeps its thorax`, `mandibles.test.ts ›
  chelicerae`.

- [x] **M61 — Crabs.** A wide, flat carapace (a thin chitin skin over the body's own shape — a
  one-node trunk's shell was a sphere of its radius, so every crab wore a ball), a pair of chelipeds
  held out in front ending in real claws (a swollen palm, a fixed and a hinged finger, dark at the
  points), four pairs of walking legs splayed low to the sides, eyes on stalks at the front edge.
  Limb roots now start inside a shaped body node instead of at its full radius. **Tests:**
  `bodyplan.test.ts › crab`, `smoothSkin.test.ts › crab's carapace`, `claw.test.ts`.

- [x] **M62 — Apes.** A reared trunk is a torso — chest broad over a narrower waist and hips, no
  belly swelling between them (a pear) — with the head on the shoulders (no neck), close-set eyes on
  the brow above the muzzle, and long, near-straight arms hanging down and out so the knuckles rest
  on the ground: a gorilla's or a baboon's silhouette instead of a seal's. Hands, like tails, rest on
  the ground and never pass through it. **Test:** `bodyplan.test.ts › ape`.

- [x] **M63 — Deer.** Every hooved leg has its four links (a deer that drew three sat on legs half
  its body's depth, a pig on stilts); a shallower, compact trunk instead of a deep humped one; the
  neck rising steeply from the shoulders; ears almost always; a low skull with the muzzle running
  straight on from the brow (a domed cranium with the muzzle drooping off it read as a camel).
  **Test:** `bodyplan.test.ts › stand on their legs` (a deer's legs now at least 0.85 of its depth).

- [x] **M64 — Standing straight.** Cats, dogs and bears stand with their legs straight down under the
  body (each leaned out up to 27° from the shoulder — an A-frame stance, every one a newborn foal);
  dogs carry a bigger head with big pointed ears on a lower, thicker neck and a long bushy tail (a
  slim raised neck, a small head and stub ears read as a fawn). **Test:** `bodyplan.test.ts › legs
  straight down`.

- [x] **M65 — Theropods.** The generic biped (an upright walker on a deep two-link trunk — a blob, a
  cartoon dinosaur, a penguin) is a theropod: a level body balanced over two long, strong legs, a
  long tail held out behind to counterweigh a big-jawed reptile head on an S-curved neck, small
  arms. **Test:** `bodyplan.test.ts › theropod`.

- [x] **M66 — Birds' heads.** A bird's and a raptor's skull is round or broad (the raptor was pinned
  to a tall, narrow wedge and the bird drew any skull at all: heads and necks merged into a hood, a
  cobra's). **Test:** `bodyplan.test.ts › bird's head is round`.

- [x] **M67 — The breeder's litter redraws.** Picking a parent or rolling a new litter left the
  gallery showing its first nine creatures: drei's `<View>` judges a view offscreen by its WINDOW
  position against the canvas's SIZE, and the gallery's canvas sits in the right-hand rail, so every
  thumbnail went dark after its first frame. Each thumbnail now draws itself, scissored, into its
  button's rectangle measured against the canvas's own. Bears are brown, not salmon pink.
  **Test:** `tests/viewer/scissor.test.ts` (and a driven Breed session: every pick and reroll redraws).

- [x] **M68 — Quick picks.** A breeder pick no longer recompiles shaders: swapping a litter disposed
  all nine thumbnails' materials before their replacements rendered, so three freed the programs they
  shared and linked them again (4–14 per pick — a 100–500 ms compile each on a real GPU). Every
  canvas now keeps the programs it compiles (`KeepPrograms`). Skin weights cost half as much (and no
  longer put a stalk-eyed creature's body on the wrong bones); the hero shows a new creature at once
  and sharpens a moment later; the lineage saves when the browser is idle; thumbnails redraw only
  when they change. **Tests:** `programs.test.ts`, `rig.test.ts › stalk-eyed skinning`; driven
  sessions — every pick and reroll redraws, and 12 rapid steps settle on the current litter.

- [x] **M69 — The World's camera and load.** WASD or the arrow keys pan over the ground (Shift
  hurries; panning takes the camera back from following and the documentary); the zoom goes in to a
  creature's whiskers. The scene mounts paused while three compiles its shaders — in parallel where
  the browser has `KHR_parallel_shader_compile` — behind a short "Waking the world…"; portraits wait
  for idle time and encode off the main thread. **Test:** `tests/world/keyPan.test.ts`.

- [x] **M70 — Stances, frills, close-ups.** A body's legs share one stance, decided from their mean
  splay (a third of turtles sprawled the fore and stood the hind on posts), and crocodiles and turtles
  sit wholly in the sprawl (a third of crocodiles stood on thin columns). Frills are ribbed ruffs
  round the neck (`frill.ts`), not a pale disc. In the World a creature near the camera wears its
  fine skin, built one per frame behind every plain skin. **Tests:** `bodyplan.test.ts › sprawl /
  legs agree`, `frill.test.ts`.

- [x] **M71 — Snakes, fish, frogs, whole limbs.** A resting snake lies in a loose S (the rig poses it,
  each animal its own lie; it straightens to slither). Fish are deep and flattened side to side, thin
  steadily to a slim tail stalk, and carry an anal fin. Frogs sit up on their forelegs with long hind
  feet folded beside them, big eyes on top, and a closed mouth that stays on the face (a flat head's
  lips no longer slide under the chin). Thin limbs come out whole in every skin — no dashed tails or
  legs. **Tests:** `rig.test.ts › resting snake / fish hangs straight`, `bodyplan.test.ts › fish /
  frog sits up`, `mouthLine.test.ts › lips stay on the face`, `smoothSkin.test.ts › thin limbs whole`.

- [x] **M72 — Apes, still snakes, ears, cats and dogs.** Apes knuckle-walk, arms hanging from the
  shoulders as front legs (they lay swept out behind). The litter's and the bestiary's snakes lie in
  the rig's resting S (`restPosed`). Ears open forward and out, so a profile shows them; cats and
  dogs carry their heads on thicker, lower necks, stand on sturdier legs, and hold their tails back
  and up. **Tests:** `bodyplan.test.ts › ape's arms / cat's or dog's tail`, `rig.test.ts › still
  view S`, `ear.test.ts`.

- [x] **M73 — Body waves, ape hands, octopuses.** A slitherer's and a swimmer's wave runs head to
  tail at the body's own speed (it ran backward, a third as fast). An ape rests its hands on the floor
  when it lies down and feeds hand to mouth, one hand at a time; arms too short to reach (a
  theropod's) leave the head to go down to the food. Octopuses stand a tall mantle over arms rooted
  beneath it and sprawled along the ground; every radial arm curls like its siblings. **Tests:**
  `rig.test.ts › body wave / ape rests its hands / feeding`, `bodyplan.test.ts › octopus`.

- [x] **M74 — A front door: main menu, saved games, settings.** The game opens on a main menu
  (Continue · New game · Load game · Settings · Controls · Quit) with a creature turning behind it;
  New game sets up a name, the first creature and the valley (seed; lively, sparse or empty). `Esc` or
  ☰ opens the in-game menu over any screen (the screen stops drawing, the valley's clock stops). A save
  is the lineage and the valley together, in a named IndexedDB slot, exportable to a file; whatever is
  read is checked, and a save that will not load changes nothing. Settings (graphics level or its
  parts, sound and volume, autosave, mood icons, hints, the turntable) are kept in the browser, and
  the graphics options derive one `RenderQuality` object every renderer reads. **Test:** open the
  game → New game → breed two generations → `Esc` → Save game → breed on → `Esc` → Load game → the
  saved generation is back; reload the page → Continue and the save are still there. **Tests:**
  `tests/ui/settings.test.ts`, `saves.test.ts`, `game.test.ts`.
- [x] **M75 — Half the frame.** The valley was drawn twice every frame: the fish spawn's material was
  transmissive, which makes the renderer redraw the whole opaque scene into a refraction buffer.
  Without it the main pass halves at every level and camera (Low, overview: 1.65 M triangles and 301
  draw calls → 0.83 M and 201). Creatures wear a skin by distance — a third, coarser one (under half
  the triangles) past the detail bands — built in the background, the cheapest first. The valley's and
  the Studio's code loads when they are first opened. **Tests:** `tests/world/renderCost.test.ts`
  (no transmissive materials; the distant skin's size and bounds).

- [x] **M76 — The first review, fixed.** A fast-forward never lands on a valley that was swapped
  under it (a new game, a load, a reset each end the run). A save is one family tree of numbered
  creatures with every gene inside its bounds, and a load changes nothing unless all of it reads.
  `Esc` opens the menu from a slider or a tick box (not from a text field), a held key opens it once,
  the screens behind it stop drawing, and a screen that fails — or whose code cannot be fetched —
  shows a card with a way out instead of a blank page. World skins are built ahead of the render
  (surface, skin weights, shell), kept once built, and chosen by a level of detail that does not
  flicker at its edges. **Tests:** `tests/world/worldStore.test.ts`, `skins.test.ts`,
  `tests/ui/saves.test.ts`, `game.test.ts`, `keys.test.ts`, `browserKeep.test.ts`,
  `tests/engine/share.test.ts`, `lineage.test.ts`.

- [x] **M77 — The body plans, one by one.** Twenty-odd plans reworked against proportions measured
  in chest depths: cats and dogs (one skull, ears on its corners, a wedge of a trunk, a level back);
  mice and bears; fish (a wedge of a head, a long sail, a keel) and sharks (a snout, a raked blade,
  slits); birds (one tail) and hawks that are not pigeons; dragons that stand and wyverns that are
  bipeds; deer with necks that reach the grass; urchins with a coat of spines, a horror of its own,
  slugs, slender eye stalks; turtles, chimeras, theropods, ostriches; crocodiles with jaws, lizards
  with necks and whip tails, slim weasels. Feeding keeps every foot planted: bipeds tip at the hips,
  long necks arch, sprawlers hold still. **Tests:** `tests/engine/bodyplan.test.ts` (per plan),
  `morphospace.test.ts`, `parts.test.ts`, `tests/viewer/rig.test.ts › feeding`, `wings.test.ts ›
  fin cuts`, `ear.test.ts`, `nose.test.ts`, `mouths/beak.test.ts`.

- [x] **M78 — The second review, fixed.** Bred bodies keep the rules their founders keep: an ear is
  one flap on the skull, a one-link trunk is not shrunk by its taper, a trunk rears by degrees
  (`rearedness`), a youngster's head is big for its body and not bigger than it. Gill covers and
  slits are traced over the skin (`gills.ts`) and a midline fin's base follows the back. The skin
  queue is its own module (`skinQueue.ts`): a youngster's adult body is ordered at what the camera
  calls for now, and a body waiting for its first skin builds no shell in the render. A lineage whose
  numbering has run away is renumbered on load; the Studio's camera keeps its angle when a pose
  changes; the main menu no longer depends on the creature being bred. **Tests:**
  `bodyplan.test.ts › bred bodies`, `juvenile.test.ts`, `tests/viewer/gills.test.ts`,
  `framing.test.ts`, `tests/world/skins.test.ts › built to order`, `saves.test.ts › runaway
  numbering`, `keys.test.ts › a part that fails`; in a browser, `?failstage=1` → the failure card →
  Main menu → the menu.

- [x] **M79 — Surfaces that read.** A shut mouth is one seam in the skin (no crossed strokes, no
  cords past the cheeks); a relief's slope is measured at every pixel, so scales and plates no
  longer break into squares (`fineRelief`, on at Medium and High); thinning fur keeps the coat's
  tone; a trunk, a neck and a tail are curves, not cones with a crease ring at every node.
  **Tests:** `tests/viewer/mouths/jawed.test.ts`, `mandibles.test.ts`, `mouthLine.test.ts`,
  `creatureMaterial.test.ts › the relief's slope`, `bodyField.test.ts › chains`.
- [x] **M80 — Cut stone, plumage, scales.** Crystal is the eighth covering: flat facets that meet in
  sharp edges and mirror the sky face by face, shard clusters for horns and back spines, and a
  crystal beast that wears them. Feathers and scales are overlapping scallops laid along the body.
  **Tests:** `creatureMaterial.test.ts › a crystal hide`, `› plumage and scales`, `shards.test.ts`,
  `tests/engine/plans/crystalline.test.ts`, `covering.test.ts › every covering is a gene`.
- [x] **M81 — Crabs, fish and sharks.** A crab has pincers, arched legs and stalk eyes on its
  shell's rim; a fish and a shark have heads that run on from the body, fins in their places, a gill
  cover that crosses the flank, and their tail fins in the picture (`finBounds`). **Tests:**
  `tests/engine/plans/fish.test.ts`, `tests/viewer/claw.test.ts`, `gills.test.ts`,
  `framing.test.ts › a finned body`, `bodyplan.test.ts › crab`.
- [x] **M82 — Plans reworked in parallel.** Weasels that arch, hawks that stand, apes with
  shoulders, brows and fists, chimeras with raised wings and a mane — each fixed in its own checkout
  against its audit notes, judged before/after by an independent viewer, and merged with a proof
  that no other plan's founders moved. **Tests:** `tests/engine/plans/mustelid.test.ts`,
  `raptor.test.ts`, `primate.test.ts`, `chimera.test.ts`, `bodyplan.test.ts › an ape's hips`.

- [x] **M83 — The valley by the square.** Grass, crowns and bushes are drawn a square at a time, each
  culled on its own in the main pass and the shadow pass; far grass is thinned; a square of grass is
  re-posed only when it changes; empty berry slots are not drawn; the sun's shadows are redrawn every
  other frame. **Tests:** `tests/world/cells.test.ts`.
- [x] **M84 — The last of the parallel plans.** Foxes (a stop, paws, a brush), crocodiles (scutes, a
  bladed tail, a skull narrower than the body), theropods (a wedge of a skull, clawed hands, three
  toes), and the many-legged alien as a myriapod of armoured rings. **Tests:**
  `tests/engine/plans/canid.test.ts`, `crocodilian.test.ts`, `biped.test.ts`, `arthro-alien.test.ts`,
  `bodyplan.test.ts › a plain tail's style gene has one cut to a band`.
- [x] **M85 — A second wave of plans.** Sea stars, tortoises, urchins (quills), lizards and every
  walking sprawler's limb, snakes, deer, frogs, bears; solid spots; scales over the brow. **Tests:**
  `tests/engine/plans/starfish.test.ts`, `chelonian.test.ts`, `urchin.test.ts`, `lizard.test.ts`,
  `serpent.test.ts`, `ungulate.test.ts`, `anuran.test.ts`, `ursid.test.ts`.

- [x] **M86 — A third look by eye, and bodies that keep their room.** Slugs with a small soft mouth,
  wyverns with a dragon's skull, ratites with a small head and no straw of a tail fan; the new meshes
  checked in the World; animals on the ground no longer stand inside each other, the lighter giving
  way, a hunter at its prey and a courting pair let be. **Tests:** `tests/engine/plans/slime.test.ts`,
  `wyvern.test.ts`, `ratite.test.ts`, `tests/sim/world.test.ts › room`.

- [x] **M87 — Octopuses, webbed feet, bears.** An octopus with two eyes, arms broad at the head and
  fine at the tips, each bending its own way, joined by a web; frogs on webbed hind feet; bears with
  the hump over their shoulders and a level muzzle; the coat running on over every furred paw.
  **Tests:** `tests/engine/plans/cephalopod.test.ts`, `tests/viewer/feet.test.ts › webbed`,
  `tests/engine/plans/ursid.test.ts › hump`.

- [x] **M88 — A fourth look, and breeding that stays coherent.** Natural eyes (browns first) and
  natural markings on familiar animals, dragons with wings, a slug's small mouth; bred parts whose tips
  fit their kind, head parts on the head, no mutation-born second faces, and proportions that step by a
  share of themselves. **Tests:** `tests/viewer/iris.test.ts`, `tests/engine/random.test.ts › a
  familiar frog`, `tests/engine/mutate.test.ts › bred offspring stay coherent`.

- [x] **M89 — A faster valley, and a fifth look.** A simulated year 40% faster (plants gridded,
  heights sampled onto tiles), one year in four dry; from an independent look at seed 8: nothing
  floats, dragons fold their wings at rest and wear reptile heads, birds' feet under their hips, a
  hawk's hooked two-toned bill, heads kept one tone under bands, a shark's pointed snout and dark eye,
  a crab's stout legs and heavy claws, face portraits from outside the body.
  **Tests:** `tests/sim/weather.test.ts › dry years`, `tests/engine/ground.test.ts`,
  `tests/viewer/wings.test.ts › folded`, `tests/viewer/mouths/beak.test.ts › a hawk's bill`,
  `tests/engine/plans/wyvern.test.ts › a dragon's head`, `tests/viewer/face.test.ts › a plain head`,
  `tests/engine/plans/fish.test.ts › a shark's snout`, `tests/engine/bodyplan.test.ts › a crab's legs`,
  `tests/viewer/framing.test.ts › a face's portrait`.

- [x] **M90 — Cut stone, a mouth of flesh, and hops that land.** The crystalline beast's hide cut into
  flat faces, outline and all; the horror's crown mouth a funnel of flesh with a knobbed rasp; a
  saltation child that comes down near no plan takes back its lineage's proportions (structure kept),
  and one that flipped symmetry lands whole in the nearest plan of its own, in its lineage's colours.
  **Tests:** `tests/viewer/facets.test.ts`, `tests/viewer/mouths/ring.test.ts › a sucker's throat`,
  `tests/engine/landing.test.ts`.

- [x] **M91 — A sixth look: grins, a cat's face, a dragon's folded wing.** From an independent review at
  seed 13: the crystal cut no longer tears (no turned faces; legs and face uncut), closed mouths no
  longer grin (the lip line sweeps about the head's vertical), the cat has a cat's face (slit eyes, a
  small rose nose, stripes over the brow), a dragon's folded wing is a great sail on slim bones, a crab's
  claws fold in before its face, a songbird's head is round on a feathered neck, a feathered tail
  lies in a trough, and stripes are narrow and dark, giving out under the belly.
  **Tests:** `tests/viewer/facets.test.ts`, `tests/viewer/mouthLine.test.ts › a closed mouth doesn't
  grin`, `tests/engine/plans/felid.test.ts`, `tests/viewer/wings.test.ts › hangs from the wrist`.

- [x] **M92 — A seventh look: the scores rise.** Mean 4.06 → 4.29 between looks. Bears always eared,
  pelts' rare morphs a mammal's; folded wings without a peg; side-set eyes on the ostrich and the
  songbird; a cut crystal shaded by its own faces; a standing crest; level seam mouths; the World card's
  portrait drawn first. **Tests:** `tests/engine/plans/ursid.test.ts › always has ears`,
  `tests/engine/random.test.ts › a familiar pelt's rare colour morph`, `tests/viewer/mouthLine.test.ts
  › frown`, `tests/engine/plans/ratite.test.ts › looks out of the sides`, `tests/viewer/portraitQueue.test.ts`.

- [x] **M93 — What the seventh look left.** A shark's crescent tail and deep gill slits; an octopus's
  round eye; a mouse low on bare pink paws; a crab's claws folded in on slim arms, fingers short of
  each other; alien eyes with a lit iris round a slit, in a rim of hide, and ringless compound domes;
  arthropod legs that taper to points; a weasel's narrow head tapering to a dark nose. **Tests:**
  `tests/viewer/wings.test.ts › crescent`, `tests/viewer/gills.test.ts`, `tests/viewer/feet.test.ts ›
  bare pink paws`, `tests/viewer/claw.test.ts › folded in across its face`, `tests/engine/juvenile.test.ts`,
  `tests/engine/plans/mustelid.test.ts › wedge of a head`, `tests/viewer/nose.test.ts › weasel`.

- [x] **M94 — An eighth look, harder.** A cut stone without camouflage; dragons and rats always
  tailed; a hawk's hooked bill; an urchin on its spines, one maw per radial body; an octopus's eye; a
  tortoise's shell over its legs; flat crab claws; smooth plumage on head and breast; mouths as creases
  in the hide; a rat's naked tail and pink ears; fur fuzz on the outline; small mood bubbles near; a
  jaw under a dog's and a bear's muzzle; grey shanks; banded edges blended; swept, ringed horns.
  **Tests:** `tests/viewer/creatureMaterial.test.ts › crystal`, `tests/engine/bodyplan.test.ts › always
  have a tail`, `tests/viewer/mouths/beak.test.ts › hawk's bill`, `tests/viewer/mouthLine.test.ts ›
  drawn once`, `tests/engine/plans/urchin.test.ts › tube feet`, `tests/engine/plans/chelonian.test.ts ›
  over each leg's root`, `tests/viewer/feet.test.ts › naked`, `tests/viewer/face.test.ts`,
  `tests/viewer/bodyField.test.ts › has a jaw`, `tests/viewer/horn.test.ts`.

- [x] **M95 — Thin limbs drawn exact, and a tenth look.** Legs, tails and arm tips too thin for the skin's
  grid drawn as exact swept tubes, at their own girth at every fineness; a dragon's folded wing draped
  down its flank in pleats; an urchin a low round dome with pale-tipped spines; a crab's legs swept back,
  a spider's arcing out; a horror's crown mouth its own skin rolled over a rim, ringed by feelers; no
  ring round a stretched trunk at each node; a fish's tail a broad fan; a dog's and a bear's muzzle a
  wedge under a straight bridge; a chimera's mouth a jaw or a beak; a cut stone's faces meeting in
  creases, lit face by face. **Tests:**
  `tests/viewer/limbTubes.test.ts`, `tests/viewer/wings.test.ts`, `tests/engine/plans/urchin.test.ts`,
  `crab.test.ts`, `arachnid.test.ts`, `horror.test.ts`, `tests/viewer/mouths/ring.test.ts › rim`,
  `tests/viewer/smoothSkin.test.ts › the maggot`.

- [x] **M96 — An eleventh look (3.32), and a deer named a deer.** Identification by hide and telltale
  parts (98% of founders, from 90%); horror feelers round the crown; a wyvern no giraffe; a shark's tail
  stock; a snake's head; a dog's brush; a frog's round lids; a sea star's smooth arms; level whiskers;
  an ostrich's shaggy plumes; a hawk's dark hooked bill; a lizard's wedge of a head; eyes seated on flat
  skulls; paws no wider than the wrist, legs one tone down to them; cupped ears with a pale inside;
  an insect's eyes seated as domes, its feelers fine, no letterbox mouth; no dark ring where a leg's
  skin hands on to its exact tube; a weasel's short pile; an ostrich's broad bill and downy head;
  no seam painted across a slug's face.
  **Tests:** `morphospace.test.ts › a deer is no dog`, `horror.test.ts`, `wyvern.test.ts`,
  `fish.test.ts`, `serpent.test.ts`, `canid.test.ts`, `lids.test.ts`, `starfish.test.ts`,
  `whiskers.test.ts`, `creatureMaterial.test.ts › shaggy`, `beak.test.ts`, `lizard.test.ts`,
  `eyeSeat.test.ts`, `feet.test.ts › knows its legs`, `ear.test.ts › a deep cup`,
  `bodyField.test.ts › feelers`, `arthro-alien.test.ts › feelers rise`, `limbTubes.test.ts › no dark ring`,
  `pile.test.ts`, `beak.test.ts › an ostrich's bill`, `creatureMaterial.test.ts › short down`,
  `jawed.test.ts › a slug's shut mouth`.

- [x] **M97 — A twelfth look (3.45), and its worst diagnosed in parallel.** Legs with joints; a horror with
  no face (a band of glowing eyes, rising feelers, a lamprey's maw); a crystal trunk as one cut stone; a
  theropod's sleek feathers, toothy jaw and bare shanks; a fish's gill cover on its skull and a tail stock;
  reptile jaws along the side of the head with teeth outside them; brown eyes, not grey ball bearings; a
  hawk's neck; a centipede's plates; pointed tail and tentacle tips; a crocodile's low keeled plates; a
  python's net, not crackle glaze; a shark's narrow head over a crescent mouth; horns as one sheath; a
  bear's barrel on columns, its short snout and its ears facing the camera; a slug's taper and feelers; a
  weasel's small nose, low ears and full tail; wings at the shoulders and back spines that point out.
  **Tests:** see PROGRESS M97.

- [x] **M98 — A thirteenth look (3.32, framed wider), spiders' eyes and snakes' heads.** Face eyes
  pressed into the skin (no goggle past the outline); fur grain along the coat's lay; a cat's fine dense
  markings and tawny coat; domed plates; a tortoise's scutes in rows; whisker pads only on a cat; a slime
  hide's soft papillae and a slug's mantle; a chimera's tail sting; an urchin of one colour; shut reptile
  jaws showing only their animal's teeth; markings of another hue laid solid, an insect's mostly its own;
  each scale its own shade; eyes seated by the skin along their aim; a snake's spade head on a neck, its
  open round eye and its seam; a spider's cluster of lenses, short chelicerae, tapering legs; a bird's tail
  closed at rest under its coverts, barred on a banded coat; an ape's jutting jaw, crest, forearms and
  broad nose; a wyvern's level tail, arm-wings and parted horns; an ostrich's long flat bill; a dragon's
  level tail, folded wing laid to its body, spines and horns apart.
  **Tests:** see PROGRESS M98.

- [x] **M99 — What the thirteenth look left, diagnosed plan by plan.**
  - deer: a grazer's straight neck carried forward, its head bowed, broad nose pad, dapples, knobbed knees.
  - bear: a dark nose pad, never a cat's pink button.
  - octopus: a raised gold eye and long arms curling at the tip.
  - crystal: a beast of stones from head to toe.
  - cat: its throat meets its jaw at an angle; whiskers fanned from the pads.
  - fish: a pointed snout with a jaw and gape, a gill cover in relief, a narrowed tail stalk.
  - mouse: bead eyes, thin pink ears, a plain coat.
  - crab: eyes on the shell's front rim, a toothed broad front, folded mouthparts.
  - insect: elbowed feelers, faceted eyes, a dark plain cuticle, tapering legs.
  - chimera: a net, not a harness; paws; two fine fangs.
  - bird: a smooth breast, the folded wing in the back's tone onto its tail, a shut bill.
  - crocodile: one flat hull, no rings, a snout that narrows to its tip.
  - arthro-alien: plated rings, a dark cuticle, lens clusters, forcipules under the head.
  - Plus the fixes an independent review confirmed.
  **Tests:** see PROGRESS M99.

- [x] **M100 — A fourteenth look (3.68), and parts an animal is never without.**
  - The review of round 2's commits: a fish's jaw only on a bony fish, a long crab's shell closed, every ring
    plated.
  - Tails, ears, wings and whiskers that define a plan are certain.
  - From its list: a cat's pads, ears and back; a dog's head and muzzle; a deer's knees, hocks, hooves and
    nose; a songbird's bill, head and wing; a chimera's eyes and legs; a slug's face and mantle; a fish's
    pectoral and jaw; a dragon's chest, head, fangs and wings; a crab's stalks and claws.
  - A second round: smooth hand-overs from skin to tube on every limb; a lizard's sprawl; a tortoise's neck,
    feet and dome; a shark's slits and foils; a crocodile's seam on its drawn skin; an ostrich's spoon bill
    and three toes; a theropod's seam and folded arms; an octopus's small rings and whole web; a hawk's
    hooked bill and hanging tail.
  **Tests:** see PROGRESS M100.

### Next up (unchecked — pick from here)

#### The front door (before anything else)

- [x] **A menu that always opens.** On the main menu the page froze for seconds at a time: the backdrop
  creature was drawn at full quality in an always-on loop (about 70 draw calls and 209,000 triangles a
  frame, 12 fur shells being 90% of it), 3.5-9 s a frame with no GPU acceleration. Measured in a
  software-GL browser, a click on Settings now takes 7-10 ms (3-7 s before). Not yet measured on a hardware
  GPU.
  - The menu's stage is lazy, never mounted on a software renderer or in safe mode, starts still and
    without fur, and turns (with its fur) only once a frame is proven fast.
  - Graphics lower themselves to Low on a software renderer or slow first frames, with one line saying
    why; `?safe=1` starts with the lowest graphics and no backdrop.
  - The page shows a static shell before any JavaScript runs; the entry chunk is 107 KB gzipped (461 KB
    before).
- [x] **No draw waits for a shader.** A Windows laptop (Chrome on Direct3D, RTX 5070 Ti) showed the real
  cause: the creature's shader took 52 s to build, and the first draw that used it held the page until it
  was done (a 32 s block after a 20 s wait gave up; on `main`, the whole 52 s).
  - `programs.ts guardDraws`: a draw whose program is still building is skipped and drawn when it is
    ready; a creature is held back whole. Portraits and still canvases are drawn again once it is.
  - The stage waits for its shaders however long they take (the page is free meanwhile).
  - Each covering's relief is compiled only into the programs that wear it (`COVER`, `BARE_LEGS`,
    `USE_SCUTES`): the creature's fragment shader is about a third of its size. Ten plans render
    pixel-identical.
- [x] **A loading screen in front of every game screen.** The same laptop's Chrome had restarted its
  graphics process onto the processor's own Radeon 610M, the RTX idle beside it. There the breeder opened
  as a dead screen: 87 s without an answer (one wait for the creature's shader alone took 86 s, and the
  shader then failed to link), each pick another 100 s, and every tab of the browser slowed with it.
  - `ui/LoadingGate`, `ui/gate.ts`: a screen is mounted behind a loading screen and let in only once it
    is ready: its shaders built, a frame drawn whole (`programs.ts DrawnWhole`), the litter drawn in its
    skins, its frames measured. It shows its steps and a clock; the menu is always a click away, and a way
    in regardless after 12 s. The breeder, the valley and the Studio are each gated when opened.
  - A first verdict cheaper than 100 ms but slower than 33 ms is timed twice, and lowers the graphics if
    the game may (`PACE.smoothMs`); the valley measures its median frame and lowers once if under 24 a
    second (`WORLD_SMOOTH_MS`). The lowering happens behind the loading screen, and is measured again.
  - Where the drawing is slow on a computer's built-in graphics, the loading screen and the lowered-
    graphics notice name the chip and say how to give the browser the graphics card (`gpu.ts slowGpuHint`).
  - Repaired on the way: the litter stayed blank once a thumbnail had been held for its shader (marked
    drawn, never redrawn); the guard went in after a canvas's first frame (a 4 s block); the menu's stage,
    taken down mid-build, held the page 9 s in `loseContext` (a context is now given up once its builds
    are done, 20 s at the most); a timed frame that left a held creature out was timed cheap; polling a
    deleted program warned on the console.
  - Measured with an empty shader cache, Start game to the breeder: 15-35 s on the Radeon 610M (no task
    over 1.2 s), 9-14 s on the RTX 5070 Ti; 1.6 s on the RTX once its shaders are kept. The valley on the
    Radeon: 27 s behind its loading screen, then 20-24 frames a second at Low.
- [ ] **What the front door left.**
  - The first entry to the breeder on a software renderer still holds the page for some seconds.
  - The valley is still too heavy for a software renderer: it warns, but is not lighter.
  - The creature's shader now builds in a second or so on Direct3D, whatever its covering, on either chip:
    FXC, the compiler Chrome's Direct3D path goes through, unrolls every loop whose count it knows, and the
    noise octaves now run to a count it cannot know (`OCT`). Compile and link, the shader cache bypassed,
    RTX 5070 Ti (the Radeon 610M within 0.1 s of it): skin 3.3 → 1.2 s, scales 2.2 → 1.0, fur 4.0 → 1.25,
    fur with a bare tail 4.5 → 1.25, feathers with bare legs 5.3 → 1.6, chitin 3.4 → 1.15, slime 3.4 → 1.2,
    plates 2.0 → 0.95, a tortoise's scutes 2.1 → 1.0, crystal 2.4 → 1.05. A first entry to the breeder has
    every program built in 6 s, not 17, on either chip. 24 views of 15 plans render identical before and
    after on SwiftShader and on the RTX; on the Radeon 6 of them differ by a shade in 1-4 pixels.
  - Drawing a creature costs a little more since the octaves were rolled: a furred close-up with its twelve
    shells 8-11% on the Radeon (71 → 77-78 ms a frame at 960×600, two measurements), 2% on the RTX; other
    views 2-5%. Each loop's first octave worked out before it, so no step is chosen inside, gets that view to
    6% but builds 60-90% slower (fur 2.0 s, a bird 3.0 s): what is left is the rolled loop itself.
  - Not done: reading the relief in one place would take another 0.3 s off each program, but Direct3D then
    rounds a few pixels a shade differently (2 of 24 views on the RTX, 8 on the Radeon).
  - A tortoise shell's program still draws Direct3D's "potentially uninitialized variable" warning, from
    the early return its pattern takes for the scutes (`patternField`).
  - A lowering from High to Low builds the stage's shaders again (shadows off: 10 s more on the Radeon,
    measured before the octaves were rolled).
  - On a built-in chip with 512 MB of its own memory, a second tab of the game in the valley leaves none
    for the first: a frame a second, the chip idle.
  - One deleted program is still polled somewhere on the way in, and warns on the console.

#### The simulation: making it a game (agreed 2026-11-17)

Principle: the player changes the pressures, never the animals directly. The breeder is the one place for
artificial selection.

- [x] **1. Evolution you can see.** Works on any map, so it comes first.
  - Trait-over-time charts for a species (size, speed, coat, diet).
  - Species cards: where it lives, what it eats, what eats it, how it differs from its founder.
  - Causes of death, per species and over time.
  - The lineage film: a species' body over the generations as a strip of portraits.
  - Adopt a lineage: follow "your" species and be told when it splits or dies out.
  **Done (2026-11-20).** The trait charts, cards and deaths by cause were there; added the film (a
  species' typical body each dawn it has visibly changed, at most twelve frames, on its card) and adopted
  lines (☆ on the card; a split, a renaming or an extinction anywhere in the line is announced, with a way
  to its card).
- [x] **2. A planet with climate zones.** Built together, so terrain is rewritten once. **Done (2026-11-22):**
  built in the branch `planet` ("The planet, in a branch" below) and merged into main: a new game is played
  on a valley or on a planet of its own design.
  - A small sphere you can rotate, with no map edge. Distant animals as simple markers, full bodies when
    zoomed in.
  - Climate by latitude: ice caps, temperate belts, desert, tropics.
  - Oceans and islands that isolate populations, so species split by geography.
  - Costs to plan for: terrain, movement, the grass grid, the camera, plant rendering and saves all assume
    a flat square today; the 165-creature cap is a rendering budget; old saves will not carry over.
- [x] **3. Selection that is real.** Traits matter differently by place.
  - Camouflage: coat colour against the local ground changes how easily a hunter spots prey.
  - Mate choice: crests and bright colours attract mates and hunters alike.
  - Fur or bare skin against temperature; body size against cold.
  - Replace the per-species and per-guild quotas with ecological limits where the food web can carry it.
  **Done (2026-11-20)** (sim/selection.ts). A coat is seen against the ground under it (the scene's own
  colours, snow in the depth of winter): hunters spot a matched one only nearer, and a matched stalker
  creeps nearer unseen. Crests, frills, a bright coat and a bold pattern draw mates and hunters alike. A
  coat of fur or feathers is warm blood: a small body pays more for a hard winter than a big one, a big one
  a little for a hot summer; the cold-blooded slow down instead. A grazer or a swimmer breeds only where
  the grass and fruit, or the algae, around it can carry one more (`foodWebCarries`); a hunter is held by
  what it catches (a gate on the prey in sight left no hunter past its fourth generation). The quotas stay
  as the valley's ceiling, with the limits inside them, not in their place: loosened, the valley sat at its
  hard cap, where no minority kind can breed. Ten fifty-year valleys with all of it: hunters past generation
  20 in all ten (canids to 155, felids to 142), 80–148 alive and 6–13 kinds at the end; rodents reach
  generation 20 in 6 of ten and one valley's median coherence fell to 0.54 — see "Selection's side effects".
- [ ] **4. Levers on the environment.**
  - Shape it: sea level, temperature, rainfall, forests, a land bridge or a strait.
  - Events: an ice age, a volcano, a meteor, a plague, then watch what radiates into the gaps.
  - Introductions: release a bred design as an invader and see whether it lasts.
  **Built (2026-11-20), but for the terrain:** the 🌦 climate menu sets a colder or warmer age and a drier or
  wetter valley, and sets going an ice age, an ash winter or a meteor; "a plague on it" is on a species'
  card (sim/levers.ts, each told in the journal, saved with the valley). Releases are the introductions.
  Sea level, forests, a land bridge and a strait wait for the planet's terrain. **On the planet (branch
  `planet`, 2026-11-22):** the sea is a lever, and a lower sea closes straits into land bridges; forests
  still wait.
- [x] **5. Scenarios.** Goals that give a run a point: "get something to colonise the ice cap", "keep three
  levels of the food chain alive for 100 years".
  **Done for the valley (2026-11-20)** (sim/scenarios.ts): "Three levels for a century", "Through the ice
  age" and "A walker takes wing", chosen in the new-game panel; the goal and where it stands at the foot of
  the view, won or lost at a dawn, in the journal. The ice cap waits for the planet. **On the planet
  (branch `planet`, 2026-11-22):** "Life on the ice" and "Across the water".

#### What a 26-year valley showed (proposed 2026-11-20)

Read from a valley 301 days old (year 26): 7,714 births, 2,601 of them mutated, and 27 speciations. Every
one of the 27 new species had a single member, ever, and died with it. Rodents, felids, insectoids and birds
were still at generation 0–1, re-seeded by copies of their founders. Only the two big herbivores evolved,
and their bodies came apart: the ursids went from 32 body nodes to as many as 74, coherence 0.71 → 0.56
(the worst 0.29). The one aquatic species changed little, held down by the lake's algae. The birds did fly
(half were aloft), but nothing on screen said so.

- [x] **The valley's bar and creature panel, repaired.** The bar's menus ("+ release", "world") opened
  under the creature panel. The panel's ✕ didn't close it: in documentary mode the director picked a new
  subject at once. A year's fast-forward moved the day on twelve with no year shown, and zoom and
  keyboard panning crawled.
  - The bar sits above the side panels. On a narrow window it wraps onto a second row, and the panels sit
    under it at its measured height (`--bar-h`).
  - The creature panel: ‹ n of N › steps through its species' living members (`,` and `.` too). ✕ closes
    the panel but keeps the selection, and the camera keeps following. `I` opens it again, and so does a
    creature clicked.
  - The clock shows the year beside the day: "Year 26 · day 301" (`yearNumber`, twelve days to a year).
  - A wheel notch zooms 1.8× as far, a drag pans 1.4× as far, and the keys pan at 0.95 of the camera's
    distance a second (0.6 before).
  **Test:** select a creature and open "+ release": its list shows over the panel. ›, `.` and `,` step
  through its kin. ✕ closes and `I` reopens the same creature. With documentary on and the panel closed,
  the panel stays closed. "year" moves the clock from Year 1 to Year 2. At 1100 px wide the bar wraps and
  the census starts below it.

- [x] **Species that can last.** A species is a population, not one mutant.
  - Split by clusters: once a day, a species with ≥ 8 alive whose members fall into two groups further
    apart than `SPECIATION_DIST`, each at least 4 strong, becomes two. A lone mutant is variation.
  - Mates mix: a child takes each numeric gene from either parent, and its plan from one, swapping parts
    where both plans match. Budding kinds stay clonal. Mates prefer their own look.
  - Releases and new valleys start varied, not as clones. Immigrants come from a seed bank of the
    species' last living genomes, mutated a little each day, not from its founder.
  **Test:** ten seeds, fifty years each, headless. New species reach five members and live two years.
  Species of one are rare. Rodents, fish and birds pass generation 20.
  **Done (2026-11-20).** Splits wait six dawns of two groups apart (`SPLIT_*`, sim/species.ts); a population
  whose average body drifts past `SPECIATION_DIST` takes a new name ("felid α has become felid β"); mates
  cross (engine/crossover.ts); immigrants come from a bank of the last eight living genomes. What it took
  besides: a fish lake with food for its fish (algae ×2.3), the cold-blooded breeding on a fair meal, prey
  that fears only hunters that hunt (it had spent two days in five running), a diet that holds across births
  (`DIET_SHIFT`: within two years every canid had become a grazer), bigger litters for small bodies, hunters
  weighing what prey is worth, and a minority floor of 16 (6 for hunters). Ten valleys, fifty years
  (`scripts/valley-report.ts`): 9–23 lasting new species each, 0 species of one; generation 20
  passed by birds in 10 of ten, fish in 9, rodents in 8 (not in valleys 11 and 17; with the selection round
  on top of it — camouflage, display, the cold by size, food limits — birds 8, fish 9, rodents 6: see
  "Selection's side effects" below).

- [x] **Bodies that hold together.** A body's viability, worked out at birth, has a price.
  - Viability comes from coherence, fused or useless limbs, node count against the plan's, asymmetry and
    contorted joints. Very low: the embryo fails. Low: dearer upkeep, less health and speed, fewer mates.
  - The valley's structural mutations follow the plan: pairs in canonical slots, only the plan's own
    parts. Each node costs upkeep, so a part that earns nothing shrinks away.
  **Test:** ten seeds, fifty years. The median coherence of the living stays ≥ 0.6, and nine bodies in
  ten stay within 1.3× their founder's node count. Lineages still drift far enough to split.
  **Done (2026-11-20).** sim/viability.ts scores a body against its line's first founder (coherence lost,
  node bloat, limb chains fused, curls contorted, symmetry lost): below 0.25 it is stillborn; above, its
  upkeep is dearer and mates pass it over. The fin ↔ leg path is not charged (a walking fish reads as no
  plan, but is its line's own). Ten valleys, fifty years: median coherence of the living 0.65–0.84 (with the
  selection round, 0.54–0.86: one valley under 0.6, see below); nine bodies
  in ten within 1.10–1.25× (1.08–1.19× with selection) of their founder's nodes; 9–23 (4–26 with selection)
  lasting new species each.

- [ ] **Water, land and air by degree.** Capacities replace the habitat label:
  - swim
  - walk: legs that can carry the body
  - breathe water: gills, with a time limit ashore
  - breathe air: a time limit under water
  - stay moist: slime and bare skin dry out on land

  The rest of the milestone:
  - A `limbForm` gene from fin to leg, and a fluke-to-tail one, so the in-between forms can grow. A
    pinniped and an otter-like join the morphotypes.
  - Semi-aquatic lives: forage in the water and haul out to rest. A fish can flop into the shallows.
  - The starter cast holds two or three aquatic species and a semi-aquatic one, and the lake grows more
    food.
  **Test:** an otter-like forages on both sides of the shore. In seeded runs with a crowded lake and a rich
  shore, a fish lineage gains legs and spends a third of its time ashore in some seeds. In seeds without
  that opportunity it never does.
  **Built (2026-11-20), one part of its test open.** Traits carry swim, walk and breath ashore (sim/traits.ts;
  the habitat label is read off them). A paired fin's or a leg's `form` gene (0 fin … 1 leg) grows a lobe,
  joints, a foot, or folds a leg to a paddle and a flipper (grow's `expressForm`); every step is viable, and
  each step of crawl reaches further up the water's margin and what grows there (model's `canStand`). The
  otter and the pinniped are morphotypes; the starter cast has fish, cephalopods, anurans and otters, and
  the lake grows more. An otter forages both sides of the shore (fruit on the bank, algae in the lake), a
  seal hauls out to sleep, a lobe-fin caught ashore makes for the water before its breath runs out (tests).
  Open: in seeded shore runs (`--scenario shore`, sixty years) no fish line crossed to legs: fin form drifts
  to 0.1–0.27 in shore and control valleys alike, so the push toward land is still too weak to see. Not
  built: a fluke-to-tail gene.

- [x] **Flight by degree.** A lift ratio, wing area against mass^⅔, replaces `wings && mass < 9`.
  - Below 0.4 there is no flight.
  - From 0.4 to 0.8, a glider: it launches from a height and can only come down.
  - Above that, powered flight, with its climb, speed and time aloft set by the ratio and its energy.
  - A `wingDev` gene grows a wing from a flap, and a web of skin between the legs is a glider's patagium.
  - Flight you can see:
    - a shadow under everything aloft, at every graphics level
    - higher flight paths and soaring
    - perches in tree crowns
    - the census's count of those aloft
  **Test:** a glider can't climb, and a heavy body with small wings can't take off. Gliders appear in some
  seeded runs with woods and ground predators. A flier's shadow shows at Low.
  **Done (2026-11-20).** Lift is 0.6 (span/s)²/s off the wing's open span (`wingSpanFactor`, shared with the
  drawn wing: below a gene of 0.15 a wing is a flap, scaled down); a leg's `web` is a patagium (a flank of
  skin to the next leg behind, drawn in the skin field; its area carries a glide, never more), and drifts by
  point mutation. Gliders leap and come down at their glide ratio; fliers climb and cruise by their spare
  lift and pay more the less they have. Big fliers ride the thermals, high and cheap; fliers roost in the
  broadleaves' crowns at night (sim/stands.ts lists the trees the scene draws), out of reach of walkers. A
  soft shadow lies under anything aloft at every graphics level; the census counts those aloft. Tests: a
  stub-winged or overweight bird stays down, a glider never climbs, roosting and soaring; over ten
  fifty-year valleys gliders appeared in eight, never more than 28 at once (with webs drifting three times
  as fast and costing nothing, in all ten, up to 87).

- [x] **The player's cast.**
  - New game: choose the kinds and their numbers (two or three aquatic by default), re-roll a kind's looks,
    or paste `CAM2:` strings. Each game's founders vary within their plan.
  - Take a creature home, breed it, and release it as its own named species, "bred from ursid α": as many
    as you like, where you click.
  - Clone a creature ×N from its panel, or boost a species from the census.
  **Test:** two new games with different seeds show visibly different felids. A bred ungulate, released,
  appears in the census and the tree of life under its own name, with its parent recorded.
  **Done (2026-11-20).** The new-game panel edits the cast (kinds, counts, ↻ another look, a pasted
  `CAM2:`), kept with the game (sim/cast.ts); a look is a number, so a game keeps the founders it showed.
  Felids of seeds 11 and 12 lie 0.09 apart in morphospace with different coats. "take home" notes the
  creature's species; the breeder's line released again is "ungulate β, bred from ungulate α" (journal,
  census, card, tree of life), as many as you like, where you click. Clone ×1/×5 on the panel, "+5 more"
  on the species card.

- [x] **God mode.** A sandbox switch, off in scenarios, with every act told in the journal.
  - Creatures: clone, cull, smite, heal and feed, carry one elsewhere, make a pair breed.
  - The world: an algae bloom or a fruit glut, rain or a drought now, a mutation-rate dial, immigration on
    or off.
  **Test:** each act works from the panel, the census or the bar, and is told in the journal. With god
  mode off, none is offered.
  **Done (2026-11-20).** sim/god.ts: heal and feed, carry (click the ground), make breed, smite (a carcass),
  cull (none); a bloom, a glut, rain or a drought now (`skyNow`, `dryNow`), the mutation dial (0×–3×),
  immigration on or off. Switched from the "world" menu; its acts sit on the creature panel and a ⚡ menu,
  and are told in the journal in gold. Off, every act does nothing (tested); it is not offered in a scenario.

- [x] **Room for a planet.** Groundwork before the sphere:
  - `sim/world.ts` (about 2,000 lines) split by concern.
  - The simulation stepped in a worker, with the view drawing from snapshots.
  - Far creatures drawn as markers, so more can live than can be drawn whole.
  - The valley's autosave moved from localStorage (880 KB at year 26, against a quota of about 5 MB that
    the breeder shares) to IndexedDB.
  **Test:** a valley of 600 creatures holds its frame rate. A fifty-year valley saves and loads, and a
  reload continues bit-for-bit.
  **Done (2026-11-20).** sim/world.ts (2,574 lines) is a facade over model, species, population, behaviour,
  motion and fields. The valley is stepped in a worker (world/simWorker.ts); the page draws from a mirror
  (sim/replica.ts) that frames keep exactly the world (a save of one is a save of the other, tested), and a
  change made on the page hands the worker its world. Past 80 bu, and beyond the nearest 90, an animal is a
  marker. A valley holds 165, 330 or 600 (chosen with the game). The valley's autosave is in IndexedDB
  (ui/valleyStore.ts). On the laptop's RTX 5070 Ti: 600 creatures at 57 fps (330 at 59, an ordinary valley
  60); at 16× the worker keeps 28 fps where the page managed 20. Ten fifty-year valleys (1.6–3.2 MB) each
  reloaded as saved and ran on a day identically.

- [x] **The planet, in a branch** (item 2 above), in this order: first how it feels and how big it is,
  then the one seam the simulation needs, and only then the planet itself. (The markers, the worker and
  `world.ts` split by concern are done already, on the valley.)
  1. [x] **A feel prototype: the planet lab** (dev: `/?lab=planet`, `src/lab/planet/`). Today's creatures,
     the valley's starter cast at the valley's crowding (about 240 bu² of land each), on a bare planet:
     noise continents, the valley's hills and colours, its trees, a sea, a shell of air. A globe camera
     spins it from orbit and becomes the valley's orbit view near the ground (one camera, no switch); a
     click follows an animal. Radius, relief, land and sun are sliders, and `?r=…&view=…&follow=1` makes a
     shot repeatable. Throwaway. **Done (2026-11-21).** What it showed:
     - **Size.** With a third of the planet land, the valley's 165 / 330 / 600 animals at its crowding
       need radii of about 95 / 135 / 180 bu. From 10 bu up, the horizon is then 44–60 bu off and 19–25°
       below level: a small world's curve, nothing like Earth's. The valley's 14 bu of relief makes a lumpy
       limb from orbit.
     - **Cost.** On the RTX 5070 Ti, 58–60 fps at the ground with about 25 bodies whole, once their first
       skins and programs are built (the first ten seconds stall, as they do in the valley). On the Radeon
       610M, 31–60 fps at the ground, and 60 in orbit over a 250 bu planet with 600 animals and its trees.
     - **Countershading.** The creature shader shaded backs and bellies against the world's +Y, which is
       wrong everywhere but the north pole. A shared switch (`setRadialUp`) shades them against the
       planet's up; off, the valley and the bench are shaded exactly as before.
     - **Coastlines.** Coloured at the grid's corners, every shore and wood's edge came out in steps a
       cell wide. The ground is coloured per pixel from its interpolated height and damp instead.
     **Chosen (2026-11-21): a big world.** A radius of 250–400 bu, 30 bu of relief and 60% land, and the
     camera and controls kept as they are. Every one of these is set for each game, along with more besides
     (step 7). What a planet that size means:
     - **Room.** Its land is 12–30 valleys. At the valley's crowding that would be 1,950–5,000 animals; the
       600 the largest valley holds leave each 800–2,000 bu² (the valley gives 242), and from the ground at
       400 bu only 9–15 are near enough to draw whole. So step 6 raises the count (measured first: the
       lab's 600 at 400 bu draw at 58–60 fps at the ground on the RTX 5070 Ti, 35–53 on the Radeon 610M),
       and a game's founders start in one region and spread: a world that fills over the generations, its
       far-flung lines kept apart by distance. Encounters per creature-day are the check.
     - **Ground.** The lab's 256 cells a face are 2.5 bu at 400 bu (the valley's are 1), and its 3,000 trees
       stand one to every 400 bu² of land (the valley's one to 100): the detail levels and culling of step 6
       carry more weight on a big planet.
  2. [x] **The `Surface` port, on the flat valley.** One interface for the ground (`src/sim/surface.ts`):
     where a body is, how far from another, which way it faces and how it turns, what the ground is like
     under it, and the few searches that need the ground's own shape (the spatial index, the nearest bush
     and tree, the room bodies keep, the way off the water). The valley implements it
     (`src/sim/valley.ts`), and behaviour, motion, population, species, god mode and selection ask it for
     everything: they read no coordinate of their own. `src/sim/sphere.ts` is the planet's half to come:
     great-circle steps with the heading carried along, turns, slides, and the equiangular cube-sphere
     (cells within √2 of one another in area), all tested. **Done (2026-11-22).** What shows it:
     - **The same valley, to the bit.** Each operation is the valley's old arithmetic, kept operation for
       operation, and the creature, carcass and egg fields keep their order in a save. Three seeded
       valleys run 24 days give the same save hashes at every sixth day as before the port (12 of 12;
       `scripts/valley-fingerprint.ts`, the check for any change meant to change nothing). No cost: six
       days of a valley in 6.41 s against 6.40.
     - **Held there.** `tests/sim/surface-seam.test.ts` scans the simulation for a place's coordinates, a
       heading's angle, a direct question to the terrain, the valley's own shape or an angle worked out by
       hand: 200 such lines before the port, none after. 1041 tests pass.
     - **In the game.** The valley runs in its worker on the branch at 16×, with no page errors.
  3. [x] **A sphere that spins**, with water and the line of day, and today's creatures living on it: the
     grid, movement, the spatial hash in 3D, the fields, terrain from noise alone. **Done (2026-11-22).**
     What shows it:
     - **The planet as a surface.** `src/sim/planetSurface.ts` implements the port the valley does, and
       `createPlanet(spec)` makes a world on it; nothing else in the simulation changed. Places lie on the
       sphere of its sea, and bodies move along great circles with their headings carried along
       (`sphere.ts`). The spatial index is a 3D hash of 16 bu cells (its searches match a search of every
       body, a test). The fields lie on the equiangular cube-sphere, 83,544 cells of about the valley's
       4 bu at 300 bu. The nearest bush comes from grids of the plants, and the room bodies keep is
       measured in each body's own tangent plane.
     - **Ground from noise alone.** `src/sim/planetGround.ts` lays warped continents of fractal noise
       under the valley's own hills, scaled to the relief and cut at the sea to the share of land. Heights
       are sampled a tile at a time, as bodies first reach them. The biomes are the valley's, from height
       and damp, and past 64° of latitude the poles are ice, where nothing grows. Its trees (up to 3,000) are the ones the
       fliers roost in.
     - **The line of day.** The sun goes round once a day and night is local: a place is dark once the
       sun is 3.4° below its horizon, so half the world is dark at any hour (a test). The homeland's noon
       falls at the valley's. In the lab, dusk shows the terminator with a red rim, and at night the birds
       are in the trees.
     - **A homeland.** The founders start in a cap of land with the valley's area for every 165 the world
       may hold (the cap nearest three-quarters land, with water in reach), and spread from it. At cap 165
       the median animal is 68 bu from its middle on day 1 and 111 on day 8, the farthest 400 bu off; at
       cap 600 the farthest is 542 bu off (half the way round a 300 bu planet is 942).
     - **It lives.** Headless (`scripts/planet-report.ts`; seed 7, 300 bu, 30 bu of relief, 60% land),
       cap 165 holds 98–128 alive in 9–10 kinds over 8 days (deaths: 34 killed, 28 starved, 131 of old
       age), and cap 600 climbs to 323–394 by day 2 and holds there. The same seed makes the same planet,
       step for step (a test).
     - **In the lab.** It is a real world now, stepped on the page, with the cast spawned as a game spawns
       it. Bodies are whole within 80 bu (at most 90) and markers beyond. Bushes and their fruit, carcasses
       and eggs are drawn where the simulation has them, with a clock, a census, and stop / 1× / 4× / 16×.
       At 1×, following an animal on the ground: 60 fps on the RTX 5070 Ti with 36–40 bodies whole, and
       37–46 on the Radeon 610M (56–61 in orbit). At 16× the page also steps the world: 24–61 fps on the
       RTX and 21–48 on the Radeon, falling as up to 90 bodies fill in. The valley's worker takes the
       stepping off the page when the planet comes into the game.
     - **What it costs.** A planet day at cap 165 takes 2.1–3.6 s headless; a valley day takes about 1.1.
       In a profile, about a quarter is the sphere's vector arithmetic (normalizing, arcs, headings, cube
       faces). Another 11% is the heights (filling tiles as bodies first reach them, then the lookups), and
       8% is regrowing 33 times the valley's field cells. Fewer short-lived vectors and regrowth by region
       are for step 6's budgets.
     - **The valley untouched.** Its 12 save hashes are the same as before the port. The seam guard counts
       the planet's surface as a surface, and 1050 tests pass.
  4. [x] **Procedural terrain and water**: plates, stream-power erosion, Priority-Flood lakes and rivers,
     and water bodies a swimmer can or cannot reach. **Done (2026-11-22).** What shows it:
     - **Baked once, in passes** (`src/sim/planetBake.ts`, 1.2 s at 300 bu), on a grid of about 2.5 bu
       cells (`src/sim/cubeGrid.ts`: 212,064 cells at 300 bu, each with its neighbours found across the
       seams by the shared edge and checked both ways). The plates are grown by a random flood and each
       turns about a pole of its own: ranges rise where they collide, island arcs out at sea, rifts where
       they part. The sea is let in to the share of land asked for (60.1% for 60%), and a rough rain falls
       by latitude, less of it inland. The rivers carve the land to the balance of uplift against
       incision: stream power in Braun & Willett's implicit form, run to its steady state (Cordonnier et
       al.). The flow is routed over hollows by Priority-Flood and jittered Rho8-style, so rivers don't run
       down the grid's lines, and hillslopes are eased by creep. Then the valley's hills, and hollows big
       and deep enough fill as lakes; the rest are filled away. Streams begin where the gathered rain
       passes 900 bu², too shallow for a fish, and are rivers deep enough to swim past 3,200. Each sea and
       lake is a body, joined to the next water by the river it drains by when a fish can swim it.
       Checksummed (`c253a8b5` for seed 7 at 300 bu): 49 lakes, 13 of them so joined.
     - **A water level of its own.** The surface has a new `level(p)`: the valley's lake and river at its
       one level, a planet's lakes at their brims and its rivers falling to the sea. The simulation asks it
       wherever it asked the one level: who may stand where, breath ashore, wading, the way back to the
       water, the filter feeders' search, an egg laid in water. The seam guard now forbids the one level
       outside the surfaces, and the valley's 12 save hashes are the same.
     - **Tested** (`tests/sim/planetBake.test.ts`, `cubeGrid.test.ts`). Every drop of rain drains to a lake
       or the sea. Lakes lie level at their brims, walled by ground no lower. Rivers gather downstream and
       fall toward the sea. A fish can stand in every river marked swimmable and in none of the streams,
       and a lake no fish can leave is its own reach. A hundred planets, at every continents and rugged
       setting, have no NaN, their land within 3 points of what was asked, all draining, and every biome
       the valley has on each. 1062 tests pass.
     - **Continents and ruggedness**, the step's two sliders in the lab (`?continents=&rugged=`, and
       `?at=lon,lat` to open over a place). Past half the surface, land joins up into one by itself. So at
       60% land, continents up to 0.5 makes one great land with inland seas (its biggest piece is all of
       it); above that the sea gets in along the seams between continental plates. At 1, six planets in
       six are in parts, the biggest holding 68% of the land. At 40% land it gives 11 lands, the biggest
       holding 30%.
     - **Seen.** `scripts/planet-map.ts` draws a baked planet headless: shaded relief, shelf and deeps,
       lakes, rivers, and the plates if asked. In the lab, the ground is coloured by its depth under the
       water and its height above it, so there are beaches at every waterline. Lakes and rivers are a
       second skin at their own levels, held under the ground wherever it is dry, so shores fall where the
       two cross. Swimmers, carcasses and the camera sit on the water where they are. Shots: the globe,
       a region of lakes joined by rivers, a snowy range, the ground by a lake at dusk, an archipelago.
     - **Cost to draw.** 60 fps on the RTX 5070 Ti at 1× from orbit, over a region and at the ground. On
       the Radeon 610M: 60 from orbit and over the lakes, and 60 at the ground near the homeland. Following
       an animal there drops it to 16–22 fps, but it is the followed felid's fur: 46–60 without it. That is
       the valley's own cost for a furred animal selected close up, and it belongs to step 6's budgets.
     - **Life.** Headless (`scripts/planet-report.ts`, seed 7, 300 bu): cap 165 holds 115–152 alive in 8–10
       kinds over 8 days (on step 3's ground, 98–128), the farthest 195–406 bu out. Cap 600 holds 403–512
       from day 3 (step 3: 323–394), the farthest 524 bu out. A day costs 2.4–4.1 s at cap 165 and 8–11.5 s
       at cap 600.
     - **Still rough.** The rain is a first guess by latitude: winds and rain shadows are step 5's. Lakes
       come mostly from the hills' hollows and a few rifts, with no glacial lakes and few high ones; the
       big rivers all run low, as big rivers do. The simulation's rock is by height only, the scene's by
       slope too (step 5's one palette).
  5. [x] **Climate by latitude and rain shadows.** Biomes by temperature and rainfall, each with its own
     plants and food: the food from a productivity curve anchored to the valley's own numbers. **Done
     (2026-11-22).** What shows it:
     - **A climate, worked out twice in the bake** (`src/sim/planetClimate.ts`): on the first ground, for
       the rain the rivers carve with, and on the carved ground, for what grows. Each cell's yearly warmth
       goes by latitude (26° at the equator, −20 at the poles, at sea level), and the highest ground is some
       21° colder than the shore. The winds blow in three bands a hemisphere (trades, westerlies, polar
       easterlies), turned by noise; "east" is the one place the planet's axis shows. Rain is carried on
       them over the ground's large shape, on a grid a quarter as fine. The air takes up water over warm sea
       and drops a little everywhere by its belt, much more where it climbs or cools. Storms bring the
       sea's water ashore from every side as well, less of it inland.
     - **What came of it** (seed 7, 300 bu, on land, 5th to 95th percentile): warmth −10° to 24°, rain 116
       to 1,903 mm (median 502). The equator is wettest, the warm dry belts and the poles driest. Tested:
       colder toward the poles and up the mountains, and a range's lee at least 15% drier than its windward
       side. The first rain was too dry inland (median 25 mm): air climbing every ridge between two
       valleys wrung itself out, and one mean wind brought sea air to the windward coasts only. The air now
       rides the ranges alone and storms come from every side. A single upwind neighbour also cut seams
       where the bands meet and the wind drops, so the air now drifts every way in a calm.
     - **Biomes** (`planetGround.ts`'s `biomeOn`): a Whittaker diagram, by warmth (ice below −10°, tundra
       below −1, boreal forest below 5, the tropics above 18) and by rain (desert, grassland, forest), with
       the ground's own cases on top: sand on every shore (tundra on a cold one), rock on the cold heights
       and the cliffs, marsh on wet flats. Seven new kinds of ground (marsh, desert, savanna, jungle, taiga,
       tundra, ice) join the valley's six. Seed 7's land is savanna 16%, desert 15%, wood 13%, meadow 13%,
       tundra 9%, jungle 9%, rock 7%, taiga 7%, ice 5%, sand 4%, marsh 1%.
     - **Food from productivity** (Lieth's Miami model, through a `food` the world's ground may give; the
       valley's own table is untouched). At the valley's own climate (12°, 800 mm) a meadow grows exactly
       its 0.6 of grass, a wood its 0.32, sand its 0.05, the shallows their 1.25 of algae and a deep lake its
       0.8. A desert grows about a fifth, a rainforest's floor about twice, the tundra a third. The open sea
       beyond the shelf is barren, so deep water parts coastal fish.
     - **Plants by ground.** Trees are thick in the woods and jungles, conifers fill the taiga, a few stand
       on the meadows, savanna and marshes, hardly any on the tundra, and none on sand, desert or ice. Fruit
       bushes grow in the woods and jungles, a quarter of the throws on meadows, fewer in the taiga, the
       marshes and the savanna; the valley's throws are the same as ever.
     - **One palette** (`src/sim/palette.ts`): the scene's ground and the camouflage the hunters see
       through read the same colours, and the planet's ice is snow, so a polar coat can whiten.
     - **The homeland** is chosen now for ground as rich in grass (0.48 on its land) and as warm (12°) as
       the valley's, as well as three parts land: on four seeds, savanna, wood, meadow and jungle at
       15–21°, with land grass 0.31–0.49.
     - **Temperature and wetness**, the step's two sliders in the lab: an ice world 12° colder (seed 7:
       tundra 29%, ice 18% of the land), a hothouse with no ice caps, and deserts or forests spreading with
       the rain (tests). `scripts/planet-map.ts` draws the biomes, or `--field rain|warmth`.
     - **Life** (headless, seed 7, 300 bu, 8 days): cap 165 holds 128–153 alive in 9–10 kinds, and cap 600
       holds 365–418 from day 3. The report now counts by ground (alive, born there, died there): shallows
       43/66/69, wood 40/96/40, jungle 36/116/75, meadow 13/28/17, savanna 12/20/16, the rest a few each.
       Sand saw 1 birth to 11 deaths, the shore's strip: a balance to watch over longer runs.
     - **Cost.** The bake takes 1.8–1.9 s at 300 bu with its climate. On the RTX 5070 Ti, 60 fps at the
       ground. On the Radeon 610M, 50–59 at the ground, 57–60 in orbit, and 50 over a region of dense
       woods. The valley's 12 save hashes are the same, and 1068 tests pass.
     - **Still to come.** The seasons are still the valley's, all at once over the whole planet (step 6),
       so body size can't yet answer to the cold by latitude; marsh is rare.
  6. [x] **Weather fronts and seasons by hemisphere**, the air and clouds, culling and detail levels, more
     creatures and founders that spread from a homeland, and the budgets on both GPUs. **Done
     (2026-11-22).** What shows it:
     - **Seasons by hemisphere** (`src/sim/planetSeasons.ts`): the year turns half a year apart north and
       south. A place swings by the planet's tilt and its latitude: none at the equator, the valley's own
       year at 45° on an Earth's tilt, harsher toward the poles, none at all on a planet with no tilt (the
       lab's new slider). The grass and fruit follow the valley's year as far as a place swings, and stop
       where the ground freezes hard. The cold and the heat come from the place's warmth now (its year's
       mean, swung by its season), so a tundra's winter is harder than the valley's and the tropics have
       none; snow lies where it is cold now.
     - **Weather fronts**: soft rounds of cloud 28–68 bu across, born on the wet belts, carried along their
       band by its wind (east in the westerlies, west in the trades) and dying away over two to five days.
       Each is a hash of the seed, the front and its life, so no state needs saving. Where one passes it
       rains as much as the place's climate is wet, or snows where it is cold.
     - **Through the port.** A planet's surface offers its seasons and weather per field cell
       (`seasonsNow`), worked out every 6 sim-seconds. The grass's growth, each bush's fruit, the cold's
       cost to the warm-blooded, the cold-blooded's chill and the snow camouflage is judged against read
       it where it exists. The valley offers none and keeps its one season and sky; its 12 save hashes are
       the same as before.
     - **Tested** (`tests/sim/planetSeasons.test.ts`): the north's summer is the south's winter; there are
       no seasons at the equator or untilted; at 45° on an Earth's tilt the year is exactly the valley's;
       fronts drift east in the westerlies and west in the trades and leave an overcast sky where strong; a
       world's grass grows with its own hemisphere's season, and it snows only where the warmth is below
       freezing.
     - **The sky.** In the lab the ground follows each hemisphere's season (snow lying where it is cold
       now, winter's dull browning over the year's biomes), and a cloud shell above the highest ground is
       drawn from the simulation's own fronts, so the overcast seen from orbit is the rain on the ground.
       `?jump=` moves the clock to a season without living it.
     - **Detail levels and culling** (`src/lab/planet/GroundChunks.tsx`): the ground is 384 chunks, 8 a
       face's edge, each at 32, 16 or 8 cells a side by its distance (the finest within 170 bu), skirted at
       its edges against cracks, and not drawn past the horizon. It draws 51–55 thousand cells in every
       view (254 chunks from orbit, 79 at the ground) where the one mesh drew 393 thousand.
     - **More creatures.** The lab offers a cap of 1,200, twice the valley's largest. Headless, the homeland
       carries about 740 by day 3 (its food, before they spread), at 18–25 s a day: the page can carry it
       at 1×, and 16× is for the simulation worker when the planet comes into the game (step 7).
     - **Life through a year** (cap 165, 12 days, seasons and fronts): 121–150 alive in 8–10 kinds, no
       collapse in either hemisphere's winter. The seasons first cost a day 4.5–5.2 s; working each
       hemisphere's season once and refreshing every 6 s brought it to 3.1–3.5 (step 5's: 2.6–3.3).
     - **Budgets.** On the RTX 5070 Ti: 60 fps at the ground and over a region with the cap-1,200 planet
       at its 740 or so, against the research's budget of 330 at 60, and 60 following an animal. On the
       Radeon 610M: 59–60 at the ground (50–59 before the chunks), 60 in orbit, and 47 over a region, where
       the cloud shell fills the screen. Following the felid at the ground it drops to 16–18: its fur, the
       cost step 4 found. The broadleaves of the temperate lands turn gold as their hemisphere cools and
       stand bare through its winter.
     - **Not yet.** Plants have no impostors; since Phase 7's G7 the far ones are drawn in a coarser shape
       and those round the curve not at all. (Rain and snow near the camera, and the air's scattering, came
       with G7.)
  7. [x] **Regional immigration, sea level as a lever**, saves, and **a planet designer for every game**: its
     planet types as presets (earthlike, archipelago, one great continent, desert world, ice world,
     hothouse, highlands), each a set of sliders that can be moved on from: size, land, relief,
     continents (a few large ↔ many islands), ruggedness, temperature (the ice caps and the snow line),
     wetness (desert ↔ forest), tilt (seasons none ↔ harsh), the shallow seas (how much shelf the fish
     get), and the seed, re-rolled. Each slider comes into the lab with the step that makes it real: size,
     land and relief now; continents and ruggedness with the terrain (4); temperature and wetness with the
     climate (5); tilt with the seasons (6). A game saves its settings and seed, and makes the same planet
     from them every time. **Done (2026-11-22).** What shows it:
     - **A planet for every game.** The new-game panel offers a valley or a planet. A planet starts as one of
       seven types (`src/sim/planetDesign.ts`) and moves on from it by nine sliders: size (200–450 bu), land,
       continents, relief, ruggedness, temperature, wetness, seasons, and the shallow seas. The shallow seas
       are new: a shelf 4–44 bu wide, 14 at the default, which leaves every planet made so far as it was,
       checksum for checksum. Beside the sliders, a map of the planet they make is baked in a worker
       (`src/world/planet/bakeWorker.ts`) as each slider is let go, with its land and grounds in numbers; the
       game started on it takes that worker's ground, so the page never bakes. Each type checked on seed 7:
       the archipelago is 35% land in islands on wide shallows; one great continent is one land round an
       inland sea; the desert world is 35% desert and 23% savanna; the ice world is 30% tundra and 15% ice;
       the hothouse is 45% jungle with no ice; the highlands stand 40 bu high with 97 lakes.
     - **In the game.** The World screen draws a planet with the lab's scene, now the game's
       (`src/world/planet/`: the ground in chunks, sea, lakes and rivers, clouds, air, trees, bushes, the
       cast and the globe camera). The valley's HUD sits over it: census, cards, journal, following, the
       documentary, the seasons north and south, the weather where the creature looked at is, and releases
       and god mode's carry placed by a click on the globe. It is stepped in the valley's worker at 1×–48×,
       and fast-forward runs it in its own: a day took 54 animals to 131.
     - **Frame rates.** Measured with about 376 animals (cap 600, three days fast-forwarded):
       | View | RTX 5070 Ti | Radeon 610M |
       |---|---|---|
       | Orbit | 60 fps | 58 fps |
       | Over a region | 60 fps | 48 fps |
       | Ground, 75 bodies whole, skins built | 58 fps | 44 fps |
       | Following a bird | 54 fps | 57 fps |
       In the first seconds at the ground, while the skins build, it drops to 16 (RTX) and 13 (Radeon), as
       the valley does.
     - **Saves.** A planet's world is saved as version 2: a valley's version 1 with the planet beside it (its
       spec, the bake's version and its checksum), made again from them on loading (`persist.ts`). A planet
       made again by another version of the bake, or by another browser's rounding, loads all the same, and
       the journal says so once. Autosave, Continue, named saves and files all carry planets; opening a
       world file switches the screen to a valley or a planet as the file is. A planet saved and loaded
       carries on bit-for-bit. The page's mirror of the worker's planet saves byte for byte as the one
       stepped. A valley's saves are as they were: 12 of 12 hashes.
     - **Regional immigration.** On a planet each species notes where it lives each dawn (the member nearest
       the middle of them all). A founding stock lost from the world wanders back in 20–60 bu from there,
       not at the homeland's rim, which would erase every split distance had made. A valley's immigrants
       come in from its edge as before.
     - **The sea, a lever** (on a planet only). The sea can be set lower or higher: −1 … 1 in halves, up to a
       tenth of the relief each way (3 bu at 30). It moves a thirtieth of the relief a day, and an ice age
       holds water and lowers it by half that. The ground follows it in quarter-bu steps:
       - the water's surface, so who may stand where and who may swim;
       - what grows, and the grass and algae each field cell may hold;
       - the bushes it drowns, which bear no fruit, and the trees, which no flier roosts in.
       The shelves are shallow. On an earthlike planet a fall of 1.5 bu lays most of them bare (19% more
       land) and closes straits into land bridges; a rise of 3 bu drowns a fifth of the land (6 bu would
       drown nearly half, so the lever stops at a tenth). In the scene the sea, every shore, the camera's
       clearance, and drowned trees and bushes follow it. It is saved with the world, and a world loaded
       mid-fall carries on bit-for-bit.
     - **Planet scenarios**, offered only for a planet:
       - "Across the water": on an archipelago, six walkers of the starting lines must live on an island
         none of the founders stood on, within forty years, over the shallows or by a sea lowered into land
         bridges.
       - "Life on the ice": six land animals of the starting lines must live where the year's mean is
         below −6°, within forty years.
       `landsOf` numbers a planet's lands at its own sea level.
     - **Tested.** 1094 tests pass (166 files), among them planet saves, a planet game saved to a slot and
       loaded, regional immigration, the sea lever, the planet scenarios and the lands. The lab has the new
       shallow-seas slider. The build holds no lab code, and the bake worker is a chunk of its own.
     - **Not yet.** The bake is not cached beside the save: a planet is made again on each load, 1.2–1.5 s
       in a worker. Plant impostors are still to come (rain and snow near the camera, and the air's
       scattering, came with Phase 7's G7). The branch is merged into main (2026-11-22).

  The flat valley stays as a mode, so its saves still play.

- [x] **Long passes of time, a moonlit night, panels that move.** Wanted after playing the planet. **Done
  (2026-11-22).**
  - **Pass time** takes the place of the day, season and year buttons. It runs any span from a day to a
    century (in days, seasons or years) at full speed in the fast-forward worker.
    - While it runs, a strip under the bar shows how far it has come and how long it has left, at the pace
      it has gone. It can be stopped where it has got to.
    - The frozen world can be looked round meanwhile; releases, the levers and god mode wait, as the run's
      result would undo them.
    - The estimate before starting comes from the last pass's pace, or else from the world's own recent
      steps, leaving out the first few hundred (a world just loaded runs slow).
    - Measured: a year of the starting valley in about 15 s. A planet at cap 600 starts at about two
      minutes a year and slows as it fills.
    - A pass's result now comes back whole: its levers, its scenario's verdict, a forced sky and a planet's
      sea. Before, a goal won during a fast-forward was forgotten, and a planet's sea jumped back to where it
      had been; a test holds it now.
  - **The night side** of a planet is moonlit: a dim blue light from the far side of the sky, a cool fill
    and a deep blue haze in the air, so the ground, the trees and the living show by night without its
    looking like day.
  - **The panels:** `H` (or the bar's ▢) hides every panel and the bar, leaving the world and a small button
    to bring them back. The census, the creature's panel, the species card and the tree of life can each be
    dragged by their head (a double click puts one back) and folded to it (▾). Each stays where it was put,
    in this browser. The Controls screen lists it all, and the planet's camera.

- [x] **Smaller things the valley wants.**
  - **No bead chains on the way in.** Bodies wear the capsule skin for several seconds while their smooth
    skins build. A coarse smooth skin should come first ("More headroom" plans the skin worker).
  - **A camera that goes where you point.** Zoom toward the pointer, a key that frames the whole valley,
    and saved views.
  - **A photo mode.** Hide the bar and panels, frame a shot, save a still.
  **Done (2026-11-20).** A body with no skin yet asks for the coarse one as well, built first: a crowded
  valley's bodies left their capsules in 6.2 s after the scene appeared, against 10.9 s (an ordinary one's
  in under a second). The wheel zooms toward the pointer; `F` flies out to frame the valley; `Shift+1…4`
  saves a view and `1…4` flies back to it. `P` is a photo mode (everything but the picture hidden; `S` or
  its button saves a PNG).

- [ ] **Selection's side effects, tuned.** The selection round of 2026-11-20 (camouflage, display, the
  cold by size, food limits for grazers and swimmers) cost the small kinds and coherence a little: over ten
  fifty-year valleys, rodents reach generation 20 in 6 (8 before it), birds in 8 (10), and one valley's
  median coherence fell to 0.54 as its 13 kinds diverged (every other stayed at 0.64 or more). Two wrong
  turns are already undone: a food gate on hunters (no hunter past its fourth generation) and loosened
  quotas (the valley sat at its hard cap, where no minority kind can breed). To try: a grazer's food reckoned
  by the needs of the mouths around it (a mouse eats less than a deer), shelter for small bodies in a hard
  winter (a burrow, a huddle), and display weighed against a body's coherence.
  **Test:** "Species that can last" and "Bodies that hold together" pass again with selection on.

#### Creature looks (on hold while the simulation is worked on)

- [ ] **What the fourteenth look left.** A tail's or tentacle's spline hand-over (the chain blend stands
  proud of the collar); the other reptiles' seams on the drawn skin; a tortoise's parrot beak; a mouse's
  neckless wedge head; a weasel's slit eyes; a slug's sole; a songbird's pear shape from the front.

- [ ] **What the thirteenth look left.** A songbird's pear shape from the front (a dark breast band over a
  pale belly); a crocodile's teeth still unseen at studio scale.

- [ ] **What the twelfth look left.** The crystal's smooth glass head on its cut stone; a slug's sole;
  the dragon's pale underwing web; a bear's paw still a step below its wrist.

- [ ] **What the eleventh look left.** The crab's balloon claws; the arthro-alien's string of beads; a
  cut stone still papery; plush heads (a cat's box of a head, sock muzzles); the bare-shank seams on
  birds' legs; goggle eyes; painted mouths.

- [ ] **What the tenth look left.** The frog's balloon head with its clamshell seam and wedge-cut
  eyelids; the ostrich's scaly plumage; the serpent's blunt tail with an upturned nub; the starfish's
  sausage arms; the songbird's finger crest and slab wings; a cut stone's creases still step where two
  faces meet at a shallow angle (the mesh is finer than the faces, so the choice of plane flickers).

- [ ] **What the ninth look left.** Ears that are spikes edge-on (the far ear's angle); the weasel end
  on (its shoulder joints stand out past its flanks); the frog a bun resting on its chin (forelegs
  under its middle).

- [ ] **What the sixth look left.** The crab's walking legs still arch high like a spider's; the bear's
  muzzle a hippo's (a tube ending in a bulb, a small nose on it); the ape's coat reads as bare rubber;
  round slipper feet on bears and apes.

- [ ] **Hops that land in more than one basin.** A flipped cat, songbird or hawk lands as an urchin
  nearly every time (the coarse measure puts every radial sprawl nearest it). Spread them over the
  radial plans (octopus, sea star, horror) by what the child kept: its eyes, its limbs' length.

- [ ] **Richer world.** Burrows and nests, a second lake.
- [ ] **What the fifth look left.** A weasel end on is a ball behind a small head (its shoulder joints
  set the width); a dog's and a bear's muzzle is a tube ending in a bulb (the dog's test holds its
  girth to the nose on purpose: it needs a better shape, not a re-taper).
- [ ] **More headroom.** Skin builds off the main thread (a worker for the marching tetrahedra); the
  flowers as cells like the grass; level-of-detail crowns for far trees.

---

**North star:** in ten clicks you can visibly steer a blob toward a shark — and share the
result as a short string that regrows it exactly on someone else's machine.


## Phase 7 — A game that keeps you (Part 4)

Taken stock 2026-11-28, against the games nearest it. Spore sells its creatures by their animation and
personality, though its evolution is not real. *Species: Artificial Life, Real Evolution* has real selection
and emergent bodies, and is called dry and hard to read. Equilinox keeps a player breeding with tasks and a
currency. The Bibites, Thrive and Niche evolve behaviour, or make evolution a game with stakes. Cambrian's
selection is real, its bodies are grown, and it has a hand-breeder and a world. Its risk is Species' risk:
deep, but hard to read and without a pull onward. In order:

- [x] **G1 — Progression: discoveries, unlocks, challenges (2026-11-28).** The pull onward.
  - **The codex of discoveries** (`sim/discoveries.ts`): fourteen firsts, each judged at dawn by a pure
    function of the world that takes nothing from its random stream, made once a game and kept in it
    (`w.found`: saved, carried by the worker's frames and by a pass of time). Ten generations and a hundred;
    a line that began on the ground glides, or flies; a line from the water comes ashore, or one from the
    land goes back; grazers turned hunters; a new body plan; a giant; a radiation of five species from one
    stock; a line a century old; and on a planet, life on the ice, life in the desert, and walkers settling
    a land none of the first animals stood on. A capability counts against the founder its line began from,
    so a released bird is no discovery, and only once it is a kind's: at least four of a species' members
    and half of them (one mutant ungulate "flew" on a valley's sixth day). A predator of predators was
    dropped: the starting cat kills the starting dog within days. The discovery is told by a banner over
    the view, a line in the journal and the chronicle of a pass; the camera cut waits for G2's moments.
  - **What they unlock** (`ui/profile.ts`): insight, a discovery's full worth the first time it enters
    the codex and half after, doubled in a scenario or a challenge, nothing under god mode; counted once
    by the world's seed, the discovery and the moment, so a valley replayed bit for bit earns nothing again.
    It buys kinds of animal (to start from, cast and steer the breeder toward: the starter valley's ten are
    free, the other 23 cost 1–3), planets (Earthlike free, the rest 2–3), the planet sliders' far ends (3),
    and scenarios (the first free, the rest 2–3). Parts and coverings stay open: mutation reaches any part,
    so a lock on them would not hold. A sandbox toggle opens everything.
  - **Challenge seeds** (`ui/challenge.ts`): one a week from the ISO week of the date, a scenario on a
    seed (a planet's on its preset), the same for everyone. A decided challenge gives a result code (week,
    scenario, won or lost, the day, discoveries, a check) to copy; the codex keeps each week's best and
    compares a pasted code with it.
  - **Kept across games:** the profile lives in localStorage beside the settings (a few kilobytes, read
    synchronously by the menus), apart from any save, and is saved to and opened from a file of its own in
    the codex.
  **Test:** each discovery has a test of its own (`tests/sim/discoveries.test.ts`, 16), and one fires
  once per game and survives a save, a frame and a pass; the profile, unlocks, counting and the weekly
  challenge (`tests/ui/profile.test.ts`, 11): a fresh profile opens exactly the ten starting kinds, the
  Earthlike planet and the first scenario. A control run with discoveries stubbed out matched the real
  run over 96 days on three seeds, journal and record aside: discoveries change no creature. Seen in the
  browser: two years passed gave "Ten generations" (+1 insight) in a banner and the chronicle; the ursid
  bought with it; the locked kinds and scenarios greyed with their price in the new-game panel; this week's
  challenge started from the codex on its planet, its result code shown when decided and compared.
- [x] **G2 — Evolution made visible as it happens (2026-11-28).** What the panels say, the world shows.
  - **Moments** (`sim/moments.ts`, `world/Moments.tsx`): a split, a new name, a discovery or the end of a
    line. They are read off the world's own record (its species and its discoveries) between a mark and now,
    not off the journal, which keeps only its last 160 lines and loses a century's early splits. The World
    screen marks the world four times a second and queues each moment as it comes (at most four; a
    discovery is never dropped). Each slows time to 1× for its seven and a half seconds and turns the camera
    to one of its species (the documentary holds its cut meanwhile). It shows a card with the ancestor's
    body turning into the descendant's: the line's film, each frame dissolving into the next. A dissolve,
    not a mesh morph: two bodies of a line can differ in their parts and their count, and the film's frames
    are what it kept. A discovery's moment carries its insight, and takes the place of G1's banner.
    - **"The end of a line"** is a species that died out with no descendant alive, and that arose here.
      A founding stock that dies out in an open world wanders back in (`immigrate`): one seeded run told of
      the same rodents' end five times before that rule.
    - **A switch in the settings** (Game → Moments) turns them off.
  - **On a planet** (`sim/ranges.ts`, `world/planet/Ranges.tsx`, `rangeMap.ts`): ◍ ranges draws each
    species' range in its census colour.
    - **How it is drawn:** a shell just over the clouds is coloured by longitude and latitude, the
      surface's new `mapAt`, so it lies over land and sea alike. It fades as the camera comes down.
    - **One species alone:** its card's "its range" shows only it, the camera rising to orbit over it.
    - **The record:** each planet species keeps its spread (`Species.spread`: its map cells twice a year,
      at most 40 samples, thinned as it fills). It is saved, and sent from the worker only when it grows.
    - **The replay:** "▶ the last century" plays every species' spread, and "▶ its spread" one species',
      in twelve seconds, a year clock beside it. A valley keeps no spread: its saves and its fingerprint
      are unchanged.
  - **After pass time:** the chronicle ends on "What happened", up to eight of the pass's moments replayed
    two and a half seconds each: every discovery, the rest spread evenly, the last kept. A row of dots
    shows them again.
  **Test:** moments (`tests/sim/moments.test.ts`, 11):
  - each kind through the real speciation pass, and no moment for a bred line or a stock that wanders back;
  - an 18-day seeded run with births mutated four times as often, marked four times a day: one moment for
    every speciation and discovery it made, each once, the same as reading the whole run at its end;
  - a chronicle over a century of splits and new names holds every one in order, and replays eight ending
    on the last.

  Ranges (`tests/sim/ranges.test.ts`, 9):
  - a range map matches the members' places on a planet and a valley;
  - its picture is coloured only within a cell of them;
  - a spread is taken, thinned, saved, and sent to the page only when changed, the page's copy saving
    byte for byte as the worker's.

  The valley fingerprint is unchanged on all 12 hashes. Seen in the browser:
  - a forced tenth generation slowed 48× to 1×, followed a rodent, showed the card with its insight, and
    gave the speed back;
  - ten years passed in a small valley gave 22 moments, the chronicle replaying 8 with their bodies;
  - on a planet, the ranges drawn every species at once and one alone, and the century's and one
    species' spread replayed.
- [x] **G3 — Creatures that feel alive (2026-11-28).** Purposeful motion only: idle sway read as wobble and
  was taken out (M25, 2026-07-18), and stays out.
  - **Feet that plant** (`viewer/plant.ts`): run after the gait, for each body drawn whole near the camera.
    - **Pinned where it lands:** each foot is held where it came down, on the ground there, until the gait
      lifts it.
    - **Column legs** (a mammal's, a bird's) bend by an exact two-bone solve at the hip and the knee. The
      ankle keeps the foot's angle, and the hip rolls to keep the foot under a rocking body.
    - **Arched legs** (an arthropod's, a lizard's) turn at the hip and bend in their own upright plane. A
      turn alone could only carry the foot round a circle, and it slid.
    - **The body comes down:** a straight leg cannot reach a foot planted ahead of its hip, so the body is
      lowered as a walking animal's is at each end of its stride, by at most 12% of its leg. A foot still
      out of reach lifts.
    - **At a run** a foot is down for a shorter share of its cycle (half at cruising speed, a third at half
      as fast again). It lands only where its leg can reach, and lifts clear over the longer swing.
    - **Slopes:** in the air the foot eases from where it lifted to where the gait carries it, raised or
      lowered with the ground under it.
    - **On a planet** the ground is out along the planet's up.
  - **A gait by build** (`rig.ts` `Gait`), read off the legs:
    - **trot:** long column legs; a rotary gallop at a run.
    - **bound:** four short ones (a rodent's, a weasel's, an otter's); at a run the forelegs strike
      together and the hind pair half a cycle on, the back flexing more.
    - **stride:** two long legs.
    - **waddle:** two short legs set wide (a hawk's afoot), or a shelled sprawler's; shorter steps, the
      body rocking over each foot.
    - **scuttle:** six legs and more; quick short steps, higher lift, and a wave down a long body's pairs.
    - **sprawl:** a lizard's.
  - **Voices** (`world/voice.ts`): a Kelly-Lochbaum vocal tract, written here, no library.
    - **The tube:** glottal pulses through a tube of sections. Its length comes from the body's size, so its
      first resonance runs from about 1.8 kHz (a bird) to about 300 Hz (a bear). A beak adds a narrow tube
      past the mouth, a trunk a long one, and mandibles click.
    - **The calls:** each of the five (alarm, hunt, court, hurt, young) is syllables of pitch and vowel. A
      kind's calls are rendered once, in three takes, and kept (audio.ts).
    - **Two fixes:**
      - The tract runs at twice the rate and is averaged down: a tube of whole-sample sections mirrors its
        response at half the rate, and a bear's growl came out the brightest call of all.
      - Its breath is filtered twice to its throat's size.
  - **Faces** (`viewer/expression.ts`), in the parts the face has:
    - **in flight:** eyes wide, the lids drawn past their rest; ears laid flat back and out; the mouth open.
    - **stalking:** the stare and a shut mouth; in the chase, ears forward and the jaws agape.
    - **just bitten:** a wince for 0.7 s.
    - **courting:** ears up.
    - **calling:** the jaw opens on the call.
    - The ears turn about their base (an `EarContext` beside the lids and the jaw).
  **Test:** feet (`tests/viewer/plant.test.ts`, 10):
  - every legged body plan walks on the level with its feet down for over 80% of their stance, sliding
    under 3% of its speed and standing within 4% of a leg of the ground;
  - the same at a walk, a trot and a run (down over 60% of the stance at a run), and under 6% through a
    turn;
  - on a slope of 1 in 5 the feet stand on the hill, within 5% of a leg, at under half the gait-alone
    error;
  - no frame's foot move is more than 1.7× the gait's own;
  - each gait by its body.

  Voices (`tests/world/voice.test.ts`, 5): every body plan's five calls are heard and finite. The bear's
  calls centre at 270–740 Hz and the bird's at 5–10 kHz. The same seed renders the same call, in under
  40 ms.

  Faces (`tests/viewer/expression.test.ts`, 6).

  Frame times:
  - **Planting's cost:** 0.24 ms a frame for 40 bodies (headless). It updates the bones alone: at first it
    updated each body's whole tree, with the features on its bones, and a crowded valley lost 7 fps.
  - **Seen in headless Chrome,** planting off (dev `?plant=0`) against on:

    | GPU | A valley, following a canid | 330 animals |
    |---|---|---|
    | RTX 5070 Ti | 58 / 59 fps | 42–43 / 43–44 fps |
    | Radeon 610M | 28 / 27 fps | 22 / 22 fps |

  Seen in the browser: feet planted and bodies lowered live with no broken bone, every kind of the valley
  calling through the new tract, and a fleeing canid with its ears laid back and out.
- [x] **G4 — Behaviour that evolves (2026-11-29).** A temperament beside the body (`Genome.temper`,
  `sim/temper.ts`): six tendencies, each −1 … 1. At 0 each is the behaviour the body alone gave before them,
  so a genome without one (every genome written before) behaves exactly as it did.
  - **Boldness** is a prey animal's vigilance, and a trade:
    - **What wariness buys:** a wary body runs from a hunter that is hunting at up to 2.5× the distance. It
      watches for one half again as far as it looks for anything else, and sleeps lighter. A stalker it runs
      from while still beyond its dash gives the stalk up.
    - **What wariness costs:** it eats 5% slower, its head up between mouthfuls, and runs from more hunters
      that were never after it.
    - **A bold body** lets a stalker inside the dash before it runs.
    - **In a hunter,** boldness takes on prey up to 1.3× as heavy and as well armed.
  - **Herding** moves its diet's herding by ±0.4: the herd's pull, and whether an alarm runs through it.
  - **Hours** move its waking day up to a third of a day earlier or later, over its eyes' day or night.
  - **Roaming** takes its strolls up to 1.7× as far, and its search for a mate or a scent 1.3×.
  - **Care:** a caring line has fewer young (its litter ×1.5^−care). They are born up to a quarter of the
    way grown and kept close; a hunter rates a young one beside a caring parent as a worse target.
  - **Scavenging against hunting** moves a meat-eater's choice between a carcass (or a clutch) and live prey.
  - **Inherited:** a young one's temperament is its parents' mean, strayed by a normal 0.07 a tendency
    (drawn from hashes of the birth, not the world's random stream). A stock's members (a release's kin,
    immigrants) stray 0.1 from their genome. The breeder keeps a creature's temperament.
  - **The first measure failed.** With wariness only seeing further, the eaten were barely bolder than the
    living (by 0.01–0.09), and stocks held at their species' share drifted bolder under hunters as often as
    not. A rodent a cat has chosen is caught at any head start short of the cat's dash, and the fast eaters
    breed into the gaps the hunters open. The blown stalk and the cheaper watch made wariness pay.
  - **Shown:**
    - The creature panel names its plainest tendencies ("wary, ranges far"; "even" when none is marked).
    - The species card's **Its temperament** draws each tendency as its members' mean and spread, with a tick
      where it stood when its trends began. It says when the species is awake and how it has moved
      ("Since its trends began it is warier and keeps closer together.").
    - The trends keep the members' mean temperament four times a day.
  **Test:** `tests/sim/temper.test.ts`, 13:
  - a temperament travels in a creature string, clamped, and one written without it comes back without it;
    it never changes a body;
  - a young one's is its parents' mean with the spread asked for, and every birth in a running valley gives
    one;
  - each tendency at work (a wary body runs where a bold one feeds on; a scavenger takes the carcass and a
    hunter the prey; a late riser is up in the evening and asleep after dawn; a caring line's young are fewer
    and born further along);
  - a temperament of all zeros runs a valley exactly as none does;
  - **selected:** a stock of rodents half wary and half bold, not breeding, among two cats and two dogs for
    a day and a half, on eight seeds. In every valley where the hunters killed, fewer of the wary half were
    taken; the survivors' mean boldness fell from 0 below −0.1; unhunted, none were lost;
  - saves carry every temperament and its trends;
  - an old save loads with every creature at 0, and its young take temperaments from there.

  The valley fingerprint with births giving no temperaments (`--temper off`) matches the one taken before
  them on all 12 hashes. Over the years (`scripts/temper-report.ts`, three seeds, six years, each valley
  beside itself without its cats and dogs), the land grazers' and small omnivores' lines:

  | Year | 1 | 2 | 3 | 4 | 5 | 6 |
  |---|---|---|---|---|---|---|
  | Boldness, hunted (mean of three) | +0.00 | −0.04 | −0.06 | −0.06 | −0.10 | −0.16 |
  | Boldness, unhunted | +0.02 | +0.00 | +0.02 | +0.01 | −0.02 | −0.03 |

  The hunted lines grew warier on every seed, to −0.10, −0.09 and −0.30 by the sixth year. Without hunters
  the same lines ended at −0.12, +0.04 and −0.01: drift, which is large in a species of a few dozen (a line's
  other tendencies wander ±0.3 in six years).
  A valley's step costs the same within noise (0.356 against 0.359 ms, four runs each); the fingerprint was
  rebaselined for G4. Seen in the browser, four years passed in a valley:
  - the canids' card drew all six tendencies, its members moved off their founding ticks toward waking early
    and ranging far, and it said so;
  - a grazer's card drew five (no scavenging);
  - the creature panel named one canid "ranges far" and a founder "even".
- [x] **G5 — The first ten minutes (2026-11-30).** A guided first game: breed three generations, release the
  result, watch it meet a hunter, pass a year, read the chronicle. Skippable, and never shown again once done.
  - **Offered on New game** to a player who has not had it, switched on. The guided game is played in the
    starter valley, from the breeder; its world options are folded away. Turned off, the guide counts as
    turned down. Settings → Game can offer it again.
  - **The card** (`ui/GuideCard.tsx`) sits over whichever screen is up and outlines what it points at: the
    litter, the World tab, + release, ⏩ pass time, the chronicle. Each control it can point at carries a
    `data-guide` naming its spot. Most steps move on by themselves as the player does what they ask (the
    steps are pure functions in `ui/guide.ts`). Six steps:
    1. **Breed** three generations.
    2. **Let it go:** open the World and release the line. The valley holds the bred creature back on its
       first visit, so the release is the player's to make.
    3. **Watch:** time at 16×, the camera on one of the line, until a hunter goes after it, or until the line
       goes hunting if it hunts. Then 1×, the camera on the hunt, to its end: caught, or got away. A hunter
       that lets its prey be within 5 s was never on the hunt, and the looking goes on. After three days with
       no hunter, the card offers to go on without one.
    4. **Pass a year.**
    5. **Read the chronicle:** the card says what became of the player's line in the year.
    6. **The end:** what the game is, and the codex.
  - **Kept:**
    - The profile's `guide` ('fresh' or 'done') is kept across games.
    - The run in progress is kept beside the session, so a reload picks it up. It belongs to its game, by the
      world's seed.
    - Leaving the guide, from any step, is finishing it.
  - **Who counts as returning:** a profile kept from before the guide, or a browser that holds a game but no
    profile (a profile is kept only once something is earned, bought or set).
  **Test:** `tests/ui/guide.test.ts`, 11:
  - who is offered it: a new player is; a returning one never is, nor one who finished or left it;
  - the steps in order, each moved on by what it asks, several at once where done at once;
  - the bred creature held back only in its own game, and only until released;
  - a kept run read back;
  - the line found by what it is, not by which object;
  - a hunt the line is in, followed, retargeted, caught or let be;
  - the hunter step as the card runs it, on twelve starter valleys:
    - rodents, grazers and birds all met a hunter within its patience, most within a day;
    - of random creatures, two of three did; the third, a big omnivore, was let be for eleven days, which is
      what the patience is for;
    - every hunt was watched to its end within a minute.

  Seen in the browser with a fresh profile, on the Radeon 610M:
  - New game offered the guide, switched on.
  - **A random swimmer:**
    - the valley opened without it;
    - released, it was hunting a fish within 5 s at 16×, and its fish got away;
    - the year passed in 13 s, and the chronicle said the line had died out;
    - the whole guide took 2.5 minutes, clicking as soon as each card was read.
  - **A rodent, on a second run:**
    - reloaded at its second generation, Continue picked the guide up where it was;
    - placed where clicked, the placing ended with the release;
    - a hunter found the line and it got away;
    - the year took 20 s, and the card counted five of the line left.
  - Once done, New game no longer offers it. A browser holding a game but no profile is not offered it either.
  - Left at its first card, it was gone for good. Turned off on New game, it counted as turned down.
  - No console errors.
- [x] **G6 — Speed (2026-11-30).**
  - [x] **Fur in one pass (2026-11-28).** Fur was twelve shells: the body drawn twelve times over, each
    pixel of each working out the coat and the light wherever a strand was cut. It is now one layer at the
    pile's top, each of its pixels marching down the same twelve heights along its line of sight to the
    first strand it meets (`creatureMaterial.ts` FUR_PILE, the shells' lean kept), then working the coat and
    the light out once. A sightline that grazes the coat is let down only part of the way, so the outline
    stays fuzz. Measured on the Radeon 610M at 1.75× density:
    - **A furred cat filling the screen:** the frame went from 5.6–5.8 ms to about 0.5, the same as no fur.
    - **Following a felid at the ground on a planet:** 8 fps rose to 18–19.
    - **Draw calls** for a furred body went from 136 to 60.
  - [x] **A fast mode for long passes (2026-11-30):** a century on a planet takes hours at full fidelity. Offer a
    coarser step for passes of many years, labelled as less exact, and say beforehand what it trades.
    - **Where the time goes:** a crowded planet (room for 1,200, about 900 alive) took 30–40 s a day, so a
      century took about 12 hours, at eight times the valley's cost per animal step. Keeping bodies apart and
      moving them were most of it; thinking, on its own timer, was a seventh.
    - **The fast step** (`sim/fastForward.ts` FAST_STEP) is four times the world's own.
      - **Rates by the world's clock:** everything the world does is reckoned per second of its time, so it
        eats, tires, ages, breeds and grows at the same rates. The sea lever was the one thing moved by the
        fixed step, and now moves by the step it is given.
      - **Smoothing compounds:** a body's speed eases as four of the world's own steps would ease it, not four
        times as far at once (motion.ts `eased`).
      - **Close quarters stay fine:** the animals in them, a hunt's two and anything fleeing, are still stepped
        at the world's own step (world.ts CLOSE). Stepped coarsely, a hungry cat among rodents made its first
        kill a third later by the median of thirty valleys (21.2 s against 16.1); stepped finely, 16.6 s.
      - At the world's own step all three are exactly what they were: the valley fingerprint is unchanged on
        all 12 hashes.
      - At eight times the step, hunting fell apart (40% fewer kills), so the fast step stays at four.
    - **What it trades,** measured with `scripts/fast-report.ts` against the same worlds at full detail:

      | | alive | born | killed | starved | old age | deepest line |
      |---|---|---|---|---|---|---|
      | Valley, five years, four seeds | +3% | −1% | −7% | −26% | +6% | −10% |
      | Earthlike planet (room for 600), two years, four seeds | +8% | +2% | −5% | −26% | +7% | −7% |

      Kills swing widely from run to run on a planet: one seed killed 78 a year at full detail and 24 to 176 in
      fast runs, which is why it took four seeds to see the trend.
    - **Speed:** 2.5× quicker on a valley headless, 2.2–2.9× in the browser's worker (a valley year in 9.6 s
      against 21–28 s), and 2.5–3× on the crowded planet.
    - **The pass card:**
      - For a year or more it offers **detail: full · fast**.
      - Choosing fast says in amber, before the pass, what it trades.
      - The estimate gives both times, each mode keeping its own measured pace.
      - The pill reads "Passing 10 years, fast…", and the chronicle "· passed fast".
    **Test:** `tests/sim/fastStep.test.ts`, 5:
    - a fast pass covers the span in a quarter of the steps, comes out the same each time, and is not the full
      pass;
    - a sleeping body ages, burns and rests the same per second at either step;
    - the cats kill at both steps, the fast median within a third of the full;
    - a planet's sea moves as far a second at either step;
    - three valleys' two days come out within −20%/+25% alive, born and dead.

    Seen in the browser:
    - the detail row appears only for a year or more;
    - the trade text, both estimates, the pill and the chronicle's mark all show;
    - no new console errors (the WebGL program warnings are there on a fresh load without any pass).
  - [x] **Fewer stalls on arrival (2026-11-30):** shaders and skins built before they are needed (the first seconds at
    the ground stall to 13–16 fps).
    - **What stalled:** measured coming down from orbit to the ground on an Earthlike planet (headless Chrome
      on each GPU, every frame timed, the main thread profiled). It was not the shaders: those were already
      built off the page's thread and never waited for. Every body that came near was let in the frame it
      did, and built in its first render. Of the 1.35 s that filled the worst frames, 650 ms was its wings
      laid to its flank point by point through the body's field, 250 ms skins, and 130 ms rigs and skin
      weights.
    - **Bodies made ready first** (`world/admit.ts`, `skinQueue.ts`):
      - A body coming near stays a marker until it is ready: its rig's template made, its wings built, a skin
        to wear.
      - The build queue makes it ready meanwhile, nearest first, within its frame budget (10 ms while bodies
        wait, 6 otherwise), and lets in at most three a frame.
      - The valley's opening bodies still come in at once, behind its loading screen.
      - On a planet, a flight down starts making ready the bodies about where it will land.
    - **Wings:**
      - Wings are shared by every body of a phenotype and kept 20 s, like skins.
      - Laying a wing to its flank pauses every 48 vertices (`conformSteps`), so the queue builds one over
        several frames. Built in slices, it is the very wing built at once.
      - The slope is now taken one-sided, four looks at the field a pass rather than seven.
    - **Ground chunks** are made against a 6 ms budget rather than three a frame: three of the finest were
      150 ms on the laptop.
    - **Found on the way:** the page's copy of a planet worked every place's seasons out again for every
      frame from the worker, because it was given a fresh copy of the levers' events each time and the
      seasons' cache compared them by identity. It now compares them by content, which comes to the same
      thing in the worker. That was a 12–35 ms hitch several times a second, in orbit too.
    - **Measured,** each arrival before and after on the same planet:

      | GPU | | worst frame | frames over 100 ms | mean fps | worst second | bodies in |
      |---|---|---|---|---|---|---|
      | RTX 5070 Ti | before | 965 ms | 8 | 51 | 3 fps | at once, after the stall |
      | | after | 57–65 ms | 0 | 59 | 53 fps | within 2 s |
      | Radeon 610M | before | 630–837 ms | 28–30 | 25–28 | 4–6 fps | at once, after the stall |
      | | after | 106–118 ms | 2–3 | 33–34 | 28 fps | 9 of 10 within 4 s, the last by 8 |

      The Radeon's remaining long frames are the browser waiting on the chip as the ground view brings in
      more trees and ground: 631 ms of one stretch was native, with no script under it. Once in four climbs
      back to orbit, frames of up to 994 ms came and were not seen again.
    **Test:** `tests/world/arrival.test.ts`, 5:
    - a body is ready once its template, wings and skin are made, a step at a time, nearest first;
    - a wing laid in slices is the very wing laid at once;
    - a wingless body is ready without wings;
    - who is let in: those drawn whole stay, the selected at once, the ready three a call, the rest queued;
    - a planet's seasons are worked out again for a change in the levers, not for a copy of them.

    The skin queue's own tests hold its budget. The valley fingerprint is unchanged, and the valley still
    runs at 60 fps following a canid on the RTX.
- [x] **G7 — Presentation (2026-12-03).** Rain and snow near the camera; a real atmosphere on a planet (see
  the tools below); music and ambience that follow the biome and the season; one look across the menus and
  panels.
  - [x] **Rain and snow on a planet (2026-12-02).** The valley had them; a planet's ground view had none,
    whatever its fronts were doing.
    - **The weather shown is the simulation's own:** the cloud, the rain and whether it falls as snow over
      the place the camera looks at (`precip.ts skyAt`, read off the planet's seasons), eased as the
      valley's is. The clock bar's word for the weather is for that place while the camera is down in it,
      so it names what is on screen.
    - **The drops fall toward the planet's centre.** They live in a box that travels with the camera
      (Weather.tsx, one draw for the rain and one for the snow, nothing drawn in fair weather). Its frame is
      carried round the planet with the camera (`precip.ts carryRound`): east is the last east laid flat on
      the new ground, so the box never spins, and a drop stays where it was in the world as the camera
      passes. The valley's frame is the world's own, and its rain is drawn as it was.
    - **Only near the ground.** A camera under 40 bu over the ground is in all of the weather, one over
      110 bu in none (`nearGround`): from a region's height or from orbit the weather is the clouds below.
    - **Under the cloud** the sun and the moon are dimmed and the cloud lights the ground from every side;
      the air's blue goes to a flat grey, and the far ground is lost in a shower's murk.
    - **Heard:** the rain's hiss and patter play on a planet now. Its birds, crickets and wind follow the
      place looked at: its own night (crickets no longer sing by day on the far side of the world) and its
      own cold (`airAt`). High over the planet there is a thin wind and no birdsong. Cold past a hard frost
      (an ice age's winter) no longer plays a bird's song at a negative volume, which sounded.
    - **Snowflakes** against the lens were blurs up to 250 px across; none is drawn over 26 px, and the
      nearest thin away (the valley's too).
    **Test:** `tests/world/precip.test.ts`, 11:
    - the valley's frame stands as the world does; a drop moves only by whole boxes, stays in the box,
      falls straight down and comes in again at the top;
    - round a planet a drop falls toward the centre wherever the camera is; it stays where it was in the
      world as the camera goes over the ground; the box has not spun after once round the planet; the frame
      holds over a pole and through a jump across the planet;
    - a camera is in all of the weather near the ground and in none from high in the air;
    - the weather at a place is the simulation's own, and a planet has rain, snow and fair skies in a year;
    - the valley's night and cold are one over all of it (the cold never past a hard frost); a planet's are
      those of the place looked at.

    Seen on the RTX 5070 Ti in headless Chrome: rain and a grey sky over a place the simulation has in a
    downpour, snow over one below freezing, none drawn from the region view, and the valley's rain as before.
  - [x] **Music, and ambience by biome (2026-12-02).** The beds followed the night, the cold and the rain,
    the same over a jungle as over ice, and there was no music.
    - **The sound is the place looked at.** What grows there is read through the surface, at the place
      and on two rings round it (10 and 26 bu out), and weighed into shares (`soundscape.ts groundRound`).
      A valley and a planet are heard by one code, and a shore 26 bu off is still heard. A meadow in fair
      weather is the measure: its wind, birds and crickets are the levels the sound had before.
    - **Each ground has its own.** Woods and jungle are birds (a jungle's pitched lower) and leaves in the
      wind. Ice, tundra, desert and rock are a harder, higher wind and little else. Marsh and jungle sing
      with crickets and frogs by night. The day insects drone in a summer's heat, and all year where there
      is no year. All of it falls quiet in the cold, and all but the frogs in a downpour.
    - **Water** is heard where land meets it: surf on a sea's shore that comes and goes with the waves, a
      swell out on the deep, the valley's lake lapping, a stream's steady run.
    - **A planet's night, cold and season are the place's own from any height** (from over 75 bu up they
      were the world's clock), and its southern half is half a year on. From high in the air the wind is
      thin, and the air's own whatever lies below.
    - **Music:** a few notes now and then, made a phrase at a time (`score.ts`). Each kind of country has
      a scale, a pace and a density of its own, in a key the world's seed gives. There are nine: grass,
      woods, jungle, marsh, dry ground, the cold, the heights, the sea, and orbit. Night lowers it a
      fourth, thins it and slows it; spring adds a note and leans the phrases upward, autumn downward;
      winter, cold and rain thin it. A phrase is a walk by step on the scale, from the world's seed and
      the phrase's number. It is kept sparse and uneasy: no pulse, no note within two seconds of the
      last, six notes at most, no major key, and some phrases left a semitone off their scale.
    - **Played on Web Audio alone** (`music.ts`): a blown voice whose two tones drift apart, a struck one
      with a glass's partials, a drone, and a hall made from decaying noise. No library was added.
    - **Settings:** Sound has a Music volume (0% is off), kept with the rest.
    **Test:** `tests/world/soundscape.test.ts`, 15, and `tests/world/score.test.ts`, 17:
    - the ground is read through the surface's `biome` and `around` alone, into shares of 1; a valley has
      its lake, meadows, woods and heights, a planet every ground; it is read again only as the place moves;
    - the valley's air is one over all of it; a planet's is the place's own (night where its sun is down,
      the south half a year on, no year at the equator);
    - a meadow in fair weather sounds as it did; woods and jungle have the birds and the leaves; ice,
      tundra, desert and rock the wind; jungle and marsh the insects and frogs by night; water where land
      meets it; quiet in a downpour and in the cold; none of the ground's life from high in the air; no
      level ever negative, over 4,000 random places;
    - every ground has a realm, and space has orbit's; a world's key comes from its seed; no scale is a
      major one; night, the seasons, cold and rain each move the mood as described above;
    - a phrase is the same for the same seed and number; its notes are on its scale, between C3 and C7,
      as many as the mood allows; never two within two seconds, no two gaps alike, under fifteen notes a
      minute; it moves by step, leans up in spring and down in autumn, and ends off its scale or lies
      over a drone as often as its mood says.

    Checked in headless Chrome on the RTX 5070 Ti with the output muted (a test cannot listen):
    - **It runs:** the audio context runs on a valley and on a planet. The console's only lines are a
      missing favicon and a WebGL warning the dev build already gave.
    - **It follows the place.** In the valley: water by the lake, 2.8 times the shore's birds in a wood, 1.5
      times its wind on the heights. On an earthlike planet: a jungle has 0.8 bird calls a second by day,
      and 2.2 cricket and 0.4 frog calls by night; the ice has three times a meadow's wind and nothing
      else; a coast has the surf; the region view has none of the ground's life but its own realm's
      music; orbit has orbit's.
    - **Levels:** by the lake at night the ambience measures −44.5 dBFS (RMS). A phrase rendered alone
      measures −43 to −45, its peaks under 0.04 of full scale, so the music sits level with the ambience.
      Eighteen phrases started together peak at 0.13: nothing clips.
    - **Pitch:** a note written as F5 (698 Hz) sounds at 696 Hz, the blown voice's own few cents flat.

    These are measurements. How it sounds has not yet been judged by ear.
  - [x] **A real atmosphere on a planet (2026-12-02).** The sky was a shell coloured by a few blends, and
    nothing under it was seen through any air.
    - **The air is a gas and a haze** (`scattering.ts`), each thinning with height and gone at the air's top.
      The gas scatters blue most, in Earth's own ratio. The haze is grey and throws its light forward, so the
      sky glows round the sun. A wet or warm planet is hazier (up to twice), a cold, dry one clearer.
    - **It is thinner than Earth's:** a blue optical depth of 0.055 straight up, a fifth of Earth's. Near the
      ground about a sixth of the blue is lost over 40 bu and a quarter over 80. The creatures stay clear, and
      the far ground goes blue.
    - **The sky** is one shell drawn from inside, summed along each pixel's ray: deep blue overhead, paler
      toward the horizon, a glow round the sun, and the sun's and the moon's discs. The stars show through as
      much as the air lets them, so none by day.
    - **Everything under the air wears it.** The ground, the waters, the clouds, the plants and the creatures
      take the same sums at each vertex (`airShader.ts`). The far ground fades into the sky at its horizon,
      and from space the globe wears a thin blue veil, thickest at its edge.
    - **Sunsets redden.** On a planet this small a low sun's light crosses too little air to colour, so the
      sunlight's own way is counted four times over (`SUN_PATH`). The eye's way is counted as it is, so the
      haze near the ground stays faint. The sun's light on the ground is the air's own, warm at the day's edge.
    - **Night** is lit a little by the moon, opposite the sun: a deep blue sky over a dark ground.
    - **The sea mirrors the sky,** more of it the more glancing the look, so far water pales toward the
      horizon; the lakes too. The sea now writes its depth: the sky's far side lay nearer than the far sea's
      floor, and laid the air over that sea a second time.
    - **Under cloud** the air's light goes a flat grey. The fog that stood in for the air is now only a
      shower's murk.
    - **Plants are drawn only where they can be seen.** Every tree and bush on the globe went to the
      graphics card each frame, 7.2 million vertices, most of them round the curve. A few times a second,
      and at once when the camera has moved 3 bu, the plants the curve doesn't hide are picked
      (`plantsSeen.ts`): those within 100 bu whole, those past it in a coarser shape. From orbit 1.4 million
      vertices go now. The air's shader makes the exact cut at the horizon each frame.
    - **At Low** (weather at ½ or under) each ray is summed at half its points.
    - **Off a planet nothing changes:** the valley and the breeder draw as they did.
    **Test:** `tests/world/scattering.test.ts`, 13; `tests/world/plantsSeen.test.ts`, 6; one more in
    `tests/ui/settings.test.ts`:
    - the air is whole at the sea, thins with height and is gone at its top; straight up it is as deep as
      designed; a wet or warm planet is hazier, within bounds, and its gas the same;
    - the depth to the top is deeper along the ground than straight up, and blocked below the horizon; the
      table holds every height and way;
    - the noon sun mostly gets through, bluish white; it reddens as it sets; none reaches the night side;
    - the air between a place and itself is nothing; the far ground loses a sixth of its blue at 40 bu and a
      quarter at 80, its red least, and gains a bluish light; the sky overhead is blue and brightest round
      the sun; from orbit the air is a thin veil, and at night dark;
    - the pick keeps near plants and far ones in view, leaves out those round the curve, keeps those just
      past the horizon, honours its skip list and says when it changed; only the picked matrices and
      colours are sent, in order;
    - the air is summed finely above half weather.

    Checked in headless Chrome:
    - **Frame rates.** On the RTX 5070 Ti, 60 fps in every view. On the Radeon 610M, 60 fps from orbit,
      the region and the ground, at Low and at High. Before this change, with no air, the same views ran at
      34–58 at Low.
    - **Looks.** From orbit, a thin blue rim and seas that brighten toward the limb. On the ground, a sky
      darker overhead and the far sea pale toward its horizon. Toward a setting sun a golden glare, with a cool
      sky away from it. At night a deep blue sky, the moon rising opposite the sun.
    - **Off the planet:** the breeder, the valley and the planet lab draw as before, with no new console
      lines.

    These are stills and measurements; it has not yet been played with.
  - [x] **Every control tried once (2026-12-02).** Each button, slider and menu on every screen was pressed
    in headless Chrome, to find any that did nothing or said the wrong thing, as "Evolve to walk" had.
    - **Directed evolution's Run** with every slider at zero bred thirty generations in which no young beat
      its parent, and added thirty identical copies of the creature to the lineage. Run now waits for a
      slider or a covering, and says so. A run adds only the generations that changed the creature, each at
      its own generation number, and the panel says how many of them did.
    - **The breeder's covering steer** was labelled "Skin", the name the skin-mode row beside it uses; it
      reads "Covering".
    - **The litter's thumbnails** were lit by two of the stage's four lights, so a pick looked darker in its
      slot than on the stage; they have the stage's own four.
    - **The share bar's "Loaded ✓"** was wiped in the same moment by the creature it loaded; it stays.
    - **The climate levers' tooltips** were the same for both steps each way ("a colder age" twice); each
      now says what its step does. On a planet the bar's menus and the release card called it "the valley"; they say "world".
    - **On a planet the clock** read "Spring In The North, Autumn In The South"; only its first word is
      capitalised now. The clock's grey over a bright sky is lighter, with a dark halo.
    - **The creature card's diet** read "herbivore (herbivore)": the bracket was the mouth's style, whose
      grazing kind is named "herbivore" in code. It reads "herbivore, grazing mouth".
    - **The Studio** said "1 mouths"; each part is counted in the singular or plural. Its pose picker was
      the browser's white box; it is dressed as the breeder's kind filter.
    - **The page had no icon,** a missing file on every load; it has a trilobite, drawn inline.
    - **Lint ran clean but for seven hook warnings.** The two that flagged a missing dependency were checked:
      one was a callback made stable, the other is meant (a challenge's result code is fixed when its goal is
      decided). The five others re-read the world from its store on purpose, and are marked so.

    Everything else worked as its label says: the litter, a new creature, symmetry, skin and motion; Copy,
    Load (and a broken string refused with a reason), the `.glb` export (a 386 kB glTF), the lineage and the
    menagerie; the Studio's specimen, poses and bestiary; the World's bar, its cards, the tree of life,
    release, passing time, the climate and the world menus, and the game menu; a planet's ranges.

    **Test:** `tests/engine/pressures.test.ts` gains one (a pressure steers only when set, and with none a
    run keeps the parent throughout); `tests/ui/directed.test.ts`, 2 (with no aim the lineage is untouched;
    with one, only changes are added, each a step from its parent, at rising generations).

    **Still slow, not broken:** on a first visit, Chrome on Windows builds each covering's shader through
    Direct3D, one at a time, so the bestiary's thirty tiles fill over half a minute or more. Chrome keeps the
    built shaders, so later visits are quicker.
  - [x] **One look across the menus and panels (2026-12-03).** The main menu and Settings came first, in a look
    of blue glass lit from above, round glossy pills, gold for what is chosen or comes first, green to go, red
    to close, and gold titles with a dark rim. Every other screen still had the old flat grey, each in its own
    way.
    - **The type is the game's own:** Signika for titles and Asap for the rest, served with the page
      (`src/fonts.css`, from Fontsource, OFL).
    - **Controls are styled once, for the whole game** (`index.css`, "the controls"): buttons, text fields,
      drop-downs, sliders, checkboxes and keys. A screen only lays them out. A bare button in a bar or a card
      is a pill. A choice of a few (symmetry, skin, motion, speed) sits in a groove, its pick in gold. A round
      red button closes a card or goes back.
    - **The menu's other pages** (a new game with its cast and its planet designer, loading a game, the codex,
      the controls, goodbye) match it: save slots and the planet's map sit in wells, and the cast's buttons
      are small and round.
    - **The pause menu** is a glass card with the menu's title band and icons. Its pages close with the red
      button instead of "← Back".
    - **The breeder:** its controls in one glass panel under the gold title; the litter, the dials and the
      genome string in wells down a glass rail; Run in green. The menagerie's map is scaled into its well:
      its bottom row and "limbs →" were cut off before.
    - **The Studio:** a glass bar, the skin choice in a groove, and a blue grid on a blue stage.
    - **The World:** a glass bar of icons that keeps to one row at 1440 px (on a planet, below 1600 px, the
      title and the word for the sky give way); glass cards with heading bands; gold for discoveries, sky
      blue for new species, coral for lines lost. The followed creature's ring is gold. The clock's weather
      and time of day, and the climate's warmth, are drawn icons rather than emoji. The camera's hint wraps
      instead of running under the journal in a narrow window.
    - **The loading screen** stands where the menu's panel does, on the menu's deep water, so the title stays
      put from the page's first paint to the menu; "Go in now" is green. **A screen that fails** shows a
      glass card with its error in a well. **The guide's card** is glass rimmed in gold.
    - **Names:** "⏩ pass time" is "Pass time" beside an hourglass; the guide, the Controls page and the README
      call it that.
    - **Nothing blurs what is behind a panel.** The World's panels and the pause screen used
      `backdrop-filter`; none does now, and a test keeps it so. No new animation runs over a live canvas.
    - **The icons are drawn here** (`src/ui/menu/icons.tsx`): simple inline shapes, sized by the text.

    **Test:** `tests/ui/no-blur.test.ts`, 1: no style in the game blurs what is behind it. Nothing in the
    engine or the simulation changed, so the valley fingerprint cannot move.

    Checked in headless Chrome:
    - **Every screen,** at 1440 × 900 and in a 1000 × 700 window: the menu and each of its pages, the pause
      menu, the loading screen, the guide, a screen that failed to load, the breeder, the Studio, the valley
      with each of its cards and menus, and a planet.
    - **What the panels cost,** measured on one page with every panel shown, hidden (H), and shown again, once
      the scene had settled. On the RTX 5070 Ti a planet ran at 60, 60 and 60 fps. The valley, following a
      creature, ran at 11, 10.2 and 8.6: that machine was busy with another program on its graphics card, so
      the valley's numbers are low throughout, and hiding the panels did not raise them. The panels cost
      nothing measurable.

    These are stills and measurements; it has not yet been played with.
- [x] **G8 — Sharing (2026-12-04).** A world or a scenario as a link (the seed and the design), a postcard (a
  still and its species' card), and a short clip of a line changing (the canvas recorded by the browser
  itself, no library). All three are on one card in the World, opened by the round button at the end of the
  bar.
  - **A world as a link** (`ui/worldLink.ts`). A world is made from its game's set-up and nothing else, so
    the set-up written small is the world: `CAMW1:` and the set-up as base64url JSON, with short keys and
    its defaults left out. The starter valley of seed 1 is `CAMW1:eyJzIjoxfQ`.
    - **What it carries:** the seed; the wildlife, or a cast chosen by hand with its pasted founders; how
      many the world holds; the scenario; a planet's kind, or its nine sliders. Never the weekly challenge (a
      sent world is played as a game of one's own, not as that week's entry), and never the creature the
      player bred, which is theirs and not the world's.
    - **Reading one** checks every field as a save's are and holds its numbers to their ranges. A code that
      names a scenario, a kind of animal or a kind of planet this version does not have is refused with a
      reason, never opened as some other world: a link is a promise of the same world.
    - **Opening one:** the code rides in the address's fragment (`#w=`), which no server is sent. The page
      reads it before it first draws (`ui/invite.ts`), and the menu opens on New game set up as sent, under
      a band that says what was sent. Change anything below and the band says so, and offers to put it back;
      "No thanks" goes back to a world of one's own. The first creature stays the receiver's to choose. A
      sent world opens the scenario and the kind of planet it names whether or not they are unlocked, and
      playing it does not count as turning the guided first game down.
    - **Pasting one:** a row under the seed on New game takes a whole link, a bare code or a message with
      one in it, and copies a link to the world set up on that page.
    - **Where a link opens:** the game is hosted (below), and a link made there opens for anyone. A copy
      that runs on one computer makes links to itself, which open only on that computer: the card and the
      New game row say so there, and say what works anywhere: pasting the link into New game.
  - **A postcard** (`world/postcard.ts`): the view as it stands with a species' card laid over it, 1800 ×
    1200, saved as a PNG. The card is the species card's own words (`world/speciesWords.ts`, which the
    species card now reads too): its name and colour, how many live and were born, its founder beside what
    it is now, how its body has changed, and how it lives. A strip along the foot says the game, the world
    and the day.
    - **The picture shown is the one saved.** It is taken as the card opens; another species lays its card
      over the same view; Retake takes the view afresh. "follow one" puts the camera on one of the species,
      to frame it first.
    - **The still** is the scene drawn once more and read in the same call (`WorldScene withStill`): a canvas
      read later is blank in a production build. It is drawn without the ring under the selected creature.
    - **Its glass is solid,** as the game's is: nothing is blurred.
  - **A clip** (`world/clip.ts`, `world/recordClip.ts`): the line's bodies standing on a stage one after
    another, from the founder to now, each dissolving into the next while the stage turns a little one way
    and back. 1200 × 800, up to eight bodies, ten seconds for eight and four for a line that has not
    changed. A plate says the species, the day and the generation, with a mark for each body; the clip ends
    on how the body has changed (or, unchanged, how it lives), over the postcard's foot strip.
    - **True to size:** every body stands on one floor at its own size, under one camera set by the largest,
      so a line that grew is seen to grow (`viewer/turntable.ts`). A body under two fifths of the largest
      is drawn up to that, to be seen at all.
    - **Drawn on the portraits' stage.** The clip borrows the one offscreen stage the portraits are drawn on
      (`viewer/portrait.tsx withTurntable`), so no shader is built again; the portraits wait their turn
      meanwhile. A dissolve is two drawings added in their shares, light for light, so it neither dims nor
      shows the stage through the bodies.
    - **Recorded by the browser:** `canvas.captureStream()` and `MediaRecorder`, 30 frames a second, timed
      by the clock. An MP4 where the browser writes one, a WebM where it does not; a format that says it
      writes and hands back nothing is dropped and the next tried.
    - **The encoder is warmed first.** Chrome's takes a second or more to start: a clip recorded cold opened
      on a still and leapt ahead. So a blank canvas is recorded for a moment, over and over, until a trial
      comes back with a picture in it, while the bodies are got ready. The clip then starts a second or
      two after Record, whole from its first frame.
    - **It plays in its tile as it is recorded,** and stands there after, with Again and Save. If the game
      goes out of view part way (another tab, a minimised window) the page stops drawing, so the recording
      is dropped and the card says to record it again.
  - **Hosted** (`.github/workflows/pages.yml`): the game is served at
    <https://satchmakua.github.io/Cambrian/>, on GitHub Pages, so a link made there opens for anyone. Every
    push to `main` is built and published: the build in one job, the publishing in a second, which alone
    may write to the site.
    - **One build for any address.** The site sits under a path, so the build asks for its own files
      relative to the page (`base: './'` in `vite.config.ts`): its scripts and styles, its three workers,
      its fonts. The same folder runs at a site's root or under any path.

  **Test:**
  - `tests/ui/worldLink.test.ts`, 27: a code is short and carries the world alone; the valley a code opens
    holds the same life as the one it was made from; what is not a world, was cut short or names something
    this version lacks is refused in words a player can read; numbers out of range are brought inside it;
    three thousand mangled codes each give a world or a readable refusal; a code is found in a link, a
    fragment, a bare code or a message; which addresses only this computer can open; a world in words.
  - `tests/ui/invite.test.ts`, 10: a world taken in from a fragment, a bare code or a message; a link that
    will not read arrives with its reason; the same world opened twice arrives twice; put aside, its code is
    taken off the page's address.
  - `tests/world/postcard.test.ts`, 26: the part of a view that fills the card; words broken into lines
    that fit, an ellipsis on the last; a species' card in words (unchanged, changed, died out, became
    another); what is drawn where, and nothing wider than the card.
  - `tests/world/clip.test.ts`, 34: how long a clip runs; what it shows when (every body in order and
    never back, each standing a while, one eased dissolve between neighbours, the caption changing half
    way, the closing words only once the last body stands); MP4 before WebM; what a frame says and where;
    and a canvas recorded against a recorder that only keeps count (drawn by the clock and never past the
    end, the last frame left standing, nothing given where the recorder gives nothing, stopped once it is
    not wanted, ended a while past its time where the page stops drawing).
  - `tests/viewer/turntable.test.ts`, 9: where a line's bodies stand and where the camera does; the floor
    drawn where a camera set up the same way puts it.
  - `tests/viewer/portraitQueue.test.ts` gains 5: a job that has the queue to itself runs next, alone, and
    is never kept.
  - `tests/ui/any-address.test.ts`, 3: the build asks for its own files relative to the page; no source
    asks for a file at the root of the site; and the check would catch one that did.

  Nothing in the engine or the simulation changed but two helpers made public (`engine/share.ts`, the
  base64url pair), so the valley fingerprint cannot move.

  Checked in headless Chrome, on the RTX 5070 Ti:
  - **The dev page,** a valley of seed 1 on day 25: the card, a postcard of two species, and a clip of a
    line of eight bodies: an MP4 of 9.9 s and 4.2 MB whose frames, pulled back out of the saved file, open on
    the founder standing and run through to the last body and its closing words. A line of five bodies gave
    7.3 s. The recording dropped when the page was told it was hidden, and recorded whole when asked again.
  - **A production build,** served as files with no dev server: a link opened New game set up as sent; the
    game started as sent, and its card gave the same link back; the postcard had its picture; a line of one
    body recorded (3.9 s, 1.7 MB); after two years passed, a line of eight did (9.9 s, 4.2 MB).
  - **The build served from under `/Cambrian/`,** by a server that answers 404 for anything outside that
    path or not in the folder: the menu came up in its own faces; a planet's map was drawn in New game
    (the bake worker); a link opened New game as sent and the valley started; the card gave its link and
    copied it; the postcard had its picture; a line of one body recorded (3.9 s, 1.7 MB); a year passed in
    15 s (the fast-forward worker), and a line of four recorded (6.5 s, 1.4 MB). Nothing was asked for
    that was not there.
  - **The hosted game** at <https://satchmakua.github.io/Cambrian/>, the same way and with the same
    results: the card's link was the public address, and its note no longer said the link was this
    computer's alone; a line of one body recorded (3.9 s, 1.7 MB), a year passed in 12 s, and a line of six
    recorded (8.2 s, 2.1 MB). The first publication was up under a minute after the merge.
  - No console errors in any of it.

  **Not done:**
  - It has been driven by script and looked at as stills and saved files; it has not yet been played with by
    hand. Only Chrome was tried: Firefox and Safari take the same path, and what they write was not seen.

**Tools to borrow** (open, and checked 2026-11-28; confirm each licence again before shipping):
- **Voices:** a Pink Trombone port. The TypeScript one, `pink-trombone-mod`, is listed as MIT; another
  port is GPL-3.0, so pick the MIT one.
- **Small sound effects:** ZzFX, MIT and under a kilobyte, for one-shots such as clicks, chimes and the
  codex's fanfare.
- **Music:** Tone.js (MIT) was the candidate. The score is written on Web Audio directly (2026-12-02),
  so it was not needed.
- **Recordings:**
  - Kenney's audio packs are CC0: interface sounds, jingles.
  - Freesound, filtered to CC0, for ambience.
  - Sonniss' yearly GDC bundles are royalty-free with no attribution; their recent licences forbid training
    AI models on them.
- **Post-processing:** pmndrs `postprocessing` (Zlib) for bloom and anti-aliasing, as a graphics option.
- **Atmosphere:** takram's `three-atmosphere` (MIT, Bruneton's precomputed scattering) was the candidate.
  Its current releases need three r170, React 19 and R3F 9. The air is summed in its own small module
  instead (2026-12-02), so it was not needed.
