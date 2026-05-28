import { useEffect, useState } from 'react'
import type { Player, Settings } from './types'
import { DEFAULT_SETTINGS } from './types'
import { loadPlayers, loadSettings, savePlayers, saveSettings } from './lib/storage'
import { generateLineups } from './lib/generateLineups'
import type { GenerateResult } from './lib/generateLineups'
import { RosterPanel } from './components/RosterPanel'
import { SettingsPanel } from './components/SettingsPanel'
import { LineupResults } from './components/LineupResults'
import { TestPanel } from './components/TestPanel'

type View = 'setup' | 'results'
type SetupTab = 'roster' | 'settings' | 'test'

export default function App() {
  const [players, setPlayers] = useState<Player[]>(() => loadPlayers())
  const [settings, setSettings] = useState<Settings>(() => loadSettings() ?? DEFAULT_SETTINGS)
  const [view, setView] = useState<View>('setup')
  const [activeTab, setActiveTab] = useState<SetupTab>('roster')
  const [result, setResult] = useState<GenerateResult | null>(null)

  useEffect(() => { savePlayers(players) }, [players])
  useEffect(() => { saveSettings(settings) }, [settings])

  function handleGenerate() {
    const r = generateLineups(players, settings)
    setResult(r)
    setView('results')
  }

  function handleRegenerate() {
    const r = generateLineups(players, settings)
    setResult(r)
  }

  if (view === 'results' && result) {
    return (
      <LineupResults
        result={result}
        players={players}
        settings={settings}
        onBack={() => setView('setup')}
        onRegenerate={handleRegenerate}
      />
    )
  }

  const canGenerate = players.length >= 2

  return (
    <div className="flex flex-col min-h-svh">
      {/* Header */}
      <header className="px-4 pt-5 pb-4 border-b border-divider shrink-0">
        <h1 className="text-fg-strong font-medium text-xl">🏐 Lineup Helper</h1>
        <p className="text-fg text-xs mt-1">
          Build your roster, then generate fair game lineups
        </p>
      </header>

      {/* Tab bar */}
      <div className="flex shrink-0 border-b border-divider">
        {(['roster', 'settings', 'test'] as SetupTab[]).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 py-3 text-sm font-medium capitalize transition-colors border-b-2 -mb-px ${
              activeTab === tab
                ? 'border-accent text-accent'
                : 'border-transparent text-fg hover:text-fg-strong'
            }`}
          >
            {tab === 'roster' ? `Roster (${players.length})` : tab === 'test' ? 'Test' : 'Settings'}
          </button>
        ))}
      </div>

      {/* Scrollable content — extra bottom padding clears the sticky button */}
      <div className={`flex-1 overflow-y-auto ${activeTab === 'test' ? '' : 'p-4 pb-28'}`}>
        {activeTab === 'roster' ? (
          <RosterPanel players={players} onChange={setPlayers} />
        ) : activeTab === 'test' ? (
          <TestPanel />
        ) : (
          <SettingsPanel settings={settings} onChange={setSettings} />
        )}
      </div>

      {/* Sticky generate button — hidden on Test tab */}
      {activeTab !== 'test' && (
        <div className="fixed bottom-0 inset-x-0 px-4 py-3 bg-canvas border-t border-divider">
          <div className="max-w-[480px] mx-auto">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={!canGenerate}
              className="w-full py-3 rounded-xl bg-accent text-white font-medium text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90 transition-opacity"
            >
              {canGenerate
                ? `Generate Lineups — ${players.length} players · ${settings.totalGames} games`
                : 'Add at least 2 players to continue'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
