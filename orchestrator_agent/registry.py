"""Load Agent-Registry and build agent mapping for the LLM router."""

from __future__ import annotations

import json
import logging
from collections import Counter
from pathlib import Path
from typing import Any

from orchestrator_agent.config import get_headers_path, get_registry_path

logger = logging.getLogger(__name__)


def load_agent_headers(path: Path | None = None) -> dict[str, str] | None:
    """
    Load Agent-Headers.json and return a dict of header name -> value.
    Returns None if the file does not exist or has no headers.
    """
    p = path or get_headers_path()
    if not p.exists():
        logger.debug("Agent headers file not found: %s", p)
        return None
    with open(p, encoding="utf-8") as f:
        data = json.load(f)
    raw = data.get("headers") or []
    if not raw:
        return None
    out: dict[str, str] = {}
    for entry in raw:
        if isinstance(entry, dict):
            name = entry.get("headerName") or entry.get("header_name")
            value = entry.get("headerValue") or entry.get("header_value")
            if name and isinstance(name, str) and isinstance(value, str):
                out[name] = value
    return out if out else None


def load_registry(path: Path | None = None) -> list[dict[str, Any]]:
    """Load Agent-Registry.json and return raw agents list."""
    p = path or get_registry_path()
    if not p.exists():
        raise FileNotFoundError(f"Agent registry not found: {p}")
    with open(p, encoding="utf-8") as f:
        data = json.load(f)
    agents = data.get("agents", [])
    logger.info("Loaded %d agents from %s", len(agents), p)
    return agents


def build_agent_mapping(path: Path | None = None) -> dict[str, dict[str, Any]]:
    """
    Load registry and build agent_id -> { url, name, description, skills, examples }.
    Uses all agents; no filtering.
    """
    agents = load_registry(path)
    mapping: dict[str, dict[str, Any]] = {}
    for a in agents:
        agent_id = a.get("name")
        if not agent_id:
            continue
        card = a.get("card") or {}
        url = (card.get("url", "") or "").strip()
        if not url:
            continue
        if not url.endswith("/"):
            url = f"{url}/"

        skills = card.get("skills") or []
        skill_summaries = []
        examples: list[str] = []
        for s in skills:
            name_s = s.get("name", "")
            desc_s = s.get("description", "")
            if name_s or desc_s:
                skill_summaries.append(f"- {name_s}: {desc_s}")
            ex = s.get("examples") or []
            examples.extend(ex)

        mapping[agent_id] = {
            "url": url,
            "name": a.get("title") or card.get("name") or agent_id,
            "description": a.get("description") or card.get("description") or "",
            "skills": skill_summaries,
            "examples": examples[:10],  # Limit examples
        }

    # Apply same headers to all agents from Agent-Headers.json (if present)
    headers = load_agent_headers()
    if headers:
        for info in mapping.values():
            info["headers"] = headers
        logger.info("Applied %d header(s) to all agents", len(headers))

    return mapping


def get_agents_for_router(mapping: dict[str, dict[str, Any]] | None = None) -> str:
    """
    Produce a string description of all agents for the LLM router prompt.
    """
    if mapping is None:
        mapping = build_agent_mapping()
    lines = []
    for agent_id, info in mapping.items():
        lines.append(f"## {info['name']} (id: {agent_id})")
        lines.append(info["description"])
        if info.get("skills"):
            lines.append("Skills:")
            lines.extend(info["skills"])
        if info.get("examples"):
            lines.append("Example queries:")
            for ex in info["examples"]:
                lines.append(f"  - {ex}")
        lines.append("")
    return "\n".join(lines).strip()


def get_scope_summary(mapping: dict[str, dict[str, Any]] | None = None) -> str:
    """
    Produce a one-line capability summary derived from sub-agent *names*.
    Assumes sub-agents are correlated (e.g. all weather, all JIRA, all news).
    """
    if not mapping:
        return "No agents are currently available."

    names = [info.get("name") or aid for aid, info in mapping.items()]
    tokens: list[str] = []
    stopwords = {
        "agent",
        "agents",
        "management",
        "managements",
        "services",
        "service",
        "operations",
        "operation",
        "system",
        "systems",
        "office",
        "product",
        "resources",
        "radio",
        "information",
        "center",
        "command",
        "command-center",
        "assistant",
        "assistant's",
        "the",
        "and",
        "of",
        "for",
        "based",
        "grid-based",
    }

    for name in names:
        for raw in name.split():
            word = raw.strip(" ,.-").lower()
            if not word or word in stopwords:
                continue
            tokens.append(word)

    if not tokens:
        # Fall back to joining a few agent names
        joined = ", ".join(names[:3])
        if len(names) > 3:
            joined += ", and others"
        return f"Capabilities: {joined}."

    counts = Counter(tokens)
    common = [w for w, _ in counts.most_common(3)]
    main = common[0] if common else None
    second = common[1] if len(common) > 1 else None

    if main and second and main != second:
        return f"Capabilities: {main.capitalize()} and {second} related workflows handled by specialized sub-agents."
    if main:
        return f"Capabilities: {main.capitalize()} related workflows handled by specialized sub-agents."

    # Last-resort fallback
    return "Capabilities: specialized workflows handled by multiple sub-agents."
