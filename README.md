# Jira Tracker

A dashboard to track **adhoc work**, **planned work**, **deployment tasks**, and **alert tasks** from Jira.

## Features

### Adhoc Work
- **Unassigned tickets** – New tickets not yet assigned
- **Assigned tickets** – With due date and owner
- **Owner counts** – How many tickets each person has

### Planned Work
- **By status** – Open, In Progress, Done, Blocked
- **Last update** – Per ticket or its child tickets

### Deployment Tasks
- **Completed** – All deployment tickets closed by the team
- **Stale** – Tickets not closed in the last 2 weeks (table with key, status, owner)

### Alert Tasks
- **Open tickets** – Status, owner, due date, last update

## Setup

### 1. Jira API Token

1. Go to [Atlassian Account Settings](https://id.atlassian.com/manage-profile/security/api-tokens)
2. Create an API token
3. Keep it secure (never commit to git)

### 2. Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env with your Jira URL, email, API token, and filter IDs
```

### 3. Frontend

```bash
cd frontend
npm install
```

### 4. Configure Filters

In `backend/.env`:

**Option A – Filter IDs**

Use saved Jira filter IDs. When you open a filter in Jira, the URL looks like:
`https://your-domain.atlassian.net/issues/?filter=12345` → filter ID is `12345`.

```
JIRA_ADHOC_FILTER_ID=12345
JIRA_PLANNED_FILTER_ID=12346
JIRA_DEPLOYMENT_FILTER_ID=12347
JIRA_ALERT_FILTER_ID=12348
```

**Option B – JQL**

If you prefer JQL directly:

```
JIRA_ADHOC_JQL=project = MYPROJ AND labels = adhoc
JIRA_PLANNED_JQL=project = MYPROJ AND sprint in openSprints()
JIRA_DEPLOYMENT_JQL=project = MYPROJ AND issuetype = Deployment
JIRA_ALERT_JQL=project = MYPROJ AND labels = alert
```

## Run

**Terminal 1 – Backend**

```bash
cd backend
source venv/bin/activate
uvicorn main:app --reload --port 8000
```

**Terminal 2 – Frontend**

```bash
cd frontend
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Status Mapping

The app maps Jira statuses to these groups:

| Group       | Jira statuses (examples)                    |
|------------|----------------------------------------------|
| Open       | Open, To Do, Backlog, New                    |
| In Progress| In Progress, In Development, Development     |
| Done       | Done, Closed, Resolved                      |
| Blocked    | Blocked, On Hold                            |

If your Jira uses different names, update `backend/services.py` in `status_map` and related lists.
