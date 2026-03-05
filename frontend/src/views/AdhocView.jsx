import React, { useState, useEffect } from 'react'
import IssueLink from '../components/IssueLink'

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

function getDueDateStatus(duedate) {
  if (!duedate) return null
  try {
    const due = new Date(duedate)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    due.setHours(0, 0, 0, 0)
    const diffDays = Math.floor((due - today) / (1000 * 60 * 60 * 24))
    if (diffDays < 0) return 'breached'
    if (diffDays <= 1) return 'urgent'
    return null
  } catch {
    return null
  }
}

function sortTicketsByPriorityAndDueDate(tickets) {
  if (!tickets?.length) return []
  const priorityOrder = { P0: 0, P1: 1, P2: 2 }
  return [...tickets].sort((a, b) => {
    const pa = priorityOrder[a.priority] ?? 99
    const pb = priorityOrder[b.priority] ?? 99
    if (pa !== pb) return pa - pb
    const da = a.duedate ? new Date(a.duedate).getTime() : Infinity
    const db = b.duedate ? new Date(b.duedate).getTime() : Infinity
    return da - db
  })
}

function getOldestTicket(tickets) {
  if (!tickets?.length) return null
  return tickets.reduce((oldest, t) => {
    if (!oldest) return t
    const tCreated = t.created ? new Date(t.created).getTime() : Infinity
    const oldestCreated = oldest.created ? new Date(oldest.created).getTime() : Infinity
    return tCreated < oldestCreated ? t : oldest
  }, null)
}

function ClosedHistogram({ accountId }) {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!accountId) return
    setLoading(true)
    fetch(`/api/adhoc/owner-closed-stats?account_id=${encodeURIComponent(accountId)}`)
      .then((r) => (r.ok ? r.json() : r.json().then((e) => Promise.reject(e))))
      .then(setStats)
      .catch(() => setStats({ daily_counts: {} }))
      .finally(() => setLoading(false))
  }, [accountId])

  if (loading) return <div style={{ padding: '0.5rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>Loading…</div>
  if (!stats?.daily_counts) return null

  const entries = Object.entries(stats.daily_counts).sort(([a], [b]) => a.localeCompare(b))
  const max = Math.max(1, ...entries.map(([, v]) => v))
  const barMaxHeight = 48

  return (
    <div style={{ padding: '0.75rem 1rem', fontSize: '0.8rem' }}>
      <div style={{ color: 'var(--text-muted)', marginBottom: '0.5rem' }}>Tickets closed (last 14 days)</div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: barMaxHeight + 36 }}>
        {entries.map(([date, count]) => {
          const barHeight = count ? Math.max(4, (count / max) * barMaxHeight) : 0
          const [y, m, d] = (date || '').split('-').map(Number)
          const dateObj = new Date(y, (m || 1) - 1, d || 1)
          const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6
          return (
            <div
              key={date}
              style={{
                flex: 1,
                minWidth: 14,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
              }}
            >
              {count > 0 ? (
                <div
                  style={{
                    width: '100%',
                    height: barHeight,
                    backgroundColor: isWeekend ? 'var(--accent-rose)' : 'var(--accent-cyan)',
                    borderRadius: 2,
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'center',
                    paddingBottom: 2,
                  }}
                >
                  <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--bg-dark)' }}>{count}</span>
                </div>
              ) : null}
              {(count > 0 || isWeekend) && (
                <span
                  style={{
                    marginTop: '0.25rem',
                    color: isWeekend ? 'var(--accent-rose)' : 'var(--text-muted)',
                    fontSize: '0.7rem',
                  }}
                >
                  {date}
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function AdhocView() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [expandedOwner, setExpandedOwner] = useState(null)

  useEffect(() => {
    fetch('/api/adhoc')
      .then((r) => (r.ok ? r.json() : r.json().then((e) => Promise.reject(e))))
      .then(setData)
      .catch((e) => setError(e.message || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="loading">Loading adhoc data…</div>
  if (error) return <div className="error">Error: {error}</div>
  if (!data) return null

  const { unassigned, assigned } = data

  const PRIORITY_ORDER = ['P0', 'P1', 'P2']

  const ticketsByOwner = (assigned || [])
    .filter((t) => t.priority)
    .reduce((acc, t) => {
      const owner = t.assignee || 'Unassigned'
      if (!acc[owner]) acc[owner] = []
      acc[owner].push(t)
      return acc
    }, {})

  const assignedByOwner = (assigned || []).reduce((acc, t) => {
    const owner = t.assignee || 'Unassigned'
    if (!acc[owner]) acc[owner] = []
    acc[owner].push(t)
    return acc
  }, {})

  function groupByPriority(tickets) {
    const groups = { P0: [], P1: [], P2: [] }
    tickets.forEach((t) => {
      if (t.priority && groups[t.priority]) groups[t.priority].push(t)
    })
    return groups
  }

  return (
    <div className="adhoc-view">
      <div className="stats-grid">
        <div className="stat-card">
          <div className="value">{unassigned?.length ?? 0}</div>
          <div className="label">Unassigned</div>
        </div>
        <div className="stat-card">
          <div className="value">{assigned?.length ?? 0}</div>
          <div className="label">Assigned</div>
        </div>
        <div className="stat-card">
          <div className="value">{data.total ?? 0}</div>
          <div className="label">Total</div>
        </div>
      </div>

      <div className="card">
        <h2>Tickets per Owner</h2>
        {Object.keys(ticketsByOwner).length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No assigned tickets with priority (P0/P1/P2)</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Owner</th>
                <th>Tickets</th>
                <th>Oldest Age</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(ticketsByOwner).map(([owner, tickets]) => {
                const oldest = getOldestTicket(tickets)
                const byPriority = groupByPriority(tickets)
                const accountId = tickets[0]?.assignee_account_id
                const isExpanded = expandedOwner === owner
                return (
                  <React.Fragment key={owner}>
                    <tr>
                      <td>
                        <button
                          type="button"
                          onClick={() => setExpandedOwner(isExpanded ? null : owner)}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            padding: 0,
                            font: 'inherit',
                            color: 'inherit',
                            textDecoration: 'underline',
                          }}
                        >
                          <strong>{owner} ({tickets.length})</strong>
                        </button>
                      </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {PRIORITY_ORDER.map((p) => {
                          const list = byPriority[p]
                          if (!list?.length) return null
                          const sorted = sortTicketsByPriorityAndDueDate(list)
                          return (
                            <div key={p}>
                              <span className={`badge badge-priority-${p.toLowerCase()}`} style={{ marginRight: '0.5rem' }}>
                                {p}
                              </span>
                              {sorted.map((t, i) => (
                                <span key={t.key}>
                                  {i > 0 && ', '}
                                  <IssueLink issueKey={t.key} jiraUrl={data?.jira_url}>{t.key}</IssueLink>
                                </span>
                              ))}
                            </div>
                          )
                        })}
                      </div>
                    </td>
                    <td><span className="mono">{formatAge(oldest?.created)}</span></td>
                  </tr>
                  {isExpanded && (
                    <tr>
                      <td colSpan={3} style={{ padding: 0, verticalAlign: 'top', borderBottom: '1px solid var(--border)' }}>
                        <div style={{ padding: '1rem' }}>
                          <table className="table" style={{ marginBottom: '1rem' }}>
                            <thead>
                              <tr>
                                <th>Ticket</th>
                                <th>Priority</th>
                                <th>Age</th>
                                <th>Due Date</th>
                              </tr>
                            </thead>
                            <tbody>
                              {sortTicketsByPriorityAndDueDate(tickets).map((t) => {
                                const status = getDueDateStatus(t.duedate)
                                const rowStyle = status === 'breached'
                                  ? { backgroundColor: 'rgba(244, 63, 94, 0.2)' }
                                  : status === 'urgent'
                                    ? { backgroundColor: 'rgba(245, 158, 11, 0.2)' }
                                    : undefined
                                return (
                                  <tr key={t.key} style={rowStyle}>
                                    <td>
                                      <IssueLink issueKey={t.key} jiraUrl={data?.jira_url}>{t.key}</IssueLink>
                                      {' — '}
                                      {t.summary}
                                    </td>
                                    <td>
                                      <span className={`badge ${t.priority ? `badge-priority-${t.priority.toLowerCase()}` : 'badge-priority-other'}`}>
                                        {t.priority || '—'}
                                      </span>
                                    </td>
                                    <td><span className="mono">{formatAge(t.created)}</span></td>
                                    <td className="mono">{t.duedate || '—'}</td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                          {accountId && <ClosedHistogram accountId={accountId} />}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h2>New Tickets (Unassigned)</h2>
        {!unassigned?.length ? (
          <p style={{ color: 'var(--text-muted)' }}>No unassigned tickets</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Summary</th>
                <th>Age</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {unassigned.map((t) => (
                <tr key={t.key}>
                  <td>
                    <IssueLink issueKey={t.key} jiraUrl={data?.jira_url}>{t.key}</IssueLink>
                  </td>
                  <td>{t.summary}</td>
                  <td><span className="mono">{formatAge(t.created)}</span></td>
                  <td><span className="badge badge-unassigned">{t.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h2>Assigned Tickets (with Due Date)</h2>
        {!assigned?.length ? (
          <p style={{ color: 'var(--text-muted)' }}>No assigned tickets</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Summary</th>
                <th>Priority</th>
                <th>Age</th>
                <th>Owner</th>
                <th>Due Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(assignedByOwner).map(([owner, tickets]) => (
                <React.Fragment key={owner}>
                  <tr style={{ backgroundColor: 'var(--bg-hover)' }}>
                    <td colSpan={7} style={{ fontWeight: 600, paddingTop: '0.75rem', paddingBottom: '0.25rem' }}>
                      {owner} ({tickets.length})
                    </td>
                  </tr>
                  {tickets.map((t) => (
                    <tr key={t.key}>
                      <td>
                        <IssueLink issueKey={t.key} jiraUrl={data?.jira_url}>{t.key}</IssueLink>
                      </td>
                      <td>{t.summary}</td>
                      <td>
                        <span className={`badge ${t.priority ? `badge-priority-${t.priority.toLowerCase()}` : 'badge-priority-other'}`}>
                          {t.priority || '—'}
                        </span>
                      </td>
                      <td><span className="mono">{formatAge(t.created)}</span></td>
                      <td>{t.assignee}</td>
                      <td className="mono">{t.duedate || '—'}</td>
                      <td><span className="badge badge-progress">{t.status}</span></td>
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
