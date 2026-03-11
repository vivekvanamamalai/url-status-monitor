"""Orchestrator logic: LangGraph router + sub-agent calls + aggregator."""

from __future__ import annotations

import asyncio
import json
import logging
import re
from typing import Any

from langchain_aws import ChatBedrockConverse
from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.graph import END, START, StateGraph
from typing_extensions import TypedDict

from orchestrator_agent.a2a_client import A2AClient
from orchestrator_agent.config import AWS_REGION, BEDROCK_MODEL_ID
from orchestrator_agent.registry import (
    build_agent_mapping,
    get_agents_for_router,
    get_scope_summary,
)

logger = logging.getLogger(__name__)


class OrchestratorState(TypedDict, total=False):
    """State for the orchestrator graph."""

    user_message: str
    current_mapping: dict[str, Any]  # optional; per-request override
    selected_agents: list[str]
    sub_agent_responses: list[dict[str, Any]]
    final_response: str
    sub_agent_calls: list[dict[str, Any]]


class OrchestratorExecutor:
    """Orchestrates user queries to A2A sub-agents and aggregates responses."""

    def __init__(
        self,
        *,
        model_id: str | None = None,
        region_name: str | None = None,
        a2a_client: A2AClient | None = None,
        agent_mapping: dict[str, dict[str, Any]] | None = None,
    ) -> None:
        self._llm = ChatBedrockConverse(
            model=model_id or BEDROCK_MODEL_ID,
            region_name=region_name or AWS_REGION,
            temperature=0,
            max_tokens=4096,
        )
        self._a2a = a2a_client or A2AClient()
        self._mapping = agent_mapping or build_agent_mapping()
        self._agents_desc = get_agents_for_router(self._mapping)
        self._graph = self._build_graph()

    def _build_graph(self) -> Any:
        """Build the LangGraph: router -> sub_agents -> aggregator -> END."""

        def router(state: OrchestratorState) -> dict[str, Any]:
            user_msg = state.get("user_message", "")
            mapping = state.get("current_mapping") or self._mapping
            agent_ids = list(mapping.keys())
            agents_desc = get_agents_for_router(mapping)
            example = json.dumps(agent_ids[:2]) if len(agent_ids) >= 2 else (json.dumps(agent_ids[:1]) if agent_ids else "[]")
            prompt = f"""You are a routing agent. Given the user's message and the list of available sub-agents, select which agent(s) to call.

Available agents:
{agents_desc}

Agent IDs (use these exactly): {json.dumps(agent_ids)}

User message: "{user_msg}"

Respond with a JSON array of agent IDs to call, e.g. {example}.
Select the agent(s) whose skills best match the user's question. If none match, return [].
Output ONLY the JSON array, no other text."""

            msgs = [
                SystemMessage(content="You output only valid JSON arrays of agent IDs."),
                HumanMessage(content=prompt),
            ]
            resp = self._llm.invoke(msgs)
            content = getattr(resp, "content", "") or ""
            selected = self._parse_agent_ids(content, agent_ids)
            return {"selected_agents": selected}

        def sub_agents(state: OrchestratorState) -> dict[str, Any]:
            selected = state.get("selected_agents") or []
            user_msg = state.get("user_message", "")
            mapping = state.get("current_mapping") or self._mapping
            if not selected:
                scope = get_scope_summary(mapping)
                return {
                    "sub_agent_responses": [],
                    "sub_agent_calls": [],
                    "final_response": (
                        f"Your question is outside the scope of my current agents. {scope} "
                        "Please try rephrasing or ask something within these areas."
                    ),
                }

            responses: list[dict[str, Any]] = []
            calls: list[dict[str, Any]] = []
            for aid in selected:
                info = mapping.get(aid)
                if not info:
                    continue
                url = info.get("url", "")
                if not url:
                    continue
                try:
                    headers = info.get("headers")
                    text, parts = self._a2a.call_agent(
                        url, user_msg, agent_name=aid, extra_headers=headers
                    )
                    responses.append({"agent_id": aid, "agent_name": info.get("name", aid), "text": text})
                    calls.append({"agent_id": aid, "agent_name": info.get("name", aid), "response": text})
                except Exception as e:
                    logger.exception("Sub-agent %s failed: %s", aid, e)
                    responses.append({"agent_id": aid, "agent_name": info.get("name", aid), "text": f"Error: {e}"})
                    calls.append({"agent_id": aid, "agent_name": info.get("name", aid), "error": str(e)})

            # Aggregator: combine responses with LLM
            final = _aggregate(responses, user_msg)
            return {
                "sub_agent_responses": responses,
                "sub_agent_calls": calls,
                "final_response": final,
            }

        def _aggregate(responses: list[dict], user_msg: str) -> str:
            if not responses:
                return "No responses from sub-agents."
            if len(responses) == 1 and responses[0].get("text"):
                return responses[0]["text"]
            parts = []
            for r in responses:
                name = r.get("agent_name", r.get("agent_id", "Unknown"))
                text = r.get("text", "").strip()
                if text:
                    parts.append(f"**{name}**:\n{text}")
            combined = "\n\n".join(parts)
            agg_prompt = f"""The user asked: "{user_msg}"

Here are the responses from specialized agents:

{combined}

Synthesize a clear, concise answer for the user. Combine information naturally. Do not repeat unnecessary details."""
            msgs = [
                SystemMessage(content="You synthesize sub-agent responses into a single coherent answer."),
                HumanMessage(content=agg_prompt),
            ]
            resp = self._llm.invoke(msgs)
            return getattr(resp, "content", "") or combined

        workflow = StateGraph(OrchestratorState)
        workflow.add_node("router", router)
        workflow.add_node("sub_agents", sub_agents)
        workflow.add_edge(START, "router")
        workflow.add_edge("router", "sub_agents")
        workflow.add_edge("sub_agents", END)
        return workflow.compile()

    def _parse_agent_ids(self, content: str, valid_ids: list[str]) -> list[str]:
        """Parse LLM output to extract agent IDs."""
        content = (content or "").strip()
        # Try to find JSON array
        m = re.search(r"\[[\s\S]*?\]", content)
        if m:
            try:
                arr = json.loads(m.group())
                if isinstance(arr, list):
                    return [a for a in arr if isinstance(a, str) and a in valid_ids]
            except json.JSONDecodeError:
                pass
        return []

    async def invoke(
        self,
        user_message: str,
        agent_mapping: dict[str, dict[str, Any]] | None = None,
    ) -> tuple[str, list[dict[str, Any]]]:
        """
        Process user message through orchestrator.
        If agent_mapping is provided, it is used for this request (registry-driven per request).
        Returns (final_response, sub_agent_calls for debug).
        """
        initial: OrchestratorState = {"user_message": user_message}
        if agent_mapping is not None:
            initial["current_mapping"] = agent_mapping
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None,
            lambda: self._graph.invoke(initial),
        )
        final = result.get("final_response", "No response.")
        calls = result.get("sub_agent_calls", [])
        return final, calls
