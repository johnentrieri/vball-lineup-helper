import { useState } from 'react'
import type { Player, Settings, SubRotation } from '../types'
import { COURT_SIZE } from '../types'
import type { GenerateResult } from '../lib/generateLineups'

interface Props {
  result: GenerateResult
  players: Player[]
  settings: Settings
  onBack: () => void
  onRegenerate: () => void
}

export function LineupResults({ result, players, settings, onBack, onRegenerate }: Props) {
  const { lineups, warning } = result
  const [statsOpen, setStatsOpen] = useState(true)
  const [openGames, setOpenGames] = useState<Set<number>>(() => new Set(lineups.map(l => l.game)))

  function toggleGame(game: number) {
    setOpenGames(prev => {
      const next = new Set(prev)
      next.has(game) ? next.delete(game) : next.add(game)
      return next
    })
  }

  // Compute games played per player
  const gamesPlayedMap = new Map<string, number>()
  players.forEach(p => gamesPlayedMap.set(p.id, 0))
  lineups.forEach(g =>
    g.playing.forEach(p =>
      gamesPlayedMap.set(p.id, (gamesPlayedMap.get(p.id) ?? 0) + 1),
    ),
  )

  const statPlayers = [...players].sort(
    (a, b) => (gamesPlayedMap.get(b.id) ?? 0) - (gamesPlayedMap.get(a.id) ?? 0),
  )

  return (
    <div className="flex flex-col min-h-svh">
      {/* Header */}
      <header className="px-4 pt-5 pb-3 border-b border-divider shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={onBack}
            className="text-accent text-sm font-medium shrink-0"
          >
            ← Back
          </button>
          <h1 className="flex-1 text-center text-fg-strong font-medium text-base">
            Lineups
          </h1>
          <button
            onClick={onRegenerate}
            className="text-accent text-sm font-medium shrink-0"
          >
            Regenerate
          </button>
        </div>
      </header>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-4">
        {/* Fairness summary */}
        <div className="bg-accent-subtle border border-accent-ring rounded-xl px-4 py-3 text-sm text-fg-strong">
          <span className="font-medium">Fair play:</span>{' '}
          {result.maxGamesPerPlayer ? (
            <>
              players play{' '}
              <span className="text-accent font-semibold">
                {result.targetGamesPerPlayer}–{result.maxGamesPerPlayer} of {settings.totalGames}
              </span>{' '}
              games
              <span className="text-fg"> · all games have {settings.maxLineupSize} players (equal isn't possible with this roster size)</span>
            </>
          ) : (
            <>
              everyone plays{' '}
              <span className="text-accent font-semibold">
                {result.targetGamesPerPlayer} of {settings.totalGames}
              </span>{' '}
              games
              {result.targetGamesPerPlayer < settings.totalGames && (() => {
                const lo = Math.floor((players.length * result.targetGamesPerPlayer) / settings.totalGames)
                const hi = Math.ceil((players.length * result.targetGamesPerPlayer) / settings.totalGames)
                return lo !== hi
                  ? <span className="text-fg"> · lineup size varies {lo}–{hi} per game to keep it equal</span>
                  : null
              })()}
            </>
          )}
        </div>

        {warning && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-4 py-3 text-amber-700 dark:text-amber-300 text-sm">
            ⚠ {warning}
          </div>
        )}

        {/* Player stats */}
        <div className="border border-divider rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setStatsOpen(v => !v)}
            className="w-full bg-accent-subtle px-4 py-2.5 flex items-center justify-between hover:opacity-80 transition-opacity"
          >
            <span className="text-fg-strong font-medium text-sm">Player Stats</span>
            <span className="text-fg/50 text-xs">{statsOpen ? '▲' : '▼'}</span>
          </button>
          {statsOpen && <table className="w-full">
            <thead>
              <tr className="border-b border-divider">
                <th className="text-left px-4 py-2 text-xs font-medium text-fg/60 uppercase tracking-wider">
                  Player
                </th>
                <th className="text-center px-4 py-2 text-xs font-medium text-fg/60 uppercase tracking-wider">
                  Games
                </th>
                <th className="text-right px-4 py-2 text-xs font-medium text-fg/60 uppercase tracking-wider">
                  Play %
                </th>
              </tr>
            </thead>
            <tbody>
              {statPlayers.map(player => {
                const games = gamesPlayedMap.get(player.id) ?? 0
                const pct = Math.round((games / settings.totalGames) * 100)
                return (
                  <tr key={player.id} className="border-b border-divider last:border-0">
                    <td className="px-4 py-2.5 text-fg-strong text-sm font-medium">
                      {player.name}
                    </td>
                    <td className="px-4 py-2.5 text-center text-fg text-sm tabular-nums">
                      {games}/{settings.totalGames}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium tabular-nums ${
                          pct >= 80
                            ? 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300'
                            : pct >= 50
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                        }`}
                      >
                        {pct}%
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>}
        </div>

        {/* Per-game cards */}
        {lineups.map(lineup => {
          const { game, playing, bench, rotations, rotationWarnings } = lineup
          const hasRotation = !!rotations?.length
          const startingCourt = hasRotation ? playing.slice(0, COURT_SIZE) : playing
          const rotatingSubs = hasRotation ? playing.slice(COURT_SIZE) : []

          return (
          <div key={game} className="border border-divider rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => toggleGame(game)}
              className="w-full bg-accent-subtle px-4 py-2.5 flex items-center justify-between hover:opacity-80 transition-opacity"
            >
              <span className="text-fg-strong font-medium text-sm">
                Game {game}
                {hasRotation && (
                  <span className="ml-2 text-xs text-fg font-normal">
                    {playing.length}-player rotation
                  </span>
                )}
              </span>
              <span className="flex items-center gap-1.5 text-fg text-xs">
                {rotationWarnings?.length ? (
                  <span title={rotationWarnings.join('\n')}>⚠</span>
                ) : null}
                {playing.length} in game
                {bench.length > 0 ? ` · ${bench.length} out` : ''}
                <span className="text-fg/50 ml-1">{openGames.has(game) ? '▲' : '▼'}</span>
              </span>
            </button>

            {openGames.has(game) && <div className="px-4 py-3 flex flex-col gap-3">
              {/* Rotation warnings */}
              {rotationWarnings?.map(w => (
                <div
                  key={w}
                  className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2 text-amber-700 dark:text-amber-300 text-xs"
                >
                  ⚠ {w}
                </div>
              ))}

              {/* Starting court */}
              <div>
                <p className="text-xs font-medium text-fg/60 uppercase tracking-wider mb-2">
                  {hasRotation ? 'Starting Court (6)' : 'Playing'}
                </p>
                <div className="flex flex-col gap-1.5">
                  {startingCourt.map(p => (
                    <PlayerRow key={p.id} player={p} />
                  ))}
                </div>
              </div>

              {/* Rotating subs */}
              {rotatingSubs.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-fg/60 uppercase tracking-wider mb-2">
                    Rotating In
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {rotatingSubs.map(p => (
                      <PlayerRow key={p.id} player={p} badge="sub" />
                    ))}
                  </div>
                </div>
              )}

              {/* Serve-change rotation plan */}
              {hasRotation && rotations && (
                <RotationPlan rotations={rotations} />
              )}

              {/* Not in this game */}
              {bench.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-fg/60 uppercase tracking-wider mb-2">
                    Sitting Out
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {bench.map(p => (
                      <PlayerRow key={p.id} player={p} dimmed />
                    ))}
                  </div>
                </div>
              )}
            </div>}
          </div>
          )
        })}
      </div>
    </div>
  )
}

function PlayerRow({ player, dimmed = false, badge }: { player: Player; dimmed?: boolean; badge?: 'sub' }) {
  return (
    <div className={`flex items-center gap-2 ${dimmed ? 'opacity-40' : ''}`}>
      <span className="text-sm font-medium text-fg-strong">{player.name}</span>
      <span
        className={`inline-flex items-center leading-none text-xs px-1.5 py-1 rounded-full font-medium ${
          player.gender === 'female'
            ? 'bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300'
            : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
        }`}
      >
        {player.gender === 'female' ? 'F' : 'M'}
      </span>
      {player.position !== 'any' && (
        <span className="inline-flex items-center leading-none text-xs px-1.5 py-1 rounded-full bg-accent-subtle text-accent font-medium capitalize">
          {player.position}
        </span>
      )}
      {badge === 'sub' && (
        <span className="inline-flex items-center leading-none text-xs px-1.5 py-1 rounded-full bg-fg/10 text-fg font-medium">
          sub
        </span>
      )}
    </div>
  )
}

function RotationPlan({ rotations }: { rotations: SubRotation[] }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="border border-divider rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded(v => !v)}
        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-fg/60 uppercase tracking-wider hover:bg-accent-subtle transition-colors"
      >
        <span>Serve-change rotation plan</span>
        <span>{expanded ? '▲' : '▼'}</span>
      </button>

      {expanded && (
        <table className="w-full border-t border-divider">
          <thead>
            <tr className="border-b border-divider">
              <th className="text-left px-3 py-1.5 text-xs text-fg/50 font-medium w-8">#</th>
              <th className="text-left px-3 py-1.5 text-xs text-fg/50 font-medium">Comes on</th>
              <th className="text-left px-3 py-1.5 text-xs text-fg/50 font-medium">Goes off</th>
            </tr>
          </thead>
          <tbody>
            {rotations.map(({ serveChange, comingOn, goingOff }) => (
              <tr key={serveChange} className="border-b border-divider last:border-0">
                <td className="px-3 py-1.5 text-xs text-fg/40 tabular-nums">{serveChange}</td>
                <td className="px-3 py-1.5 text-xs text-fg-strong font-medium">
                  ↑ {comingOn.name}
                </td>
                <td className="px-3 py-1.5 text-xs text-fg">
                  ↓ {goingOff.name}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
