"""Configuration for the Orchestrator Agent."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

# Load .env from project root (parent of orchestrator_agent)
_project_root = Path(__file__).resolve().parent.parent
load_dotenv(_project_root / ".env")


def _get_path(key: str, default: str | None) -> str | None:
    val = os.getenv(key)
    if val:
        return val
    return default


# AWS Bedrock
BEDROCK_MODEL_ID = os.getenv("BEDROCK_MODEL_ID", "us.anthropic.claude-3-7-sonnet-20250219-v1:0")
AWS_REGION = os.getenv("AWS_REGION", "us-east-1")

# mTLS for A2A sub-agent calls
A2A_CERT_PATH = _get_path("A2A_CERT_PATH", None)
A2A_KEY_PATH = _get_path("A2A_KEY_PATH", None)
A2A_CLIENT_ID = os.getenv("A2A_CLIENT_ID", "orchestrator.client.com")
A2A_USER_AGENT = os.getenv("A2A_USER_AGENT", "OrchestratorAgent/1.0 (contact: orchestrator@example.com)")
A2A_API_KEY = os.getenv("A2A_API_KEY", "")

# Agent Registry and Headers (orchestrator_agent folder)
_orchestrator_dir = Path(__file__).resolve().parent


def get_registry_path() -> Path:
    path = os.getenv("AGENT_REGISTRY_PATH")
    if path:
        return Path(path)
    return _orchestrator_dir / "Agent-Registry.json"


def get_headers_path() -> Path:
    path = os.getenv("AGENT_HEADERS_PATH")
    if path:
        return Path(path)
    return _orchestrator_dir / "Agent-Headers.json"

# Server
ORCHESTRATOR_HOST = os.getenv("ORCHESTRATOR_HOST", "0.0.0.0")
ORCHESTRATOR_PORT = int(os.getenv("ORCHESTRATOR_PORT", "9999"))

# A2A request defaults
A2A_REQUEST_TIMEOUT = float(os.getenv("A2A_REQUEST_TIMEOUT", "60.0"))
A2A_POLL_INTERVAL = float(os.getenv("A2A_POLL_INTERVAL", "1.0"))
A2A_MAX_POLLS = int(os.getenv("A2A_MAX_POLLS", "60"))
