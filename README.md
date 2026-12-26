# 🏮 LANTERN VALLEY — the valley that forgets its roads

A 3D open-world lantern-courier game built for the make.fun
**best-open-world-game** bounty ($175):
https://make.fun/competitions/best-open-world-game-20261224-0000

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/lalangweb3/lantern-valley-entry/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/lalangweb3/lantern-valley-entry/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

You are the lantern courier. The valley forgets its roads every night —
only lit towers remember them. **Light all 5 landmark towers before the
Festival of Night 3.**

## The world (400×400 m, 1 unit = 1 m)
- 🌃 A night-market village with stalls, houses and lantern strings
- 🏮 5 landmark towers: Market, Bamboo Bridge, Waterfall, Hill Temple, Boat Dock
- 🌉 A bamboo bridge, a waterfall, a hill temple with a bell, a boat dock
- 🌊 A winding river you can sail — rain speeds the current
- 🌲 Forest, fireflies, day/night cycle, weather
- 🌾 Rice terraces, a shrine gate, bamboo groves and meadow flowers in the east
- ✨ 12 lost lanterns hidden around the valley (+2 coins each)

## The loop (systems that feed each other)
Contracts → oil & cloth → light towers → roads remembered → new routes →
harder contracts → weaver's upgrade (brighter lantern, faster feet).
12 contracts with on-time streak bonuses (late = half pay), 6 NPCs from
4 factions with daily schedules and evolving dialogue, a live map with
route line, market trading (price rises with festival demand, rain
discount), rain bonus pay (+50%), a strengthening river current,
sprint stamina, an objective light-beacon, autosave + Continue.

## Controls
- **WASD / joystick** walk · **Shift** run · **E** talk / deliver / light / board boat
- **Drag** to orbit camera · **P** photo mode · EN/ID language toggle
- Touch: virtual joystick + USE button

## Run it
Static site, no build step, works offline (Three.js vendored):
`python3 -m http.server` then open `index.html`.
Autotest: `?autotest=1` (25 checks) · Screenshot poses: `?shot=gameplay|market|boat|tower|side|top|mobile|east` · `&debug=1` shows fps/tris/calls

## Tech
Three.js (vendored, MIT), procedural WebAudio on 4 buses (Master/BGM/
World/Voice: proximity river ambient, pentatonic plucked BGM with ducking,
surface-aware footsteps, per-NPC voice-blips, compressor glue), canvas
minimap, deterministic seeded world. Characters and the sail boat are
merged vertex-coloured builds (face, sash, satchel, striped rippling
sail, foam wake); the river has bank foam and a sparkle layer.
Chunked InstancedMesh props + distance culling keep the densest market view
under 30k triangles / 120 draw calls. No external assets.

MIT License — see LICENSE.
