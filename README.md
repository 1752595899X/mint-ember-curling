# Mint & Ember Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/1752595899X/mint-ember-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/1752595899X/mint-ember-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete, original curling game that plays offline in a desktop browser
from its own static files — real four-player curling, not a sketch of it.
Eight stones a side per end, lead through skip, free guards protected for
five stones, no-tick on the centre line, and hammer tactics that make a
blank end a weapon. You skip Mint (Wren, Alba and Juno throw ahead of
you) against the Ember AI: draw to the button, hide behind guards, freeze
onto shot stone, peel, or throw take-out weight — then sweep it home.

Built for the make.fun bounty "Make the best curling game".

## Play

Serve the game folder and open it in a desktop browser:

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` through any static file server. No network request
is made; every script is a file under `game/`.

## Controls

- **Mouse** aims the delivery line. The dotted guide is a true physics
  simulation of the throw — curl, friction and first contact (yellow ✕) —
  ending in a ghost ring where the stone would rest.
- **Hold mouse or SPACE** to charge the weight, **release** to throw.
  The meter is zoned Guard / Draw / Take-out, with a soft tick at each
  zone boundary so weight can be timed by ear.
- **Q / E** (or click the HANDLE buttons) chooses which way it curls.
  The **mouse wheel** trims the line a hair at a time.
- **Hold S or SHIFT** while your stone slides to sweep: the stone runs
  farther and straighter, leaving a brush trail. Sweeping drains a
  stamina meter that refills while you rest, so *when* to brush is the call.
- **Touch** works too: drag to aim, hold to charge, tap the big SWEEP
  button to brush.
- **Arrow keys** nudge the aim, **M** mutes the synthesised sound.
- On the title screen pick the Ember skip's strength — **Club, Pro or
  Championship** (click, or keys 1/2/3) — and the match length:
  **Quick · 4 ends** or **Standard · 8 ends** (keys 4/5).

## Rules as implemented (World Curling)

- **Eight stones per team per end**, thrown in order: lead, second, third
  and skip, two stones each. The HUD names the thrower and role on every
  delivery; the skip's stones are the hammer stones.
- Top-down sheet with hack, hog line, house (12/8/4-foot rings and button)
  and back line. The **free guard zone** — hog line to tee line, house
  excluded — is shaded on the ice.
- Stones slide with ice friction and handle curl and collide as
  equal-mass granite (take-outs, raises, freezes and peels all work). A
  delivered stone that stops short of the hog line untouched, or slides
  past the back line, is removed.
- **Five-stone free-guard rule:** on deliveries 1–5 of an end, a delivered
  stone may not cause an opposition guard in the free guard zone to be
  removed from play, directly or through another stone. **No-tick:** a
  centre-line guard may not be moved off the centre line or out of the
  zone in the same window. Either foul removes the delivered stone and
  restores every displaced stone to its pre-throw position — and the aim
  guide, being a true simulation, warns you before you throw it.
- Only the team with the stone closest to the button scores, one point
  per stone in or touching the house (biters count) that is closer than
  the opponent's best. Counting stones pulse with a gold ring live, and
  a HUD pill always shows who is counting.
- **The hammer moves only when its holder scores.** A blank end and a
  steal both leave it in place — so taking a forced one hands the hammer
  over, and blanking on purpose to keep it is a real call. Every end
  card names what happened: blank, steal, forced one, deuce, big end.
- Tied after the scheduled ends? **Extra ends** until someone scores,
  hammer following the normal rule. The scoreboard grows a column.

## The Ember skip

The AI reads the house each turn, drafts candidate draws, guards, freezes,
take-outs, raises and peels, then simulates every candidate on a cloned
sheet with the real physics *and the real guard rules* — it never plans a
free-guard or no-tick foul. It plays the tactics, not just the stones:
early centre or corner guards while the zone protects them, two-or-blank
with the hammer (it will peel and blank rather than accept a forced one),
damage capped at one without it, and a steal taken when offered.
Difficulty sets how many candidates it weighs and how human-sized its
execution error is, so ends reward a plan rather than a single hero shot.

## Sound

All audio is synthesised with WebAudio — granite clacks, sliding rumble,
brush strokes, weight-zone ticks, a button ding, crowd swells and end
chimes. No audio files, nothing borrowed. Collisions throw coloured ice
spray and a shockwave ring, sliding stones leave a team-coloured trail,
the camera pushes gently toward the house as a stone arrives, and a
scored end rains confetti over the scorecard.

## Layout

- `game/index.html` — the page; loads `game/src/main.js`.
- `game/src/config.js` — rink geometry, teams, tuning.
- `game/src/physics.js` — friction, curl, collisions, scoring.
- `game/src/ai.js` — the Ember skip's shot selection.
- `game/src/render.js` — sheet, stones, sweepers, HUD, title and end cards.
- `game/src/sound.js` — synthesised WebAudio.
- `game/src/main.js` — game flow, input, simulation loop, screenshot scenes.
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with `vendor/makefun-game.ts`.
- `screenshots/` — real renders of the game (cover first).

## Dossier

`main.ts` (Node 22, standard library only) writes `/output/dossier.json`
using `buildDossier` from `vendor/makefun-game.ts`, copied unchanged from
the make.fun kit. Locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT. See `LICENSE`. `vendor/makefun-game.ts` is make.fun's library, copied
unchanged from the competition kit as the rules require.
