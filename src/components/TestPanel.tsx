import { useState, useRef, useCallback } from 'react'
import { generateLineups } from '../lib/generateLineups'
import type { Player, Settings } from '../types'

// ── name pools ───────────────────────────────────────────────────────────────
const F_NAMES = ['Alice','Beth','Carol','Dana','Eve','Fiona','Grace','Hannah','Iris','Jane','Kim','Laura']
const M_NAMES = ['Alex','Bob','Carl','Dave','Eric','Frank','Gary','Hank','Ivan','Jake','Kyle','Luke','Mike','Nick']

// ── types ────────────────────────────────────────────────────────────────────
interface SimConfig {
  rosterMin: number; rosterMax: number
  femaleMin: number; femaleMax: number
  teamSizeMin: number; teamSizeMax: number
  testAvoidTrue: boolean; testAvoidFalse: boolean
  runsPerCombo: number
}

interface ComboKey {
  rosterSize: number
  femaleCount: number
  maxTeamSize: number
  avoidUneven: boolean
}

interface ComboResult {
  key: ComboKey
  totalRuns: number
  passCount: number       // runs where all players in [targetMin, targetMax] — kept for reference
  passes: boolean         // true iff exactly 1 unique distribution across all runs
  targetMin: number
  targetMax: number
  distFreq: Record<string, number>       // serialised sorted counts → frequency
  genderFreq: Record<string, number>     // "F:[..] M:[..]" → frequency
  maxSeen: number                        // highest games played by any player in any run
  minSeen: number                        // lowest games played by any player in any run
}

// ── helpers ──────────────────────────────────────────────────────────────────
function makePlayers(rosterSize: number, femaleCount: number): Player[] {
  const fNames = [...F_NAMES].sort(() => Math.random() - 0.5).slice(0, femaleCount)
  const mNames = [...M_NAMES].sort(() => Math.random() - 0.5).slice(0, rosterSize - femaleCount)
  return [
    ...fNames.map((name, i) => ({ id: `f${i}`, name, gender: 'female' as const, position: 'any' as const })),
    ...mNames.map((name, i) => ({ id: `m${i}`, name, gender: 'male' as const, position: 'any' as const })),
  ]
}

function countGames(players: Player[], lineups: { playing: Player[] }[]) {
  const m = new Map<string, number>()
  players.forEach(p => m.set(p.id, 0))
  lineups.forEach(g => g.playing.forEach(p => m.set(p.id, (m.get(p.id) ?? 0) + 1)))
  return m
}

function distKey(players: Player[], gamesPlayed: Map<string, number>): string {
  return JSON.stringify([...players].map(p => gamesPlayed.get(p.id) ?? 0).sort((a, b) => a - b))
}

function genderKey(players: Player[], gamesPlayed: Map<string, number>): string {
  const f = players.filter(p => p.gender === 'female').map(p => gamesPlayed.get(p.id) ?? 0).sort((a, b) => a - b)
  const m = players.filter(p => p.gender === 'male').map(p => gamesPlayed.get(p.id) ?? 0).sort((a, b) => a - b)
  return `F:${JSON.stringify(f)} M:${JSON.stringify(m)}`
}

function enumerateCombos(cfg: SimConfig): ComboKey[] {
  const combos: ComboKey[] = []
  for (let r = cfg.rosterMin; r <= cfg.rosterMax; r++) {
    for (let f = cfg.femaleMin; f <= Math.min(cfg.femaleMax, r - 1); f++) {
      for (let t = cfg.teamSizeMin; t <= cfg.teamSizeMax; t++) {
        if (cfg.testAvoidTrue)  combos.push({ rosterSize: r, femaleCount: f, maxTeamSize: t, avoidUneven: true })
        if (cfg.testAvoidFalse) combos.push({ rosterSize: r, femaleCount: f, maxTeamSize: t, avoidUneven: false })
      }
    }
  }
  return combos
}

function totalRuns(cfg: SimConfig) {
  return enumerateCombos(cfg).length * cfg.runsPerCombo
}

function modeEntry(freq: Record<string, number>): [string, number] {
  const entries = Object.entries(freq)
  return entries.length ? entries.sort((a, b) => b[1] - a[1])[0] : ['—', 0]
}

function fmtSeconds(s: number) {
  if (s < 60) return `${s}s`
  return `${Math.floor(s / 60)}m ${s % 60}s`
}

function passColor(rate: number) {
  if (rate === 1) return 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300'
  if (rate >= 0.9) return 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
  return 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
}

// ── Stepper ───────────────────────────────────────────────────────────────────
function Stepper({ value, min, max, step = 1, onChange }: {
  value: number; min: number; max: number; step?: number; onChange: (v: number) => void
}) {
  return (
    <div className="flex items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - step))}
        disabled={value <= min}
        className="w-7 h-7 rounded-lg border border-divider flex items-center justify-center text-fg-strong text-base hover:bg-accent-subtle transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
      >−</button>
      <span className="w-7 text-center text-fg-strong font-medium tabular-nums text-sm">{value}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + step))}
        disabled={value >= max}
        className="w-7 h-7 rounded-lg border border-divider flex items-center justify-center text-fg-strong text-base hover:bg-accent-subtle transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
      >+</button>
    </div>
  )
}

// ── RangeRow ──────────────────────────────────────────────────────────────────
function RangeRow({ label, min, max, absMin, absMax, onChangeMin, onChangeMax }: {
  label: string; min: number; max: number
  absMin: number; absMax: number
  onChangeMin: (v: number) => void; onChangeMax: (v: number) => void
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-2.5">
      <span className="text-fg-strong text-sm font-medium shrink-0">{label}</span>
      <div className="flex items-center gap-1.5">
        <Stepper value={min} min={absMin} max={max} onChange={v => onChangeMin(Math.min(v, max))} />
        <span className="text-fg/40 text-xs px-0.5">–</span>
        <Stepper value={max} min={min} max={absMax} onChange={v => onChangeMax(Math.max(v, min))} />
      </div>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────
const DEFAULT: SimConfig = {
  rosterMin: 9, rosterMax: 13,
  femaleMin: 2, femaleMax: 6,
  teamSizeMin: 6, teamSizeMax: 8,
  testAvoidTrue: true, testAvoidFalse: true,
  runsPerCombo: 100,
}

export function TestPanel() {
  const [cfg, setCfg] = useState<SimConfig>(DEFAULT)
  const [status, setStatus] = useState<'idle' | 'running' | 'done' | 'cancelled'>('idle')
  const [progress, setProgress] = useState(0)
  const [eta, setEta] = useState<number | null>(null)
  const [results, setResults] = useState<ComboResult[]>([])
  const [filter, setFilter] = useState<'all' | 'fail'>('all')
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  const cancelRef = useRef(false)
  const startRef = useRef(0)

  function set<K extends keyof SimConfig>(key: K, val: SimConfig[K]) {
    setCfg(prev => ({ ...prev, [key]: val }))
  }

  const estimated = totalRuns(cfg)

  const run = useCallback(async () => {
    cancelRef.current = false
    setStatus('running')
    setProgress(0)
    setEta(null)
    setResults([])
    setExpanded(new Set())
    startRef.current = Date.now()

    const combos = enumerateCombos(cfg)
    const total = combos.length * cfg.runsPerCombo
    let completed = 0
    const accumulated: ComboResult[] = []

    for (const combo of combos) {
      if (cancelRef.current) break

      const settings: Settings = {
        totalGames: 6,
        minFemales: 2,
        maxLineupSize: combo.maxTeamSize,
        avoidUnevenRotations: combo.avoidUneven,
      }

      const cr: ComboResult = {
        key: combo,
        totalRuns: 0,
        passCount: 0,
        passes: false,
        targetMin: 0,
        targetMax: 0,
        distFreq: {},
        genderFreq: {},
        maxSeen: 0,
        minSeen: Infinity,
      }

      for (let r = 0; r < cfg.runsPerCombo; r++) {
        if (cancelRef.current) break

        const players = makePlayers(combo.rosterSize, combo.femaleCount)
        const genResult = generateLineups(players, settings)
        const gamesPlayed = countGames(players, genResult.lineups)

        const tMin = genResult.targetGamesPerPlayer
        const tMax = genResult.maxGamesPerPlayer ?? tMin
        cr.targetMin = tMin
        cr.targetMax = tMax

        const values = [...gamesPlayed.values()]
        const runMax = Math.max(...values)
        const runMin = Math.min(...values)
        if (runMax > cr.maxSeen) cr.maxSeen = runMax
        if (runMin < cr.minSeen) cr.minSeen = runMin

        const allOk = values.every(g => g >= tMin && g <= tMax)
        if (allOk) cr.passCount++
        cr.totalRuns++

        const dk = distKey(players, gamesPlayed)
        cr.distFreq[dk] = (cr.distFreq[dk] ?? 0) + 1

        const gk = genderKey(players, gamesPlayed)
        cr.genderFreq[gk] = (cr.genderFreq[gk] ?? 0) + 1

        completed++
        if (completed % 100 === 0) {
          const elapsed = Date.now() - startRef.current
          const rate = completed / elapsed
          setProgress(completed / total)
          setEta(Math.ceil((total - completed) / rate / 1000))
          await new Promise(res => setTimeout(res, 0))
        }
      }

      if (cr.minSeen === Infinity) cr.minSeen = 0
      cr.passes = Object.keys(cr.distFreq).length === 1
      accumulated.push(cr)
    }

    setResults([...accumulated])
    setProgress(1)
    setEta(0)
    setStatus(cancelRef.current ? 'cancelled' : 'done')
  }, [cfg])

  function toggleExpand(key: string) {
    setExpanded(prev => {
      const next = new Set(prev)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })
  }

  const displayed = filter === 'fail'
    ? results.filter(r => !r.passes)
    : results

  const failCount = results.filter(r => !r.passes).length

  return (
    <div className="flex flex-col gap-4 p-4 pb-8">

      {/* Config card */}
      <div className="border border-divider rounded-xl px-4 divide-y divide-divider">
        <RangeRow
          label="Roster size"
          min={cfg.rosterMin} max={cfg.rosterMax}
          absMin={6} absMax={20}
          onChangeMin={v => set('rosterMin', v)}
          onChangeMax={v => set('rosterMax', v)}
        />
        <RangeRow
          label="Females"
          min={cfg.femaleMin} max={cfg.femaleMax}
          absMin={1} absMax={10}
          onChangeMin={v => set('femaleMin', v)}
          onChangeMax={v => set('femaleMax', v)}
        />
        <RangeRow
          label="Max team size"
          min={cfg.teamSizeMin} max={cfg.teamSizeMax}
          absMin={6} absMax={8}
          onChangeMin={v => set('teamSizeMin', v)}
          onChangeMax={v => set('teamSizeMax', v)}
        />

        {/* Avoid uneven checkboxes */}
        <div className="flex items-center justify-between py-2.5">
          <span className="text-fg-strong text-sm font-medium">Avoid uneven</span>
          <div className="flex gap-4">
            {(['testAvoidTrue', 'testAvoidFalse'] as const).map(k => (
              <label key={k} className="flex items-center gap-1.5 text-sm text-fg cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg[k]}
                  onChange={e => set(k, e.target.checked)}
                  className="w-4 h-4 accent-accent"
                />
                {k === 'testAvoidTrue' ? 'On' : 'Off'}
              </label>
            ))}
          </div>
        </div>

        {/* Runs per combo */}
        <div className="flex items-center justify-between py-2.5">
          <span className="text-fg-strong text-sm font-medium">Runs per combo</span>
          <Stepper
            value={cfg.runsPerCombo}
            min={10} max={500} step={10}
            onChange={v => set('runsPerCombo', v)}
          />
        </div>
      </div>

      {/* Estimated total */}
      <p className="text-fg text-xs text-center -mt-2">
        {enumerateCombos(cfg).length} combinations × {cfg.runsPerCombo} runs ={' '}
        <span className="font-medium text-fg-strong">{estimated.toLocaleString()} total runs</span>
      </p>

      {/* Run / Cancel button */}
      {status !== 'running' ? (
        <button
          type="button"
          onClick={run}
          className="w-full py-3 rounded-xl bg-accent text-white font-medium text-sm hover:opacity-90 transition-opacity"
        >
          {status === 'idle' ? 'Run Simulation' : 'Run Again'}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => { cancelRef.current = true }}
          className="w-full py-3 rounded-xl bg-red-500 text-white font-medium text-sm hover:opacity-90 transition-opacity"
        >
          Cancel
        </button>
      )}

      {/* Progress */}
      {(status === 'running' || (status !== 'idle' && progress > 0)) && (
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-xs text-fg">
            <span>{Math.round(progress * 100)}% — {Math.round(progress * estimated).toLocaleString()} / {estimated.toLocaleString()} runs</span>
            {eta !== null && eta > 0 && <span>~{fmtSeconds(eta)} left</span>}
            {status === 'done' && <span className="text-green-600 dark:text-green-400">Done</span>}
            {status === 'cancelled' && <span className="text-red-500">Cancelled</span>}
          </div>
          <div className="h-2 rounded-full bg-divider overflow-hidden">
            <div
              className="h-full rounded-full bg-accent transition-all duration-200"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Results */}
      {results.length > 0 && (
        <div className="flex flex-col gap-3">
          {/* Summary + filter */}
          <div className="flex items-center justify-between">
            <p className="text-fg-strong text-sm font-medium">
              {results.length} combos · {failCount > 0
                ? <span className="text-red-500">{failCount} failing</span>
                : <span className="text-green-600 dark:text-green-400">all passing</span>}
            </p>
            <div className="flex gap-1">
              {(['all', 'fail'] as const).map(f => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                    filter === f
                      ? 'bg-accent text-white'
                      : 'border border-divider text-fg hover:bg-accent-subtle'
                  }`}
                >
                  {f === 'all' ? 'All' : `Failures (${failCount})`}
                </button>
              ))}
            </div>
          </div>

          {displayed.length === 0 && (
            <p className="text-fg text-sm text-center py-4">No failures detected 🎉</p>
          )}

          {displayed.map(cr => {
            const { key } = cr
            const rowKey = `${key.rosterSize}-${key.femaleCount}-${key.maxTeamSize}-${key.avoidUneven ? 1 : 0}`
            const isExpanded = expanded.has(rowKey)
            const uniqueDists = Object.keys(cr.distFreq).length
            const uniqueGenderDists = Object.keys(cr.genderFreq).length
            const [modeDist, modeCount] = modeEntry(cr.distFreq)
            const modeArr: number[] = modeDist !== '—' ? JSON.parse(modeDist) : []
            const spreadOk = cr.maxSeen <= cr.targetMax && cr.minSeen >= cr.targetMin

            return (
              <div key={rowKey} className="border border-divider rounded-xl overflow-hidden">
                {/* Row header */}
                <button
                  type="button"
                  onClick={() => toggleExpand(rowKey)}
                  className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-accent-subtle/50 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    {/* Config label */}
                    <p className="text-fg-strong text-xs font-medium font-mono">
                      {key.rosterSize}p · {key.femaleCount}F {key.rosterSize - key.femaleCount}M · {key.maxTeamSize}max ·{' '}
                      <span className={key.avoidUneven ? 'text-accent' : 'text-fg/50'}>
                        {key.avoidUneven ? '✓' : '✗'}avoid
                      </span>
                    </p>
                    {/* Target + spread */}
                    <p className="text-fg text-xs mt-0.5">
                      Target: <span className="font-medium">{cr.targetMin === cr.targetMax ? `${cr.targetMin}g` : `${cr.targetMin}–${cr.targetMax}g`}</span>
                      {' · '}Actual: <span className={`font-medium ${spreadOk ? '' : 'text-red-500'}`}>{cr.minSeen}–{cr.maxSeen}g</span>
                      {' · '}{uniqueDists} unique dist{uniqueDists !== 1 ? 's' : ''}
                      {uniqueGenderDists > 1 && ` · ${uniqueGenderDists} gender patterns`}
                    </p>
                    {/* Mode distribution preview */}
                    {modeArr.length > 0 && (
                      <p className="text-fg/60 text-xs mt-0.5 font-mono truncate">
                        [{modeArr.join(', ')}]
                        {modeCount < cr.totalRuns && ` ×${modeCount}/${cr.totalRuns}`}
                      </p>
                    )}
                  </div>
                  {/* Pass rate badge */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium tabular-nums ${cr.passes ? 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300' : uniqueDists <= 2 ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300' : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'}`}>
                      {cr.passes ? '1 dist' : `${uniqueDists} dists`}
                    </span>
                    <span className="text-fg/40 text-xs">{isExpanded ? '▲' : '▼'}</span>
                  </div>
                </button>

                {/* Expanded detail */}
                {isExpanded && (
                  <div className="border-t border-divider px-4 py-3 flex flex-col gap-3 bg-accent-subtle/30">

                    {/* All distributions */}
                    <div>
                      <p className="text-xs font-medium text-fg/60 uppercase tracking-wider mb-1.5">
                        Distributions ({uniqueDists} unique across {cr.totalRuns} runs)
                      </p>
                      <div className="flex flex-col gap-1">
                        {Object.entries(cr.distFreq)
                          .sort((a, b) => b[1] - a[1])
                          .map(([dist, count]) => {
                            const arr: number[] = JSON.parse(dist)
                            const pct = Math.round((count / cr.totalRuns) * 100)
                            const isMode = count === modeCount
                            return (
                              <div key={dist} className="flex items-center gap-2">
                                <div className="flex-1 h-1.5 rounded-full bg-divider overflow-hidden">
                                  <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                                </div>
                                <span className={`text-xs font-mono ${isMode ? 'text-fg-strong font-medium' : 'text-fg/60'}`}>
                                  [{arr.join(',')}] × {count}
                                </span>
                                <span className="text-xs text-fg/40 tabular-nums w-8 text-right">{pct}%</span>
                              </div>
                            )
                          })}
                      </div>
                    </div>

                    {/* Gender distributions */}
                    <div>
                      <p className="text-xs font-medium text-fg/60 uppercase tracking-wider mb-1.5">
                        Gender patterns ({uniqueGenderDists} unique)
                      </p>
                      <div className="flex flex-col gap-1">
                        {Object.entries(cr.genderFreq)
                          .sort((a, b) => b[1] - a[1])
                          .slice(0, 5)
                          .map(([gk, count]) => {
                            const pct = Math.round((count / cr.totalRuns) * 100)
                            return (
                              <div key={gk} className="flex items-start gap-2">
                                <div className="flex-1 h-1.5 rounded-full bg-divider overflow-hidden mt-1.5">
                                  <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                                </div>
                                <span className="text-xs font-mono text-fg/70 min-w-0 break-all leading-tight">{gk}</span>
                                <span className="text-xs text-fg/40 tabular-nums w-8 text-right shrink-0">{pct}%</span>
                              </div>
                            )
                          })}
                        {Object.keys(cr.genderFreq).length > 5 && (
                          <p className="text-xs text-fg/40">+ {Object.keys(cr.genderFreq).length - 5} more…</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
