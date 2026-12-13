# best-turn-based-tactics-game-20261213-1600

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/kikilui7676-cmyk/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/kikilui7676-cmyk/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Emberfall Tactics — Ashes of the Nine Banners**: a complete turn-based tactics game for the desktop browser.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in a desktop browser
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=0t0z75sa&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>

## The game

Lead the Company of the Nine Banners through **4 campaign missions** — the river ford at
Emberfall (rout), the Shrine of the Nine Banners (survive 7 rounds), the Ashen Caldera
(slay Warlord Brakka), and the Winter Siege of Karhold (seize the fort). Campaign progress,
best scores and S/A/B/C ranks persist in the browser.

- **8 hero classes**, each with a signature ability on cooldown: Knight (Shield Wall),
  Lancer (Piercing Charge), Archer (Arrow Volley), Pyromancer (Ember Nova),
  Frostweaver (Deep Freeze), Cleric (Mend), Rogue (Venom Blade), Druid (Wild Rally, crosses rivers).
- **10 enemy kinds**: goblin skirmishers, skeletons, orc brutes, dark archers, warg riders,
  necromancers (soul drain), hex witches, cave spiders, stone golems and the boss Warlord Brakka.
- **Initiative-order turns**: every unit acts once per round, fastest first, shown on the
  initiative strip. Move + one action per activation.
- **12 terrain types** with real effects: forest/mountain/fort DEF and evasion, mountain
  high-ground range bonus, healing shrines and forts, burning lava, impassable rivers with
  bridge chokepoints, villages, dunes, snowfields and roads.
- **Damage forecasts** before every attack: damage, hit %, crit %, resulting HP and the
  counterattack you would take. Status effects: poison, burn, freeze, shields, rally.
- **Enemy AI** that advances over defensive terrain, focus-fires the weakest hero and uses
  its own abilities. Synthesized WebAudio sound effects (no audio files), full keyboard
  control (arrows/Enter/Tab/Q/Space/Esc/H/M) plus mouse, help overlay, battle log and
  unit inspection panels.

Static site, no dependencies, no network requests: `node serve.ts` serves `game/` locally.
`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes the judge dossier.
