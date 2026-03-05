import { useState } from 'react'
import AdhocView from './views/AdhocView'
import PlannedView from './views/PlannedView'
import DeploymentView from './views/DeploymentView'
import AlertView from './views/AlertView'
import LeaderboardView from './views/LeaderboardView'

const TABS = [
  { id: 'adhoc', label: 'Adhoc Work', icon: '⚡' },
  { id: 'planned', label: 'Planned Work', icon: '📋' },
  { id: 'deployment', label: 'Deployment', icon: '🚀' },
  { id: 'alert', label: 'Alert Tasks', icon: '🔔' },
  { id: 'leaderboard', label: 'Leaderboard', icon: '🏆' },
]

export default function App() {
  const [activeTab, setActiveTab] = useState('adhoc')

  return (
    <div className="app">
      <header className="header">
        <h1>Standup page</h1>
        <p>Adhoc • Planned • Deployment • Alerts</p>
      </header>

      <nav className="tabs">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            className={`tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            <span className="tab-icon">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </nav>

      <main className="content">
        {activeTab === 'adhoc' && <AdhocView />}
        {activeTab === 'planned' && <PlannedView />}
        {activeTab === 'deployment' && <DeploymentView />}
        {activeTab === 'alert' && <AlertView />}
        {activeTab === 'leaderboard' && <LeaderboardView />}
      </main>
    </div>
  )
}
