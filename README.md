[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/indraHA01/makefun-best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/indraHA01/makefun-best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Emberline: The Drowning Ford

A turn-based tactics game built for the [make.fun](https://make.fun/) "best turn-based tactics game" bounty. Four lantern-wardens cross three flooding fords against the ashen husks of drowned ferrymen — and the map itself is on a clock.

## The hook: the tide is a turn timer

Every ford ends by round 8, when the water takes everything. Round 2 floods the shallows and reeds; round 5 floods the causeway itself. Only high stone, plank bridges and lantern shrines stay dry. Standing in flooded tiles drags 3 HP a round, so the safe ground shrinks exactly as the fight peaks — positioning is a countdown, not a preference.

## Systems that combine

- **Lantern light** — each warden lights a diamond of radius 3. Shots into light get +15% to hit; husks standing in light are dazzled (−15%). Darkness is enemy country, and your formation carries the border with it.
- **Pushes are weapons** — Mara's Shove, Sella's Wave Push and Bram's Gate Slam throw husks 2 tiles. Into deep water: +6 and a soaking. Into burning oil: worse.
- **Wet conducts** — Ivo's Chain Spark arcs to neighbours, and farther and harder through wet tiles. Soak them with a wave first, then zap.
- **Oil burns** — lamp-oil slicks ignite from sparks, spread to adjacent slicks, and burn for two rounds.
- **Honest previews** — every attack shows exact hit %, damage, crit and kill check, with each modifier named (reeds cover, high stone, lantern light, blindness, Bram's guard). Misses log the reason. The preview and the resolution share one code path.
- **Flanking crits** — an ally on the far side of a target raises crit chance to 35%.
- **Four wardens, two abilities each** — spear-and-lantern Warden, coil Sparkwright, wave-calling Tidecaller, shield-wall Bulwark with overwatch. Four husk types answer them: clawing Husks, poison Brine Spitters, shoving Drowned Brutes, and Ford Wraiths that drift over deep water and drain life.
- **Terrain that changes the plan** — reeds (cover), high stone (+10% to hit), broken pillars (block sight), shrines (mend +3/round), bridges, shallows, deep water.

## Play

Open `game/index.html` in a desktop browser — no build step, no network, no libraries. Mouse: click a warden, blue tiles are moves, red tiles are range, click a husk to attack. Keyboard: Tab cycles wardens, 1/2/3 pick actions, arrows + Enter target, Space ends the turn, R restarts, M mutes. Procedural WebAudio sound, three fords with carry-over health and a campaign score.

## Structure

- `game/src/config.js` — classes, terrain, the three ford maps
- `game/src/state.js` — game state, tide, lantern light, seeded RNG
- `game/src/rules.js` — movement ranges, line of sight, damage previews, every action
- `game/src/ai.js` — husk planning: focus fire, light-shy, tide-aware
- `game/src/render.js` — board, silhouettes, overlays, command panel, turn order
- `game/src/input.js` / `audio.js` — mouse + keyboard, synthesized sound
- `game/src/shots.js` — the screenshot scenes (`?shot=cover|move|wave|finale`)
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`

MIT licensed. All names, art and maps are original.
