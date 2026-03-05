export default function IssueLink({ issueKey, jiraUrl, children }) {
  const href = jiraUrl ? `${jiraUrl}/browse/${issueKey}` : '#'
  return (
    <a href={href} className="link mono" target="_blank" rel="noopener noreferrer">
      {children ?? issueKey}
    </a>
  )
}
