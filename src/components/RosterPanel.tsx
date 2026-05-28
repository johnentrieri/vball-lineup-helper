import { useState } from 'react'
import type { Gender, Player, Position } from '../types'

interface Props {
  players: Player[]
  onChange: (players: Player[]) => void
}

export function RosterPanel({ players, onChange }: Props) {
  const [name, setName] = useState('')
  const [gender, setGender] = useState<Gender>('male')
  const [position, setPosition] = useState<Position>('any')
  const [error, setError] = useState('')

  function handleAdd() {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Name is required')
      return
    }
    if (players.some(p => p.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('Player already in roster')
      return
    }
    onChange([
      ...players,
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`, name: trimmed, gender, position },
    ])
    setName('')
    setGender('male')
    setPosition('any')
    setError('')
  }

  function handleRemove(id: string) {
    onChange(players.filter(p => p.id !== id))
  }

  const femaleCount = players.filter(p => p.gender === 'female').length
  const maleCount = players.filter(p => p.gender === 'male').length

  return (
    <div>
      {/* Add player form */}
      <div className="bg-accent-subtle rounded-xl p-4 mb-5">
        <h2 className="text-fg-strong font-medium text-sm mb-3">Add Player</h2>
        <div className="flex flex-col gap-3">
          <div>
            <input
              type="text"
              placeholder="Player name"
              value={name}
              onChange={e => {
                setName(e.target.value)
                setError('')
              }}
              onKeyDown={e => e.key === 'Enter' && handleAdd()}
              className="w-full px-3 py-2.5 rounded-lg border border-divider bg-canvas text-fg-strong placeholder:text-fg/50 focus:outline-none focus:border-accent text-sm"
            />
            {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
          </div>

          {/* Gender toggle */}
          <div className="flex rounded-lg border border-divider overflow-hidden">
            {(['male', 'female'] as Gender[]).map(g => (
              <button
                key={g}
                type="button"
                onClick={() => setGender(g)}
                className={`flex-1 py-2 text-sm font-medium transition-colors ${
                  gender === g
                    ? 'bg-accent text-white'
                    : 'bg-canvas text-fg hover:bg-accent-subtle'
                }`}
              >
                {g === 'male' ? 'Male' : 'Female'}
              </button>
            ))}
          </div>

          {/* Position select */}
          <select
            value={position}
            onChange={e => setPosition(e.target.value as Position)}
            className="w-full px-3 py-2.5 rounded-lg border border-divider bg-canvas text-fg-strong text-sm focus:outline-none focus:border-accent"
          >
            <option value="any">Position: Any</option>
            <option value="hitter">Position: Hitter</option>
            <option value="setter">Position: Setter</option>
          </select>

          <button
            type="button"
            onClick={handleAdd}
            className="w-full py-2.5 rounded-lg bg-accent text-white font-medium text-sm hover:opacity-90 transition-opacity"
          >
            Add to Roster
          </button>
        </div>
      </div>

      {/* Player list */}
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-fg-strong font-medium text-sm">
          Roster{' '}
          <span className="text-fg font-normal">({players.length})</span>
        </h2>
        {players.length > 0 && (
          <span className="text-xs text-fg">
            {femaleCount}F · {maleCount}M
          </span>
        )}
      </div>

      {players.length === 0 ? (
        <p className="text-fg text-sm text-center py-10 opacity-50">
          No players yet — add some above
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {players.map(player => (
            <li
              key={player.id}
              className="flex items-center gap-2 px-3 py-2.5 bg-canvas border border-divider rounded-lg"
            >
              <span className="flex-1 text-fg-strong text-sm font-medium truncate">
                {player.name}
              </span>
              <GenderBadge gender={player.gender} />
              {player.position !== 'any' && (
                <PositionBadge position={player.position} />
              )}
              <button
                type="button"
                onClick={() => handleRemove(player.id)}
                aria-label={`Remove ${player.name}`}
                className="ml-1 w-6 h-6 flex items-center justify-center text-fg/30 hover:text-red-500 transition-colors text-xl leading-none shrink-0"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function GenderBadge({ gender }: { gender: Gender }) {
  return (
    <span
      className={`inline-flex items-center leading-none text-xs px-2 py-1 rounded-full font-medium shrink-0 ${
        gender === 'female'
          ? 'bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300'
          : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
      }`}
    >
      {gender === 'female' ? 'F' : 'M'}
    </span>
  )
}

function PositionBadge({ position }: { position: Position }) {
  return (
    <span className="inline-flex items-center leading-none text-xs px-2 py-1 rounded-full bg-accent-subtle text-accent font-medium capitalize shrink-0">
      {position}
    </span>
  )
}
