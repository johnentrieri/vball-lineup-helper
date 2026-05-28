import type { Settings } from '../types'

interface Props {
  settings: Settings
  onChange: (settings: Settings) => void
}

interface ToggleProps {
  label: string
  description: string
  checked: boolean
  onChange: (v: boolean) => void
}

function Toggle({ label, description, checked, onChange }: ToggleProps) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="flex-1 min-w-0">
        <p className="text-fg-strong text-sm font-medium">{label}</p>
        <p className="text-fg text-xs mt-0.5 leading-relaxed">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`shrink-0 w-11 h-6 rounded-full transition-colors ${
          checked ? 'bg-accent' : 'bg-divider'
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform mt-0.5 ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  )
}

interface StepperProps {
  label: string
  description: string
  value: number
  min: number
  max: number
  onChange: (v: number) => void
}

function Stepper({ label, description, value, min, max, onChange }: StepperProps) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="flex-1 min-w-0">
        <p className="text-fg-strong text-sm font-medium">{label}</p>
        <p className="text-fg text-xs mt-0.5 leading-relaxed">{description}</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          className="w-9 h-9 rounded-lg border border-divider flex items-center justify-center text-fg-strong text-lg hover:bg-accent-subtle transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          aria-label={`Decrease ${label}`}
        >
          −
        </button>
        <span className="w-8 text-center text-fg-strong font-medium tabular-nums text-base">
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          className="w-9 h-9 rounded-lg border border-divider flex items-center justify-center text-fg-strong text-lg hover:bg-accent-subtle transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          aria-label={`Increase ${label}`}
        >
          +
        </button>
      </div>
    </div>
  )
}

export function SettingsPanel({ settings, onChange }: Props) {
  function update(key: keyof Settings, value: number) {
    onChange({ ...settings, [key]: value })
  }

  return (
    <div className="border border-divider rounded-xl divide-y divide-divider px-4">
      <Stepper
        label="Total Games"
        description="How many games to generate lineups for"
        value={settings.totalGames}
        min={1}
        max={20}
        onChange={v => update('totalGames', v)}
      />
      <Stepper
        label="Min Females on Court"
        description="League minimum number of female players per lineup"
        value={settings.minFemales}
        min={0}
        max={6}
        onChange={v => update('minFemales', v)}
      />
      <Stepper
        label="Max Team Size Per Game"
        description="Court is always 6. Set to 7 or 8 to allow in-game rotation — extras sub in when you win serve back."
        value={settings.maxLineupSize}
        min={6}
        max={8}
        onChange={v => update('maxLineupSize', v)}
      />
      <Toggle
        label="Avoid uneven rotations"
        description="When 3+ females attend, they play every game and are spread evenly through the rotation order — no male gets stuck sitting extra consecutive turns."
        checked={settings.avoidUnevenRotations}
        onChange={v => onChange({ ...settings, avoidUnevenRotations: v })}
      />
    </div>
  )
}
