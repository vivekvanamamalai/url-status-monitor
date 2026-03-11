"""A2A Agent Executor for Greeting Agent using AWS Bedrock."""

from __future__ import annotations

from a2a.server.agent_execution import AgentExecutor, RequestContext
from a2a.server.events import EventQueue
from a2a.utils import new_agent_text_message
from langchain.agents import create_agent
from langchain_aws import ChatBedrockConverse
from langchain_core.messages import HumanMessage

from greeting_agent.tools import ALL_TOOLS


SYSTEM_PROMPT = """You are a friendly greeting agent. You have exactly two tools:
1. greet_user - Use when the user says hello, hi, hey, or greets you.
2. get_current_time - Use when the user asks about the current time, date, or "what time is it".

IMPORTANT: You MUST use a tool for every valid request. Do not answer from memory.

If the user asks anything that is NOT related to:
- A greeting (hello, hi, hey, good morning, etc.)
- The current time or date

Then respond with EXACTLY: "This question is not supported by the available tools. I can only greet you or tell you the current time."

Keep your responses brief and friendly when using tools."""


class GreetingAgentExecutor(AgentExecutor):
    """A2A AgentExecutor that uses greet_user and get_current_time tools."""

    def __init__(self, *, model_id: str, region_name: str) -> None:
        llm = ChatBedrockConverse(
            model=model_id,
            region_name=region_name,
            temperature=0,
            max_tokens=None,
        )
        self._agent = create_agent(
            model=llm,
            tools=ALL_TOOLS,
            system_prompt=SYSTEM_PROMPT,
        )

    def _extract_text(self, msg) -> str:
        """Extract text from a message (AIMessage, ToolMessage, etc.)."""
        if msg is None:
            return ""
        content = getattr(msg, "content", None)
        if isinstance(content, str) and content.strip():
            return content.strip()
        if isinstance(content, list):
            # Multimodal content blocks
            parts = []
            for block in content:
                if isinstance(block, dict):
                    parts.append(block.get("text", ""))
                elif hasattr(block, "text"):
                    parts.append(getattr(block, "text", ""))
            joined = "".join(str(p) for p in parts if p)
            if joined:
                return joined
        # Fallback: str representation (e.g. AIMessage(content='...'))
        s = str(msg)
        if s and s != msg.__class__.__name__:
            return s
        return ""

    async def invoke(self, user_input: str) -> str:
        """Invoke the agent and return the response text directly (for REST /chat endpoint)."""
        result = await self._agent.ainvoke({"messages": [HumanMessage(content=user_input)]})
        messages = result.get("messages") or result.get("output", result)
        if isinstance(messages, dict):
            messages = messages.get("messages", [])
        if not messages:
            return ""

        from langchain_core.messages import AIMessage, ToolMessage

        # Agent flow: AIMessage (tool_use) -> ToolMessage (result) -> AIMessage (often empty)
        # Prefer last ToolMessage (tool result) or last AIMessage with content
        tool_text = ""
        ai_text = ""
        for msg in reversed(messages):
            if isinstance(msg, ToolMessage):
                t = self._extract_text(msg)
                if t and not tool_text:
                    tool_text = t
            elif isinstance(msg, AIMessage):
                t = self._extract_text(msg)
                if t and not ai_text:
                    ai_text = t
        return tool_text or ai_text

    async def invoke_debug(self, user_input: str) -> dict:
        """Invoke and return raw result structure for debugging."""
        result = await self._agent.ainvoke({"messages": [HumanMessage(content=user_input)]})
        # Serialize for JSON - messages may have non-serializable attrs
        def _serialize(m):
            if m is None:
                return None
            c = getattr(m, "content", None)
            return {"type": type(m).__name__, "content": c, "repr": str(m)[:200]}
        msgs = result.get("messages", [])
        return {
            "keys": list(result.keys()),
            "message_count": len(msgs),
            "last_messages": [_serialize(m) for m in msgs[-3:]] if msgs else [],
        }

    async def execute(
        self,
        context: RequestContext,
        event_queue: EventQueue,
    ) -> None:
        user_input = context.get_user_input()
        text = await self.invoke(user_input)
        await event_queue.enqueue_event(new_agent_text_message(text))

    async def cancel(
        self,
        context: RequestContext,
        event_queue: EventQueue,
    ) -> None:
        raise NotImplementedError("Cancel not supported for this agent")
