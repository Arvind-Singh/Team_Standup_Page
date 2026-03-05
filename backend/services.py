"""Business logic for Jira tracker views."""
import logging
import re
from datetime import datetime, timedelta
from collections import defaultdict
from typing import Optional

from jira_client import JiraClient
from config import settings


def _jql_without_order_by(jql: str) -> str:
    """Remove ORDER BY clause (can cause 400 with Jira search/jql API)."""
    return re.sub(r"\s+ORDER\s+BY\s+.*$", "", jql, flags=re.I).strip()


def _jql_without_status(jql: str) -> str:
    """Remove status/resolution clauses so we can find closed/resolved tickets."""
    # Match status in (...) with nested parens (e.g. "Deployed(Prod Verification Pending)")
    status_in_pat = r"status\s+(?:not\s+)?in\s+\([^()]*(?:\([^()]*\)[^()]*)*\)"
    jql = re.sub(r"\s+AND\s+" + status_in_pat, "", jql, flags=re.I)
    jql = re.sub(status_in_pat + r"\s+AND\s+", "", jql, flags=re.I)
    # Remove " AND status = X" or "status = X AND"
    jql = re.sub(r"\s+AND\s+status\s*=\s*[\w\"']+", "", jql, flags=re.I)
    jql = re.sub(r"status\s*=\s*[\w\"']+\s+AND\s+", "", jql, flags=re.I)
    # Remove "resolution is EMPTY" (filter for open/unresolved only)
    jql = re.sub(r"\s+AND\s+resolution\s+is\s+EMPTY", "", jql, flags=re.I)
    jql = re.sub(r"resolution\s+is\s+EMPTY\s+AND\s+", "", jql, flags=re.I)
    # Remove ORDER BY (not needed for counting; can cause 400 with some Jira versions)
    jql = re.sub(r"\s+ORDER\s+BY\s+.*$", "", jql, flags=re.I)
    return re.sub(r"\s+", " ", jql).strip()


def _get_jql(filter_id: Optional[str], jql_fallback: Optional[str]) -> Optional[str]:
    """Resolve JQL from filter ID or fallback."""
    if filter_id:
        client = JiraClient()
        return client.get_filter_jql(filter_id)
    return jql_fallback


def _parse_issue(issue: dict) -> dict:
    """Parse raw Jira issue to flat structure."""
    fields = issue.get("fields", {})
    status = fields.get("status") or {}
    assignee = fields.get("assignee")
    assignee_name = "Unassigned"
    assignee_email = None
    assignee_account_id = None
    if assignee:
        assignee_name = assignee.get("displayName") or assignee.get("emailAddress") or "Unassigned"
        assignee_email = assignee.get("emailAddress")
        assignee_account_id = assignee.get("accountId")
    reporter = fields.get("reporter")
    reporter_name = None
    if reporter:
        reporter_name = reporter.get("displayName") or reporter.get("emailAddress")
    labels = fields.get("labels") or []
    priority = None
    if "devops_p0" in labels:
        priority = "P0"
    elif "devops_p1" in labels:
        priority = "P1"
    elif "devops_p2" in labels:
        priority = "P2"
    return {
        "key": issue.get("key"),
        "summary": fields.get("summary", ""),
        "priority": priority,
        "status": status.get("name", "Unknown") if status else "Unknown",
        "status_id": status.get("id") if status else None,
        "assignee": assignee_name,
        "assignee_email": assignee_email,
        "assignee_account_id": assignee_account_id,
        "reporter": reporter_name,
        "duedate": fields.get("duedate"),
        "updated": fields.get("updated"),
        "created": fields.get("created"),
        "issuetype": (fields.get("issuetype") or {}).get("name", ""),
        "parent_key": (fields.get("parent") or {}).get("key"),
    }


def get_adhoc_data() -> dict:
    """Adhoc work: unassigned tickets, assigned tickets with due dates, count per owner."""
    jql = _get_jql(settings.adhoc_filter_id, settings.adhoc_jql)
    if not jql:
        return {"error": "No adhoc filter or JQL configured"}

    client = JiraClient()
    issues = client.search_issues(jql)
    parsed = [_parse_issue(i) for i in issues]

    unassigned = [t for t in parsed if t["assignee"] == "Unassigned"]
    assigned = [t for t in parsed if t["assignee"] != "Unassigned"]

    owner_counts = defaultdict(int)
    for t in assigned:
        owner_counts[t["assignee"]] += 1

    return {
        "unassigned": unassigned,
        "assigned": assigned,
        "owner_counts": dict(owner_counts),
        "total": len(parsed),
    }


def get_owner_closed_stats(account_id: str) -> dict:
    """Tickets closed per day for last 14 days for given assignee (by accountId)."""
    if not account_id:
        return {"error": "account_id required", "daily_counts": {}}
    jql = f"assignee = \"{account_id}\" AND resolutiondate >= -14d AND resolution is not EMPTY"
    client = JiraClient()
    issues = client.search_issues(jql, fields=["resolutiondate"], max_results=500, expand="")
    daily = {}
    for i in range(14):
        d = (datetime.now() - timedelta(days=13 - i)).strftime("%Y-%m-%d")
        daily[d] = 0
    for issue in issues:
        fields = issue.get("fields") or {}
        rdate = fields.get("resolutiondate") or fields.get("resolutionDate")
        if rdate:
            day = rdate[:10]
            daily[day] = daily.get(day, 0) + 1
    return {"daily_counts": daily}


def get_planned_data() -> dict:
    """Planned work: tickets by status (open, in progress, done, blocked) + last update info."""
    jql = _get_jql(settings.planned_filter_id, settings.planned_jql)
    if not jql:
        return {"error": "No planned filter or JQL configured"}

    client = JiraClient()
    issues = client.search_issues(jql)
    parsed = [_parse_issue(i) for i in issues]

    # Map status names to categories (Jira status names vary by instance)
    status_map = {
        "open": ["Open", "To Do", "Backlog", "New"],
        "in_progress": ["In Progress", "In Development", "Development"],
        "done": ["Done", "Closed", "Resolved"],
        "blocked": ["Blocked", "On Hold"],
    }

    by_status = {
        "open": [],
        "in_progress": [],
        "done": [],
        "blocked": [],
    }

    for t in parsed:
        s = t["status"]
        placed = False
        for cat, names in status_map.items():
            if s in names:
                by_status[cat].append(t)
                placed = True
                break
        if not placed:
            by_status["open"].append(t)

    # Compute last update (ticket or child) - only fetch subtasks when parent has them
    raw_by_key = {i["key"]: i for i in issues}
    for t in parsed:
        last_updated = t.get("updated") or t.get("created") or ""
        last_update_source_key = t["key"]
        raw = raw_by_key.get(t["key"], {})
        subtasks = raw.get("fields", {}).get("subtasks", [])
        if t["key"] and subtasks:
            try:
                subs = client.get_subtasks(t["key"])
                for sub in subs:
                    f = sub.get("fields", {})
                    u = f.get("updated") or f.get("created")
                    if u and (not last_updated or u > last_updated):
                        last_updated = u
                        last_update_source_key = sub.get("key")
            except Exception:
                pass
        t["last_update"] = last_updated
        t["last_update_source_key"] = last_update_source_key

    # Build comment links (click timestamp -> go to that comment)
    jira_base = settings.jira_url.rstrip("/")
    for t in parsed:
        t["last_update_link"] = None
        if not t.get("last_update") or not t.get("last_update_source_key"):
            continue
        comments = client.get_comments(t["last_update_source_key"])
        if not comments:
            continue
        last_ts = t["last_update"]
        best = None
        for c in comments:
            ts = c.get("updated") or c.get("created") or ""
            if ts and ts <= last_ts and (not best or ts > (best.get("updated") or best.get("created") or "")):
                best = c
        if not best:
            best = max(comments, key=lambda c: c.get("updated") or c.get("created") or "")
        key = t["last_update_source_key"]
        if best and best.get("id"):
            cid = best["id"]
            t["last_update_link"] = (
                f"{jira_base}/browse/{key}"
                f"?focusedCommentId={cid}"
                f"&page=com.atlassian.jira.plugin.system.issuetabpanels:comment-tabpanel"
                f"#comment-{cid}"
            )
        else:
            t["last_update_link"] = (
                f"{jira_base}/browse/{key}"
                f"?page=com.atlassian.jira.plugin.system.issuetabpanels:changelog-panel"
            )

    return {
        "by_status": by_status,
        "all": parsed,
    }


def get_deployment_data() -> dict:
    """Deployment: completed tickets + deployed (not Done, deployment date in last 14 days)."""
    jql = _get_jql(settings.deployment_filter_id, settings.deployment_jql)
    if not jql:
        return {"error": "No deployment filter or JQL configured"}

    client = JiraClient()
    fields = None
    if settings.deployment_date_field:
        default = ["summary", "status", "assignee", "reporter", "labels", "duedate", "updated", "created", "issuetype", "parent", "subtasks"]
        fields = default + [settings.deployment_date_field]
    issues = client.search_issues(jql, fields=fields)
    parsed = [_parse_issue(i) for i in issues]

    done_statuses = ["Done", "Closed", "Resolved"]
    completed = [t for t in parsed if t["status"] in done_statuses]

    # Deployed (Last 2 Weeks): not Done, deployment date within last 14 days
    # Uses custom deployment_date_field if set, else 'updated'
    cutoff = (datetime.now() - timedelta(days=14)).isoformat()
    deployed_last_2_weeks = []
    for i, t in zip(issues, parsed):
        if t["status"] in done_statuses:
            continue
        deployment_date = None
        if settings.deployment_date_field:
            deployment_date = (i.get("fields") or {}).get(settings.deployment_date_field)
        if not deployment_date:
            deployment_date = t.get("updated") or t.get("created")
        deployment_date = deployment_date or ""
        # When custom field is configured but empty on ticket, skip (don't use updated as proxy)
        if settings.deployment_date_field and not (i.get("fields") or {}).get(settings.deployment_date_field):
            continue
        if deployment_date and deployment_date >= cutoff:
            t["deployment_date"] = deployment_date
            deployed_last_2_weeks.append(t)

    return {
        "completed": completed,
        "deployed_last_2_weeks": deployed_last_2_weeks,
        "stale_not_closed": deployed_last_2_weeks,  # backward compat
        "total": len(parsed),
    }


def get_alert_data() -> dict:
    """Alert tasks: open status tickets. Last update = timestamp of latest comment."""
    jql = _get_jql(settings.alert_filter_id, settings.alert_jql)
    if not jql:
        return {"error": "No alert filter or JQL configured"}

    client = JiraClient()
    issues = client.search_issues(jql)
    parsed = [_parse_issue(i) for i in issues]

    open_statuses = ["Open", "To Do", "Backlog", "New", "In Progress", "Blocked"]
    open_tickets = [t for t in parsed if t["status"] in open_statuses]

    jira_base = settings.jira_url.rstrip("/")

    for t in open_tickets:
        t["last_update"] = None
        t["last_update_link"] = None
        comments = client.get_comments(t["key"])
        if comments:
            latest = max(
                comments,
                key=lambda c: c.get("updated") or c.get("created") or "",
            )
            ts = latest.get("updated") or latest.get("created")
            if ts:
                t["last_update"] = ts
                cid = latest.get("id")
                if cid:
                    t["last_update_link"] = (
                        f"{jira_base}/browse/{t['key']}"
                        f"?focusedCommentId={cid}"
                        f"&page=com.atlassian.jira.plugin.system.issuetabpanels:comment-tabpanel"
                        f"#comment-{cid}"
                    )

    # Histogram: alert tickets created and closed per day (last 14 days)
    daily_created = {}
    daily_closed = {}
    for i in range(14):
        d = (datetime.now() - timedelta(days=13 - i)).strftime("%Y-%m-%d")
        daily_created[d] = 0
        daily_closed[d] = 0

    base_jql = _get_jql(settings.alert_filter_id, settings.alert_jql)
    if base_jql:
        created_jql = f"({_jql_without_order_by(base_jql)}) AND created >= -14d"
        # Use JQL without status so we find resolved/closed tickets (filter often has "status in (Open, ...)")
        closed_base = _jql_without_status(base_jql)
        closed_jql = f"({closed_base}) AND resolutiondate >= -14d AND resolution is not EMPTY" if closed_base else ""
        try:
            created_issues = client.search_issues(created_jql, fields=["created"], max_results=500, expand="")
            for issue in created_issues:
                ts = (issue.get("fields") or {}).get("created")
                if ts:
                    day = ts[:10]
                    daily_created[day] = daily_created.get(day, 0) + 1
        except Exception as e:
            logging.getLogger(__name__).warning("Alert histogram created query failed: %s", e)
        if closed_jql:
            try:
                closed_issues = client.search_issues(closed_jql, fields=["resolutiondate"], max_results=500, expand="")
                for issue in closed_issues:
                    f = issue.get("fields") or {}
                    ts = f.get("resolutiondate") or f.get("resolutionDate")
                    if ts:
                        day = ts[:10]
                        daily_closed[day] = daily_closed.get(day, 0) + 1
            except Exception as e:
                logging.getLogger(__name__).warning("Alert histogram closed query failed: %s", e)

    return {
        "open_tickets": open_tickets,
        "total": len(open_tickets),
        "daily_created": daily_created,
        "daily_closed": daily_closed,
    }


def _jql_without_deployment_date(jql: str) -> str:
    """Remove Deployment Date restriction (for leaderboard: we want all closed, not just recently deployed)."""
    jql = re.sub(r'\s+AND\s+"Deployment Date\[Date\]"\s*>=\s*-\d+d', "", jql, flags=re.I)
    jql = re.sub(r'"Deployment Date\[Date\]"\s*>=\s*-\d+d\s+AND\s+', "", jql, flags=re.I)
    return re.sub(r"\s+", " ", jql).strip()


def get_leaderboard_data(ticket_type: str) -> dict:
    """Leaderboard: tickets closed in last 30 days by assignee, ranked by count."""
    type_to_filter = {
        "adhoc": (settings.adhoc_filter_id, settings.adhoc_jql),
        "planned": (settings.planned_filter_id, settings.planned_jql),
        "deployment": (settings.deployment_filter_id, settings.deployment_jql),
        "alert": (settings.alert_filter_id, settings.alert_jql),
    }
    if ticket_type not in type_to_filter:
        return {"error": f"Unknown ticket type: {ticket_type}", "leaderboard": []}

    filter_id, jql_fallback = type_to_filter[ticket_type]
    base_jql = _get_jql(filter_id, jql_fallback)
    if not base_jql:
        return {"error": f"No filter or JQL configured for {ticket_type}", "leaderboard": []}

    closed_base = _jql_without_status(base_jql)
    if ticket_type == "deployment":
        closed_base = _jql_without_deployment_date(closed_base)
    if not closed_base:
        return {"error": f"Could not build closed query for {ticket_type}", "leaderboard": []}

    client = JiraClient()

    # Deployment tickets often use status=Done without resolutiondate; use status + updated instead
    if ticket_type == "deployment":
        closed_jql = f'({closed_base}) AND status in (Done, Closed, Resolved) AND updated >= -30d'
    else:
        closed_jql = f"({closed_base}) AND resolutiondate >= -30d AND resolution is not EMPTY"

    try:
        issues = client.search_issues(
            closed_jql,
            fields=["assignee", "resolutiondate"],
            max_results=1000,
            expand="",
        )
    except Exception as e:
        logging.getLogger(__name__).warning("Leaderboard query failed for %s: %s", ticket_type, e)
        return {"error": str(e), "leaderboard": []}

    counts = defaultdict(int)
    for issue in issues:
        assignee = issue.get("fields", {}).get("assignee")
        name = "Unassigned"
        if assignee:
            name = assignee.get("displayName") or assignee.get("emailAddress") or "Unassigned"
        counts[name] += 1

    # Sort by count desc, then by name
    leaderboard = [
        {"rank": i + 1, "assignee": name, "closed_count": count}
        for i, (name, count) in enumerate(
            sorted(counts.items(), key=lambda x: (-x[1], x[0]))
        )
    ]

    return {
        "ticket_type": ticket_type,
        "period": "last_30_days",
        "leaderboard": leaderboard,
        "total_closed": sum(counts.values()),
    }
