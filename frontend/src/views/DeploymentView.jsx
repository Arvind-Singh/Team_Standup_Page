import React, { useState, useEffect } from 'react'
import IssueLink from '../components/IssueLink'

export default function DeploymentView() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetch('/api/deployment')
      .then((r) => (r.ok ? r.json() : r.json().then((e) => Promise.reject(e))))
      .then(setData)
      .catch((e) => setError(e.message || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="loading">Loading deployment data…</div>
  if (error) return <div className="error">Error: {error}</div>
  if (!data) return null

  const { completed, deployed_last_2_weeks = [], stale_not_closed } = data
  const deployed = deployed_last_2_weeks.length ? deployed_last_2_weeks : (stale_not_closed || [])

  const getDeploymentDateKey = (t) => {
    const d = t.deployment_date || t.updated || ''
    return d ? d.slice(0, 10) : '—'
  }
  const byDate = deployed.reduce((acc, t) => {
    const key = getDeploymentDateKey(t)
    if (!acc[key]) acc[key] = []
    acc[key].push(t)
    return acc
  }, {})
  const sortedDates = Object.keys(byDate).sort((a, b) => (a === '—' ? 1 : b === '—' ? -1 : b.localeCompare(a)))

  return (
    <div className="deployment-view">
      <div className="stats-grid">
        <div className="stat-card">
          <div className="value">{completed?.length ?? 0}</div>
          <div className="label">Completed</div>
        </div>
        <div className="stat-card">
          <div className="value">{deployed?.length ?? 0}</div>
          <div className="label">Deployment to be done</div>
        </div>
      </div>

      <div className="card">
        <h2>Deployment to be done</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1rem', fontSize: '0.9rem' }}>
          Tickets not in Done status where deployment date is within the last 14 days.
        </p>
        {!deployed?.length ? (
          <p style={{ color: 'var(--text-muted)' }}>No deployment tickets in this window.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Deployment Date</th>
                <th>Key</th>
                <th>Summary</th>
                <th>Status</th>
                <th>Owner</th>
                <th>Reporter</th>
              </tr>
            </thead>
            <tbody>
              {sortedDates.map((dateKey) => (
                <React.Fragment key={dateKey}>
                  {byDate[dateKey].map((t, i) => (
                    <tr key={t.key}>
                      {i === 0 ? (
                        <td rowSpan={byDate[dateKey].length} className="mono" style={{ verticalAlign: 'top', fontWeight: 600 }}>
                          {dateKey === '—' ? '—' : new Date(dateKey + 'T12:00:00').toLocaleDateString()}
                        </td>
                      ) : null}
                      <td>
                        <IssueLink issueKey={t.key} jiraUrl={data?.jira_url}>{t.key}</IssueLink>
                      </td>
                      <td>{t.summary}</td>
                      <td><span className="badge badge-progress">{t.status}</span></td>
                      <td>{t.assignee}</td>
                      <td>{t.reporter || '—'}</td>
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h2>Recently Completed Deployments</h2>
        {!completed?.length ? (
          <p style={{ color: 'var(--text-muted)' }}>No completed deployments</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Summary</th>
                <th>Status</th>
                <th>Owner</th>
              </tr>
            </thead>
            <tbody>
              {completed.slice(0, 20).map((t) => (
                <tr key={t.key}>
                  <td>
                    <IssueLink issueKey={t.key} jiraUrl={data?.jira_url}>{t.key}</IssueLink>
                  </td>
                  <td>{t.summary}</td>
                  <td><span className="badge badge-done">{t.status}</span></td>
                  <td>{t.assignee}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {completed?.length > 20 && (
          <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>
            Showing 20 of {completed.length} completed
          </p>
        )}
      </div>
    </div>
  )
}
