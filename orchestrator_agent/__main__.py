"""Run the Orchestrator Agent FastAPI server with /chat endpoint."""

from __future__ import annotations

import logging
import os

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import uvicorn

from orchestrator_agent.config import (
    ORCHESTRATOR_HOST,
    ORCHESTRATOR_PORT,
    get_registry_path,
)
from orchestrator_agent.executor import OrchestratorExecutor
from orchestrator_agent.registry import build_agent_mapping, get_scope_summary

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# Registry cache: stat-on-request; reload only when file mtime changes
_registry_cache: dict = {"mtime": None, "mapping": None}


def _get_cached_mapping():
    """Return current agent mapping; reload from disk if registry file changed."""
    registry_path = get_registry_path()
    if not registry_path.exists():
        return _registry_cache["mapping"]  # keep last known
    try:
        stat = registry_path.stat()
        mtime = (stat.st_mtime, stat.st_size)
        if _registry_cache["mtime"] != mtime:
            _registry_cache["mapping"] = build_agent_mapping(registry_path)
            _registry_cache["mtime"] = mtime
            logger.info("Registry reloaded: %d agents", len(_registry_cache["mapping"]))
    except OSError as e:
        logger.warning("Registry stat failed: %s", e)
    return _registry_cache["mapping"]


def main() -> None:
    registry_path = get_registry_path()
    if not registry_path.exists():
        logger.error("Agent registry not found: %s", registry_path)
        raise FileNotFoundError(f"Agent registry not found: {registry_path}")

    agent_mapping = build_agent_mapping(registry_path)
    _registry_cache["mtime"] = (registry_path.stat().st_mtime, registry_path.stat().st_size)
    _registry_cache["mapping"] = agent_mapping
    logger.info("Loaded %d agents for orchestration", len(agent_mapping))

    executor = OrchestratorExecutor(agent_mapping=agent_mapping)

    app = FastAPI(
        title="Orchestrator Agent",
        description="Routes queries to A2A sub-agents from the registry and aggregates responses",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.post("/chat")
    async def chat(request: Request) -> JSONResponse:
        """
        Accepts { "query": string } and returns { "response": string, "subAgentCalls"?: [...] }.
        Uses current registry (reloaded if file changed).
        """
        try:
            body = await request.json()
            query = (body.get("query") or "").strip()
            if not query:
                return JSONResponse(
                    status_code=400,
                    content={"error": "Missing or empty query"},
                )

            mapping = _get_cached_mapping()
            response_text, sub_agent_calls = await executor.invoke(query, agent_mapping=mapping)
            return JSONResponse(
                content={
                    "response": response_text,
                    "subAgentCalls": sub_agent_calls,
                }
            )
        except RuntimeError as e:
            if "mTLS certificate" in str(e):
                return JSONResponse(
                    status_code=503,
                    content={"error": str(e)},
                )
            raise
        except Exception as e:
            logger.exception("Chat request failed")
            return JSONResponse(
                status_code=500,
                content={"error": str(e)},
            )

    @app.get("/health")
    async def health() -> dict:
        return {"status": "ok"}

    @app.get("/scope")
    async def scope() -> dict:
        """Return a short summary of what the current registry agents can do."""
        mapping = _get_cached_mapping()
        return {"summary": get_scope_summary(mapping)}

    host = os.getenv("ORCHESTRATOR_HOST", ORCHESTRATOR_HOST)
    port = int(os.getenv("ORCHESTRATOR_PORT", str(ORCHESTRATOR_PORT)))
    uvicorn.run(app, host=host, port=port)


if __name__ == "__main__":
    main()
