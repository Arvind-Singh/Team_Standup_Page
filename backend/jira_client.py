"""Jira API client for fetching issues and filter data."""
import re
from typing import Any, Optional, List, Dict
import httpx
from config import settings


class JiraClient:
    """Client for Jira REST API v3."""

    def __init__(self):
        self.base_url = settings.jira_url.rstrip("/")
        self.auth = (settings.jira_email, settings.jira_api_token)
        self.headers = {"Accept": "application/json", "Content-Type": "application/json"}

    def _get(self, path: str, params: Optional[Dict] = None) -> dict:
        """Make GET request to Jira API."""
        url = f"{self.base_url}{path}"
        with httpx.Client(timeout=30.0) as client:
            response = client.get(
                url,
                auth=self.auth,
                headers=self.headers,
                params=params or {},
            )
            response.raise_for_status()
            return response.json()

    def _post(self, path: str, json: dict) -> dict:
        """Make POST request to Jira API."""
        url = f"{self.base_url}{path}"
        with httpx.Client(timeout=30.0) as client:
            response = client.post(
                url,
                auth=self.auth,
                headers=self.headers,
                json=json,
            )
            response.raise_for_status()
            return response.json()

    def get_filter_jql(self, filter_id: str) -> str:
        """Get JQL query from a saved filter. Accepts numeric ID or full URL."""
        # Extract numeric ID if full URL was passed (e.g. .../issues/?filter=11334)
        match = re.search(r"filter=(\d+)", filter_id)
        if match:
            filter_id = match.group(1)
        else:
            filter_id = str(filter_id).strip()
        data = self._get(f"/rest/api/3/filter/{filter_id}")
        return data.get("jql", "")

    def search_issues(
        self,
        jql: str,
        fields: Optional[List[str]] = None,
        max_results: int = 100,
        expand: str = "changelog",
    ) -> List[dict]:
        """Search issues using JQL. Uses /rest/api/3/search/jql (legacy /search returns 410 Gone)."""
        all_issues = []
        next_page_token = None

        default_fields = [
            "summary",
            "status",
            "assignee",
            "reporter",
            "labels",
            "duedate",
            "updated",
            "created",
            "issuetype",
            "parent",
            "subtasks",
        ]

        fields = fields or default_fields
        page_size = min(max_results, 100)

        while True:
            params = {
                "jql": jql,
                "maxResults": page_size,
                "fields": ",".join(fields),
            }
            if expand:
                params["expand"] = expand
            if next_page_token:
                params["nextPageToken"] = next_page_token

            data = self._get("/rest/api/3/search/jql", params=params)
            issues = data.get("issues", [])
            all_issues.extend(issues)

            next_page_token = data.get("nextPageToken")
            if not next_page_token or not issues:
                break
            if len(all_issues) >= max_results:
                break

        return all_issues


    def get_issue(self, issue_key: str, expand: str = "changelog") -> dict:
        """Get single issue with changelog."""
        params = {"expand": expand}
        return self._get(f"/rest/api/3/issue/{issue_key}", params=params)

    def get_subtasks(self, parent_key: str) -> List[dict]:
        """Get sub-tasks for a parent issue."""
        jql = f'parent = "{parent_key}"'
        return self.search_issues(jql, expand="")

    def get_comments(self, issue_key: str) -> List[dict]:
        """Get all comments for an issue (paginated)."""
        try:
            all_comments = []
            start_at = 0
            while True:
                data = self._get(
                    f"/rest/api/3/issue/{issue_key}/comment",
                    params={"startAt": start_at, "maxResults": 100},
                )
                comments = data.get("comments", [])
                all_comments.extend(comments)
                total = data.get("total", 0)
                if start_at + len(comments) >= total or not comments:
                    break
                start_at += len(comments)
            return all_comments
        except Exception:
            return []
