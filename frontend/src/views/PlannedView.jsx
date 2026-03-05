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

function formatAge(iso) {
  if (!iso) return '—'
  try {
    const createdDate = new Date(iso)
    const now = new Date()
    const diffMs = now - createdDate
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

function getDueDateHighlight(duedate) {
  if (!duedate) return null
  try {
    const due = new Date(duedate)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    due.setHours(0, 0, 0, 0)
    const diffDays = Math.floor((due - today) / (1000 * 60 * 60 * 24))
    if (diffDays < 0) return 'breached'
    if (diffDays < 7) return 'urgent'
    return null
  } catch {
    return null
  }
}

function isStale(iso) {
  if (!iso) return true
  try {
    const d = new Date(iso)
    const oneDayAgo = new Date()
    oneDayAgo.setDate(oneDayAgo.getDate() - 1)
    return d < oneDayAgo
  } catch {
    return true
  }
}

export default function PlannedView() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetch('/api/planned')
      .then((r) => (r.ok ? r.json() : r.json().then((e) => Promise.reject(e))))
      .then(setData)
      .catch((e) => setError(e.message || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="loading">Loading planned work…</div>
  if (error) return <div className="error">Error: {error}</div>
  if (!data) return null

  const { by_status } = data
  const statusOrder = ['blocked', 'in_progress', 'open', 'done']
  const statusLabels = {
    blocked: 'Blocked',
    in_progress: 'In Progress',
    open: 'Open',
    done: 'Completed',
  }
  const badgeClass = {
    blocked: 'badge-blocked',
    in_progress: 'badge-progress',
    open: 'badge-open',
    done: 'badge-done',
  }

  return (
    <div className="planned-view">
      {statusOrder.map((status) => {
        const tickets = (by_status || {})[status] || []
        return (
          <div key={status} className="card">
          <h2>
            {statusLabels[status]} ({tickets.length})
          </h2>
          {!tickets.length ? (
            <p style={{ color: 'var(--text-muted)' }}>No tickets</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Summary</th>
                  <th>Status</th>
                  <th>Owner</th>
                  {status === 'in_progress' && <th>Due Date</th>}
                  <th>Last Update (ticket or child)</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((t) => {
                  const dueStatus = status !== 'done' ? getDueDateHighlight(t.duedate) : null
                  const rowStyle = dueStatus === 'breached'
                    ? { backgroundColor: 'rgba(244, 63, 94, 0.2)' }
                    : dueStatus === 'urgent'
                      ? { backgroundColor: 'rgba(245, 158, 11, 0.2)' }
                      : undefined
                  return (
                  <tr key={t.key} style={rowStyle}>
                    <td>
                      <IssueLink issueKey={t.key} jiraUrl={data?.jira_url}>{t.key}</IssueLink>
                    </td>
                    <td>{t.summary}</td>
                    <td>
                      <span className={`badge ${badgeClass[status] || 'badge-open'}`}>
                        {t.status}
                      </span>
                    </td>
                    <td>{t.assignee || '—'}</td>
                    {status === 'in_progress' && <td className="mono">{t.duedate || '—'}</td>}
                    <td
                      className="mono"
                      style={{
                        fontSize: '0.85rem',
                        color: isStale(t.last_update) ? 'var(--accent-rose)' : undefined,
                        fontWeight: isStale(t.last_update) ? 600 : undefined,
                      }}
                    >
                      {t.last_update_link ? (
                        <a
                          href={t.last_update_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="link"
                          style={{ color: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}
                        >
                          {status === 'in_progress' ? formatAge(t.last_update) : formatDate(t.last_update)}
                        </a>
                      ) : (
                        status === 'in_progress' ? formatAge(t.last_update) : formatDate(t.last_update)
                      )}
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          </div>
        )
      })}
    </div>
  )
}
