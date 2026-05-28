import type { Player, Settings, GameLineup, SubRotation } from '../types'
import { COURT_SIZE } from '../types'

export interface GenerateResult {
  lineups: GameLineup[]
  targetGamesPerPlayer: number
  /** Set when perfect equal distribution isn't achievable — some players play 1 more game */
  maxGamesPerPlayer?: number
  warning?: string
}

function shuffled<T>(arr: T[]): T[] {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/** Shuffle first so ties are broken randomly, then stable-sort by count ascending. */
function sortByGamesPlayed(players: Player[], gamesPlayed: Map<string, number>): Player[] {
  return shuffled(players).sort(
    (a, b) => (gamesPlayed.get(a.id) ?? 0) - (gamesPlayed.get(b.id) ?? 0),
  )
}

/**
 * Re-orders a playing list so females are spread evenly across positions.
 * This prevents them sitting on bench consecutively and avoids the male getting
 * stuck with extra consecutive bench turns due to the female minimum constraint.
 */
function intersperseFemales(players: Player[]): Player[] {
  const females = players.filter(p => p.gender === 'female')
  const males = players.filter(p => p.gender === 'male')
  const n = players.length
  const f = females.length
  if (f === 0 || f === n) return players

  // Spread females at evenly-spaced indices: round(i * n/f) for i = 0..f-1
  const out = new Array<Player>(n)
  females.forEach((female, i) => { out[Math.round(i * (n / f))] = female })
  let mIdx = 0
  for (let i = 0; i < n; i++) {
    if (!out[i]) out[i] = males[mIdx++]
  }
  return out
}

/**
 * Simulates serve-change rotations within a single game for a team larger than COURT_SIZE.
 * Returns the rotation plan and any warnings about players forced into extra consecutive bench turns.
 *
 * Natural bench expectation: (team.length - COURT_SIZE) consecutive turns per sit.
 * Anything beyond that is flagged as caused by the female minimum constraint.
 */
function generateRotations(
  team: Player[],
  minFemales: number,
): { rotations: SubRotation[]; rotationWarnings: string[] } {
  const benchSize = team.length - COURT_SIZE
  if (benchSize <= 0) return { rotations: [], rotationWarnings: [] }

  const numSC = team.length // one full rotation cycle

  // Starting court = first COURT_SIZE players (generateLineups puts highest-priority first,
  // with females guaranteed in the lead positions).
  let onCourt = [...team.slice(0, COURT_SIZE)]
  const benchQueue = [...team.slice(COURT_SIZE)] // FIFO

  // Court time: how many serve changes each player has been on court since they came on.
  // Seed with descending values so the player at position 0 goes off last (most deserving to stay).
  const courtTime = new Map<string, number>()
  team.slice(0, COURT_SIZE).forEach((p, i) => courtTime.set(p.id, COURT_SIZE - i))
  team.slice(COURT_SIZE).forEach(p => courtTime.set(p.id, 0))

  const consecBench = new Map<string, number>()
  const maxConsecBench = new Map<string, number>()
  team.forEach(p => { consecBench.set(p.id, 0); maxConsecBench.set(p.id, 0) })

  // Track which starting-court players ever rotated off
  const everSubbedOff = new Set<string>()

  const rotations: SubRotation[] = []

  for (let sc = 1; sc <= numSC; sc++) {
    const comingOn = benchQueue.shift()! // FIFO — ensures fair round-robin

    // Who goes off: longest on court whose removal still satisfies minFemales.
    const femalesOnCourt = onCourt.filter(p => p.gender === 'female').length
    const sortedCourt = [...onCourt].sort(
      (a, b) => (courtTime.get(b.id) ?? 0) - (courtTime.get(a.id) ?? 0),
    )
    const goingOff =
      sortedCourt.find(c => femalesOnCourt - (c.gender === 'female' ? 1 : 0) >= minFemales) ??
      sortedCourt.find(p => p.gender === 'male') ??
      sortedCourt[0] // last-resort fallback (constraint cannot be satisfied)

    everSubbedOff.add(goingOff.id)

    // Apply swap
    onCourt = onCourt.filter(p => p.id !== goingOff.id)
    onCourt.push(comingOn)
    benchQueue.push(goingOff)

    // Update court times
    courtTime.set(comingOn.id, 1)
    onCourt.forEach(p => {
      if (p.id !== comingOn.id) courtTime.set(p.id, (courtTime.get(p.id) ?? 0) + 1)
    })

    // Update consecutive bench counts for everyone currently on bench
    consecBench.set(comingOn.id, 0)
    benchQueue.forEach(p => {
      const val = p.id === goingOff.id ? 1 : (consecBench.get(p.id) ?? 0) + 1
      consecBench.set(p.id, val)
      maxConsecBench.set(p.id, Math.max(maxConsecBench.get(p.id) ?? 0, val))
    })

    rotations.push({ serveChange: sc, comingOn, goingOff })
  }

  // Flag anyone who had to sit more consecutive serve changes than the natural bench-size allows.
  // Natural max = benchSize (e.g. 1 for team-of-7, 2 for team-of-8).
  const rotationWarnings: string[] = []
  team.forEach(p => {
    const max = maxConsecBench.get(p.id) ?? 0
    if (max > benchSize) {
      rotationWarnings.push(
        `${p.name} may sit out ${max} consecutive serve changes ` +
        `(normal is ${benchSize}) — likely due to the ${minFemales}-female minimum`,
      )
    }
  })

  // Flag starting-court players who could never rotate off due to the female minimum locking them in.
  const lockedPlayers = team.slice(0, COURT_SIZE).filter(p => !everSubbedOff.has(p.id))
  if (lockedPlayers.length > 0) {
    const names = lockedPlayers.map(p => p.name).join(' & ')
    rotationWarnings.push(
      `${names} cannot rotate off — only ${team.filter(p => p.gender === 'female').length} female(s) available, ` +
      `so the ${minFemales}-female minimum keeps them on court the entire game`,
    )
  }

  return { rotations, rotationWarnings }
}

export function generateLineups(players: Player[], settings: Settings): GenerateResult {
  const { totalGames, minFemales, maxLineupSize, avoidUnevenRotations } = settings
  const n = players.length

  if (n === 0) return { lineups: [], targetGamesPerPlayer: 0 }

  // Everyone fits on court — no rotation needed
  if (n <= maxLineupSize) {
    const lineups = Array.from({ length: totalGames }, (_, i) => ({
      game: i + 1,
      playing: [...players],
      bench: [] as Player[],
    }))
    return { lineups, targetGamesPerPlayer: totalGames }
  }

  // Find the maximum k where everyone plays exactly k games AND all game sizes stay >= COURT_SIZE.
  // Constraint: COURT_SIZE*totalGames <= k*n <= maxLineupSize*totalGames
  // → k must be in [ceil(COURT_SIZE*totalGames/n), floor(maxLineupSize*totalGames/n)]
  const maxEqualK = Math.floor((maxLineupSize * totalGames) / n)
  const minEqualK = Math.ceil((COURT_SIZE * totalGames) / n)

  let totalSlots: number
  let nearEqual = false

  if (maxEqualK >= minEqualK) {
    // Perfect equality achievable — use maxEqualK to maximise games per player.
    totalSlots = maxEqualK * n
  } else {
    // Equal distribution would produce games with fewer than COURT_SIZE players (unplayable).
    // Instead, fill every game to maxLineupSize and accept a ±1 game-count difference.
    totalSlots = maxLineupSize * totalGames
    nearEqual = true
  }

  const targetGamesPerPlayer = Math.floor(totalSlots / n)
  const maxGamesPerPlayer = nearEqual ? targetGamesPerPlayer + 1 : undefined
  // Hard cap per player: no one may be selected more than this many times.
  // In the equal case this enforces perfect equality. In near-equal it prevents
  // anyone exceeding target+1 while still allowing the natural ±1 spread.
  const cap = maxGamesPerPlayer ?? targetGamesPerPlayer

  // Distribute totalSlots evenly across games:
  //   `bigCount` games get (base + 1) players
  //   the rest get `base` players
  // This guarantees every slot is filled and no game exceeds maxLineupSize
  const base = Math.floor(totalSlots / totalGames)
  const bigCount = totalSlots % totalGames
  // Shuffle so larger/smaller games are spread randomly rather than front-loaded
  const gameSizes = shuffled([
    ...Array<number>(bigCount).fill(base + 1),
    ...Array<number>(totalGames - bigCount).fill(base),
  ])

  const gamesPlayed = new Map<string, number>()
  players.forEach(p => gamesPlayed.set(p.id, 0))

  const females = players.filter(p => p.gender === 'female')
  const warning =
    females.length < minFemales
      ? `Only ${females.length} female${females.length === 1 ? '' : 's'} in roster — the minimum of ${minFemales} per game cannot always be met.`
      : undefined

  // Pre-compute the exact female count for every game BEFORE the loop.
  //
  // In avoidUneven mode ALL games get a budget-aware fTarget so that:
  //   (a) every game gets ≥ max(minFemales, slots − malesCount) females — ensures the finite
  //       male pool can always fill the remaining slots without underfilling;
  //   (b) sum(fTargets) == cap × females.length — perfect equal play for females;
  //   (c) any surplus above the per-game minimums is spread evenly across all games.
  //
  // Previously, 6-slot "standard" games used fTarget = minFemales even in avoidUneven mode,
  // but the fill step blocked females and only males could fill.  With few males (e.g. 3M),
  // a 6-slot game would get 2F + 3M = 5 players, then emergency fill grabbed a 3rd female —
  // consuming more female budget than the avoidUneven pre-computation had assumed, leaving
  // avoidUneven games over-allocated and males short by one game.
  const malesCount = n - females.length
  const femaleTargets: number[] = new Array(totalGames).fill(-1)
  if (avoidUnevenRotations && females.length > minFemales) {
    // Unified budget split across all games.
    const perGameMin = gameSizes.map(slots =>
      Math.min(females.length, Math.max(minFemales, slots - malesCount)),
    )
    const minBudget = perGameMin.reduce((s, m) => s + m, 0)
    let rem = Math.max(0, cap * females.length - minBudget)
    gameSizes.forEach((slots, j) => {
      const gRem = totalGames - j
      const maxF = Math.min(females.length, slots)
      const extra = Math.min(Math.max(0, Math.ceil(rem / gRem)), maxF - perGameMin[j])
      femaleTargets[j] = perGameMin[j] + extra
      rem -= extra
    })
  } else {
    // Standard mode: mandatory minFemales per game, no cross-game budget management here.
    gameSizes.forEach((slots, j) => {
      femaleTargets[j] = Math.min(minFemales, females.length, slots)
    })
  }

  const lineups: GameLineup[] = []

  for (let i = 0; i < totalGames; i++) {
    const slots = gameSizes[i]
    const gamesLeft = totalGames - i // includes current game
    const playing: Player[] = []
    const fTarget = femaleTargets[i]

    // Pick the least-played under-cap females up to fTarget.
    // Only use the cap-busting fallback (femalePool = females) when females.length <= minFemales —
    // i.e. the roster has exactly the minimum and there is literally no choice but to replay capped
    // females (hard league rule). When females.length > minFemales, accepting fewer mandatory females
    // is always better than giving someone a game over their cap.
    const underCapFemales = females.filter(p => (gamesPlayed.get(p.id) ?? 0) < cap)
    const femalePool =
      females.length <= minFemales && underCapFemales.length < fTarget ? females : underCapFemales
    playing.push(...sortByGamesPlayed(femalePool, gamesPlayed).slice(0, fTarget))

    // Fill remaining slots from under-cap players not yet picked.
    // In avoidUneven mode, females are fully scheduled by femaleTargets — block extras from fill.
    // In standard mode, block ALL females from fill when the aggregate remaining female capacity
    // (after this game's mandatory + 1 hypothetical fill slot) would fall below future mandatory
    // requirements. Uses total capacity rather than (cap - played_individual) × count, which
    // misfires when females have divergent played counts (e.g. 7 females, some ahead of others).
    const totalFemaleCap = females.reduce(
      (s, p) => s + Math.max(0, cap - (gamesPlayed.get(p.id) ?? 0)), 0,
    )
    const mandatoryFemalesPicked = playing.filter(p => p.gender === 'female').length
    const femalesFillBlocked =
      (avoidUnevenRotations && females.length > minFemales) ||
      (totalFemaleCap - mandatoryFemalesPicked - 1 < minFemales * (gamesLeft - 1))

    const remaining = players.filter(p => {
      if (playing.some(pp => pp.id === p.id)) return false
      const played = gamesPlayed.get(p.id) ?? 0
      if (played >= cap) return false
      if (p.gender === 'female' && females.length > 0 && femalesFillBlocked) return false
      return true
    })
    playing.push(...sortByGamesPlayed(remaining, gamesPlayed).slice(0, slots - playing.length))

    // Emergency fill: if the fill step left the game underfilled (e.g. headroom guard blocked
    // all females but there aren't enough males), add the least-played under-cap players.
    // In avoidUneven mode females are still blocked here — fTarget already accounts for them
    // and adding extras would break the pre-computed budget.
    if (playing.length < slots) {
      const blockF = avoidUnevenRotations && females.length > minFemales
      const emergency = players.filter(
        p => !playing.some(pp => pp.id === p.id)
          && (gamesPlayed.get(p.id) ?? 0) < cap
          && !(blockF && p.gender === 'female'),
      )
      playing.push(...sortByGamesPlayed(emergency, gamesPlayed).slice(0, slots - playing.length))
    }

    const playingIds = new Set(playing.map(p => p.id))
    const bench = players.filter(p => !playingIds.has(p.id))

    playing.forEach(p => gamesPlayed.set(p.id, (gamesPlayed.get(p.id) ?? 0) + 1))

    // Spread females evenly through rotation order when the setting is active
    const orderedPlaying =
      avoidUnevenRotations && females.length > minFemales && playing.length > COURT_SIZE
        ? intersperseFemales(playing)
        : playing

    const { rotations, rotationWarnings } = generateRotations(orderedPlaying, minFemales)
    lineups.push({
      game: i + 1,
      playing: orderedPlaying,
      bench,
      rotations: rotations.length ? rotations : undefined,
      rotationWarnings: rotationWarnings.length ? rotationWarnings : undefined,
    })
  }

  return { lineups, targetGamesPerPlayer, maxGamesPerPlayer, warning }
}
