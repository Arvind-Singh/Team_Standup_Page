"""Configuration for Jira Tracker."""
from typing import Optional
from pydantic_settings import BaseSettings
from pydantic import Field


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    url: str = Field(..., description="Jira base URL (JIRA_URL)")
    email: str = Field(..., description="Jira account email (JIRA_EMAIL)")
    api_token: str = Field(..., description="Jira API token (JIRA_API_TOKEN)")

    # Filter IDs - use Jira saved filter IDs
    adhoc_filter_id: Optional[str] = Field(None, description="Jira filter ID for adhoc work")
    planned_filter_id: Optional[str] = Field(None, description="Jira filter ID for planned work")
    deployment_filter_id: Optional[str] = Field(None, description="Jira filter ID for deployment tasks")
    alert_filter_id: Optional[str] = Field(None, description="Jira filter ID for alert tasks")

    # Optional: custom field ID for deployment date (e.g. customfield_10001). If not set, uses 'updated'.
    deployment_date_field: Optional[str] = Field(None, description="Custom field for deployment date")

    # JQL fallback (used when filter_id is not set)
    adhoc_jql: Optional[str] = Field(None, description="JQL for adhoc work")
    planned_jql: Optional[str] = Field(None, description="JQL for planned work")
    deployment_jql: Optional[str] = Field(None, description="JQL for deployment tasks")
    alert_jql: Optional[str] = Field(None, description="JQL for alert tasks")

    @property
    def jira_url(self) -> str:
        return self.url.rstrip("/")

    @property
    def jira_email(self) -> str:
        return self.email

    @property
    def jira_api_token(self) -> str:
        return self.api_token

    class Config:
        env_file = ".env"
        env_prefix = "JIRA_"
        # JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN for url, email, api_token
        populate_by_name = True


settings = Settings()
