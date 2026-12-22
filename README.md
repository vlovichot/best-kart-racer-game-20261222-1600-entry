# best-kart-racer-game-20261222-1600-entry

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/vlovichot/best-kart-racer-game-20261222-1600-entry/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/vlovichot/best-kart-racer-game-20261222-1600-entry/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Emberline GP** is an original browser kart racer: eight karts on a starting
grid, three laps against seven rivals, item crates (comet boost, bubble
shield, static zap, coin magnet), drift-charged turbo, boost pads, coins, a
signposted shortcut hairpin, lap timing, a live minimap and a podium finish.
Pick Ember Canyon at sunset or Moonlit Mesa at night, Rookie or Pro rivals.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. The game itself is
static files under `game/` with no build step and no network requests, so any
static HTTP server works too.

## How to play

- **Steer** with ←/→ or A/D, **gas** with ↑/W, **brake** with ↓/S.
- Hold **SHIFT** while steering to drift; release a charged drift for a boost.
- Drive through a glowing **? crate**, then press **SPACE** to use the item.
- The **Canyon Cut** shortcut lane on the inside of the hairpin really is
  shorter — brave lines win races.
- **P** pauses, **M** mutes. Mouse and touch buttons work too.

## Layout

- `game/index.html` — page shell; `game/src/` — config, track building, race
  simulation, rendering, procedural audio and the entry point, one job each.
- `main.ts` — packages `game/` and `screenshots/` with `dossier.json`.
- `screenshots/` — real renders of the game (`?shot=grid|race|drift|finish`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=pct4ejqv&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
