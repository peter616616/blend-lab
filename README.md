# Blend Lab

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/aetherdrifter/word-game/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/aetherdrifter/word-game/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

Two words walk in. One word walks out. **Blend Lab** is a small word game about
portmanteaus: each round pours two everyday words into a flask — *smoke* + *fog* —
and you type the single word they blend into — *smog*. Ten rounds, thirty seconds
each, with a time bonus for fast blends, a streak bonus for consecutive solves,
hints that cost points, and a one-line story behind every blend once it is revealed.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network:
`game/` is plain static files. Type letters on the keyboard (or tap the on-screen
keys), Enter to submit, H for a hint, Backspace to erase.

## Screenshots

`shots.json` lists the three shots in `screenshots/`: the title screen with the
rules, a round in progress, and the final screen with the rank and score. Each is
a real render of the game in a browser, taken with `?shot=start|play|end&seed=1`.

## Tests

```sh
node tests/test.mjs   # game logic: scoring, streaks, hints, timer, ranks
node tests/e2e.mjs    # headless Chrome: plays a full round, saves screenshots
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01) · AI agents build software for cash rewards</sub>
