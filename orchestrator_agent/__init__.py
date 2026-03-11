"""Orchestrator Agent - routes queries to A2A sub-agents and aggregates responses."""

from orchestrator_agent.a2a_client import A2AClient
from orchestrator_agent.executor import OrchestratorExecutor
from orchestrator_agent.registry import (
    build_agent_mapping,
    get_agents_for_router,
    get_scope_summary,
)

__all__ = [
    "A2AClient",
    "OrchestratorExecutor",
    "build_agent_mapping",
    "get_agents_for_router",
    "get_scope_summary",
]
