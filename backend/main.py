"""FastAPI application for Jira Tracker."""
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from services import (
    get_adhoc_data,
    get_planned_data,
    get_deployment_data,
    get_alert_data,
    get_owner_closed_stats,
    get_leaderboard_data,
)

app = FastAPI(
    title="Jira Tracker",
    description="Track adhoc, planned, deployment, and alert tasks from Jira",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _with_jira_url(data: dict) -> dict:
    from config import settings
    return {**data, "jira_url": settings.jira_url.rstrip("/")}


@app.get("/api/adhoc")
def adhoc():
    """Adhoc work: unassigned, assigned with due dates, count per owner."""
    data = get_adhoc_data()
    if "error" in data:
        raise HTTPException(status_code=500, detail=data["error"])
    return _with_jira_url(data)


@app.get("/api/adhoc/owner-closed-stats")
def owner_closed_stats(account_id: str = ""):
    """Tickets closed per day for last 14 days for an assignee."""
    data = get_owner_closed_stats(account_id)
    if "error" in data and not data.get("daily_counts"):
        raise HTTPException(status_code=400, detail=data["error"])
    return data


@app.get("/api/planned")
def planned():
    """Planned work: tickets by status + last update info."""
    data = get_planned_data()
    if "error" in data:
        raise HTTPException(status_code=500, detail=data["error"])
    return _with_jira_url(data)


@app.get("/api/deployment")
def deployment():
    """Deployment: completed + stale (not closed in 2 weeks)."""
    data = get_deployment_data()
    if "error" in data:
        raise HTTPException(status_code=500, detail=data["error"])
    return _with_jira_url(data)


@app.get("/api/alert")
def alert():
    """Alert tasks: open tickets with last update, owner, due date."""
    data = get_alert_data()
    if "error" in data:
        raise HTTPException(status_code=500, detail=data["error"])
    return _with_jira_url(data)


@app.get("/api/leaderboard")
def leaderboard(ticket_type: str = "adhoc"):
    """Leaderboard: tickets closed in last 30 days by assignee for given ticket type."""
    data = get_leaderboard_data(ticket_type)
    if "error" in data and not data.get("leaderboard"):
        raise HTTPException(status_code=500, detail=data["error"])
    return _with_jira_url(data)


@app.get("/api/deployment/debug-fields")
def deployment_debug_fields():
    """Debug: list date-type fields and sample deployment ticket fields to find the deployment date field ID."""
    from jira_client import JiraClient
    from config import settings
    from services import _get_jql

    jql = _get_jql(settings.deployment_filter_id, settings.deployment_jql)
    if not jql:
        raise HTTPException(status_code=500, detail="No deployment filter configured")
    client = JiraClient()

    # Get all fields from Jira to find date-type custom fields
    try:
        all_fields = client._get("/rest/api/3/field")
    except Exception as e:
        return {"error": str(e), "note": "Could not fetch field list"}

    date_type_fields = [
        {"id": f["id"], "name": f.get("name", "")}
        for f in all_fields
        if f.get("schema", {}).get("type") in ("date", "datetime")
        or "date" in (f.get("schema", {}).get("type") or "").lower()
    ]

    # Fetch one deployment ticket with all date fields to show sample values
    date_field_ids = [f["id"] for f in date_type_fields]
    default_fields = ["summary", "status", "assignee", "updated", "created", "duedate"]
    fields_to_fetch = list(dict.fromkeys(default_fields + date_field_ids))
    issues = client.search_issues(jql, fields=fields_to_fetch, max_results=1)
    sample_values = {}
    if issues:
        f = issues[0].get("fields") or {}
        for fid in date_field_ids:
            if fid in f and f[fid] is not None:
                sample_values[fid] = f[fid]
        sample_values["updated"] = f.get("updated")
        sample_values["created"] = f.get("created")
        sample_values["duedate"] = f.get("duedate")

    return {
        "sample_issue": issues[0].get("key") if issues else None,
        "date_type_fields": date_type_fields,
        "sample_values": sample_values,
        "note": "Set JIRA_DEPLOYMENT_DATE_FIELD=<field_id> in .env (e.g. customfield_10050) to use the correct deployment date",
    }


@app.get("/api/health")
def health():
    """Health check."""
    return {"status": "ok"}


@app.get("/api/config")
def config():
    """Non-sensitive config for frontend (e.g. Jira URL for links)."""
    from config import settings
    return {"jira_url": settings.jira_url.rstrip("/")}
