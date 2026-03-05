import { useState, useEffect } from 'react'
import IssueLink from '../components/IssueLink'

function formatDate(iso) {
  if (!iso) return '—'
  try {
    const d = new Date(iso)
    return d.toLocaleString()
  } catch {
    return iso
  }
}

function formatAge(created) {
  if (!created) return '—'
  try {
    const createdDate = new Date(created)
    const now = new Date()
    const diffMs = now - createdDate
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
    if (diffDays === 0) return 'Today'
    if (diffDays === 1) return '1 day'
    if (diffDays <= 14) return `${diffDays} days`
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} week${Math.floor(diffDays / 7) > 1 ? 's' : ''}`
    if (diffDays < 365) return `${Math.floor(diffDays / 30)} month${Math.floor(diffDays / 30) > 1 ? 's' : ''}`
    return `${Math.floor(diffDays / 365)} year${Math.floor(diffDays / 365) > 1 ? 's' : ''}`
  } catch {
    return '—'
  }
}

function formatUpdateAge(iso) {
  if (!iso) return '—'
  try {
    const d = new Date(iso)
    const now = new Date()
    const diffMs = now - d
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
    const diffMins = Math.floor(diffMs / (1000 * 60))
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays === 0) return 'Today'
    if (diffDays === 1) return '1 day ago'
    if (diffDays <= 14) return `${diffDays} days ago`
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} week${Math.floor(diffDays / 7) > 1 ? 's' : ''} ago`
    if (diffDays < 365) return `${Math.floor(diffDays / 30)} month${Math.floor(diffDays / 30) > 1 ? 's' : ''} ago`
    return `${Math.floor(diffDays / 365)} year${Math.floor(diffDays / 365) > 1 ? 's' : ''} ago`
  } catch {
    return '—'
  }
}

export default function AlertView() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetch('/api/alert')
      .then((r) => (r.ok ? r.json() : r.json().then((e) => Promise.reject(e))))
      .then(setData)
      .catch((e) => setError(e.message || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="loading">Loading alert tasks…</div>
  if (error) return <div className="error">Error: {error}</div>
  if (!data) return null

  const { open_tickets, daily_created = {}, daily_closed = {} } = data

  const entries = Object.entries(daily_created).sort(([a], [b]) => a.localeCompare(b))
  const maxVal = Math.max(
    1,
    ...entries.map(([, v]) => v),
    ...Object.values(daily_closed),
  )
  const barMaxHeight = 40

  return (
    <div className="alert-view">
      <div className="stats-grid" style={{ alignItems: 'flex-start' }}>
        <div className="stat-card">
          <div className="value">{open_tickets?.length ?? 0}</div>
          <div className="label">Open Alert Tickets</div>
        </div>
        <div className="stat-card" style={{ flex: 4, minWidth: 560 }}>
          <div style={{ color: 'var(--text-muted)', marginBottom: '0.5rem', fontSize: '0.8rem' }}>
            Alert tickets created vs closed (last 14 days)
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: barMaxHeight + 40 }}>
            {entries.map(([date]) => {
              const created = daily_created[date] || 0
              const closed = daily_closed[date] || 0
              const [y, m, d] = date.split('-').map(Number)
              const dateObj = new Date(y, m - 1, d)
              const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6
              return (
                <div
                  key={date}
                  style={{
                    flex: 1,
                    minWidth: 16,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                  }}
                >
                  <div style={{ display: 'flex', gap: 2, alignItems: 'flex-end', height: barMaxHeight + 14 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1 }}>
                      {created > 0 && (
                        <span style={{ fontSize: '0.65rem', color: 'var(--accent-cyan)', marginBottom: 2 }}>{created}</span>
                      )}
                      <div
                        title={`${date} created: ${created}`}
                        style={{
                          width: 6,
                          height: created ? Math.max(2, (created / maxVal) * barMaxHeight) : 0,
                          backgroundColor: 'var(--accent-cyan)',
                          borderRadius: 1,
                        }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1 }}>
                      {closed > 0 && (
                        <span style={{ fontSize: '0.65rem', color: 'var(--accent-emerald)', marginBottom: 2 }}>{closed}</span>
                      )}
                      <div
                        title={`${date} closed: ${closed}`}
                        style={{
                          width: 6,
                          height: closed ? Math.max(2, (closed / maxVal) * barMaxHeight) : 0,
                          backgroundColor: 'var(--accent-emerald)',
                          borderRadius: 1,
                        }}
                      />
                    </div>
                  </div>
                  <span
                    style={{
                      marginTop: 2,
                      color: isWeekend ? 'var(--accent-rose)' : 'var(--text-muted)',
                      fontSize: '0.6rem',
                    }}
                  >
                    {date.slice(5)}
                  </span>
                </div>
              )
            })}
          </div>
          <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            <span><span style={{ color: 'var(--accent-cyan)' }}>■</span> Created ({Object.values(daily_created).reduce((a, b) => a + b, 0)})</span>
            <span><span style={{ color: 'var(--accent-emerald)' }}>■</span> Closed ({Object.values(daily_closed).reduce((a, b) => a + b, 0)})</span>
          </div>
        </div>
      </div>

      <div className="card">
        <h2>Alert Tickets (Open Status)</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1rem', fontSize: '0.9rem' }}>
          Last update, owner, reporter, and due date for each open alert ticket.
        </p>
        {!open_tickets?.length ? (
          <p style={{ color: 'var(--accent-emerald)' }}>No open alert tickets</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Summary</th>
                <th>Status</th>
                <th>Age</th>
                <th>Owner</th>
                <th>Reporter</th>
                <th>Due Date</th>
                <th>Last Update</th>
              </tr>
            </thead>
            <tbody>
              {open_tickets.map((t) => (
                <tr key={t.key}>
                  <td>
                    <IssueLink issueKey={t.key} jiraUrl={data?.jira_url}>{t.key}</IssueLink>
                  </td>
                  <td>{t.summary}</td>
                  <td><span className="badge badge-open">{t.status}</span></td>
                  <td><span className="mono">{formatAge(t.created)}</span></td>
                  <td>{t.assignee}</td>
                  <td>{t.reporter || '—'}</td>
                  <td className="mono">{t.duedate || '—'}</td>
                  <td className="mono" style={{ fontSize: '0.85rem' }}>
                    {t.last_update_link ? (
                      <a
                        href={t.last_update_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="link"
                        style={{ color: 'inherit', textDecoration: 'underline' }}
                      >
                        {formatUpdateAge(t.last_update)}
                      </a>
                    ) : (
                      formatUpdateAge(t.last_update)
                    )}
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
