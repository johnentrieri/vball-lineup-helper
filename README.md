# Volleyball Lineup Helper

A mobile-first web app for generating fair, rotation-aware volleyball lineups. Built with React, TypeScript, Vite, and Tailwind CSS v4.

---

## Features

- **Roster management** — add players with name, gender (M/F), and position (Any / Hitter / Setter); players persist in `localStorage` between sessions
- **Configurable settings** — total games, minimum females per game, maximum team size per game, and an "avoid uneven rotations" mode
- **Fair play guarantee** — the algorithm ensures every player plays the same number of games (or within ±1 when mathematically unavoidable)
- **In-game rotation plan** — for teams larger than 6, generates a serve-change-by-serve-change substitution schedule with a female-minimum constraint
- **Rotation warnings** — flags players who will have to sit out extra consecutive serve changes, or who can never rotate off due to the female minimum
- **Collapsible results** — Player Stats table and each game card can be collapsed independently
- **Monte Carlo test panel** — built-in simulation harness to stress-test the algorithm across hundreds of roster configurations

---

## Getting Started

```bash
npm install
npm run dev   # local network
```

Open `http://localhost:5173` in a browser, or the network IP shown in the terminal for mobile devices on the same Wi-Fi.

---

## Usage

1. **Roster tab** — type a player name, choose gender and position, tap **Add to Roster**. Players are saved automatically.
2. **Settings tab** — adjust total games (1–20), minimum females per game (0–6), max team size per game (6–8), and the "Avoid uneven rotations" toggle.
3. Tap **Generate Lineups** at the bottom. Results appear immediately.
4. Tap **Regenerate** on the results screen for a different random arrangement with the same fairness guarantees.

---

## Algorithm

### 1. How many games does each player get?

The goal is for everyone to play the same number of games. The app picks the highest equal number `k` such that:

- Every game has at least 6 players on court (`COURT_SIZE`)
- No game exceeds the configured `maxLineupSize`

Concretely, `k = floor(maxLineupSize × totalGames / n)` — the most games everyone can play while keeping every game fully filled. If this would produce underfillable games, the app switches to a **near-equal** mode where game sizes are maximised and a ±1 game spread is accepted.

**Example:** 10 players, max size 7, 6 games → `floor(42/10) = 4` games each. Total slots = 40, so game sizes are four 7-player games and two 5-player games — but 5 < 6, so near-equal mode kicks in instead: all games are 7-player and some players play 5, some play 4.

### 2. How are game sizes distributed across games?

Once the total number of player-slots is known, it's split into `totalGames` chunks:

- `bigCount = totalSlots % totalGames` games get `base + 1` players
- The remaining games get `base` players
- The order is **shuffled randomly** so larger and smaller games are spread across the schedule

### 3. How many females play in each game?

Before the main loop starts, the algorithm pre-computes a `femaleTarget` for every game, ensuring:

- Every game has at least `minFemales` females
- Every game has enough females so the (often smaller) male pool can fill the remaining slots without running short — e.g. with 7 females and only 2 males in an 8-player game, at least 6 females must play
- The sum of all female targets exactly equals `cap × femaleCount`, so females play exactly the same number of games as everyone else

In **"Avoid uneven rotations"** mode this constraint is enforced strictly; in standard mode females can also fill non-mandatory slots, subject to a headroom guard (see step 5).

### 4. Who plays in each game?

For each game the algorithm:

1. **Picks the mandatory females** — selects the least-played under-cap females up to `femaleTarget`
2. **Fills remaining slots** — picks the least-played under-cap players from the rest of the roster

Ties in games-played are broken randomly (the pool is shuffled before sorting), so the result varies between runs while remaining statistically fair.

### 5. The headroom guard (standard mode)

In standard mode, females can also appear in the fill step — but only if their remaining capacity won't be needed for future mandatory slots. The guard blocks females from fill when:

```
totalRemainingFemaleCap - femalesPicked - 1  <  minFemales × (gamesLeft - 1)
```

This prevents a situation where a female uses an optional fill slot in game 3, exhausts her cap, and then can't satisfy the mandatory minimum in game 6.

### 6. In-game rotation plan (teams > 6)

When more than 6 players are assigned to a game, the app generates a serve-change substitution schedule:

- The number of serve changes equals the team size (one full rotation cycle)
- **Bench queue is FIFO** — the player who has been waiting longest always comes on next, guaranteeing every sub gets equal time
- **Who comes off** — the player who has been on court the longest, *subject to the female minimum*: the algorithm won't remove a female if doing so would drop the court below `minFemales` females
- If the female minimum makes it impossible for a player to ever rotate off (e.g. only 2 females in a 2-female-minimum game), the app shows a warning

### 7. "Avoid uneven rotations" mode

In standard rotation (7 or 8 players), the bench player waits 1–2 serve changes before coming on. When `minFemales = 2` and there are only 3 females, one female may have to sit 2+ consecutive serve changes because the other two can't come off.

Enabling **"Avoid uneven rotations"** increases the female target per game so that females fill the extra rotation slots instead of males. This means every male gets exactly the same bench pattern, at the cost of females playing slightly more games.

The extra females are spread evenly across the playing order using an **interspersing algorithm** that places females at equidistant positions in the lineup — preventing them from clustering at one end of the rotation.

---

## Project Structure

```
src/
  main.tsx                 # React entry point
  globals.css              # Tailwind v4 entry + design tokens
  types.ts                 # Shared TypeScript types and constants
  App.tsx                  # Root component, view routing, state
  lib/
    generateLineups.ts     # Core algorithm (pure, no React)
    storage.ts             # localStorage helpers
  components/
    RosterPanel.tsx        # Add/remove players
    SettingsPanel.tsx      # Game settings
    LineupResults.tsx      # Results view with rotation UI
    TestPanel.tsx          # Monte Carlo simulation harness
```

---

## Tech Stack

| | |
|---|---|
| Framework | React 19 + TypeScript |
| Build tool | Vite |
| Styling | Tailwind CSS v4 (no config file, `@theme` block) |
| Persistence | `localStorage` |
| Dependencies | None beyond React and Tailwind |

---

## Test Panel

The **Test** tab runs a Monte Carlo simulation across every combination of roster size, female count, team size, and avoid-uneven setting in a configurable range. For each combination it runs N games and checks whether the distribution of games played is perfectly uniform (1 unique distribution = pass).

Use it after any algorithm change to verify no regressions across edge-case rosters.
