import { useState, useEffect } from 'react'

const TICKET_TYPES = [
  { id: 'adhoc', label: 'Adhoc Work', icon: '⚡' },
  { id: 'planned', label: 'Planned Work', icon: '📋' },
  { id: 'deployment', label: 'Deployment', icon: '🚀' },
  { id: 'alert', label: 'Alert Tasks', icon: '🔔' },
]

function RankBadge({ rank }) {
  if (rank === 1) return <span style={{ fontSize: '1.2rem' }}>🥇</span>
  if (rank === 2) return <span style={{ fontSize: '1.2rem' }}>🥈</span>
  if (rank === 3) return <span style={{ fontSize: '1.2rem' }}>🥉</span>
  return <span className="mono" style={{ color: 'var(--text-muted)', minWidth: 24 }}>#{rank}</span>
}

export default function LeaderboardView() {
  const [type, setType] = useState('adhoc')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    fetch(`/api/leaderboard?ticket_type=${encodeURIComponent(type)}`)
      .then((r) => (r.ok ? r.json() : r.json().then((e) => Promise.reject(e))))
      .then(setData)
      .catch((e) => setError(e.message || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [type])

  if (loading) return <div className="loading">Loading leaderboard…</div>
  if (error) return <div className="error">Error: {error}</div>

  const typeInfo = TICKET_TYPES.find((t) => t.id === type) || TICKET_TYPES[0]
  const leaderboard = data?.leaderboard ?? []
  const totalClosed = data?.total_closed ?? 0

  return (
    <div className="leaderboard-view">
      <div className="stats-grid" style={{ marginBottom: '1.5rem' }}>
        <div className="stat-card">
          <div className="value">{totalClosed}</div>
          <div className="label">Total closed (last 30 days)</div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>Leaderboard</h2>
          <div style={{ display: 'flex', gap: 0, flexWrap: 'wrap' }}>
            {TICKET_TYPES.map((t) => (
              <button
                key={t.id}
                onClick={() => setType(t.id)}
                className={`tab ${type === t.id ? 'active' : ''}`}
                style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}
              >
                <span className="tab-icon">{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1rem', fontSize: '0.9rem' }}>
          Tickets closed in the last 30 days — {typeInfo.label}
        </p>

        {!leaderboard.length ? (
          <p style={{ color: 'var(--text-muted)' }}>No tickets closed in the last 30 days for this type.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 80 }}>Rank</th>
                <th>Assignee</th>
                <th style={{ width: 120, textAlign: 'right' }}>Closed</th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.map((row) => (
                <tr key={row.assignee}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <RankBadge rank={row.rank} />
                    </div>
                  </td>
                  <td>{row.assignee}</td>
                  <td style={{ textAlign: 'right' }} className="mono">
                    {row.closed_count}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
