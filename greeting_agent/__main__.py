"""Run the A2A Greeting Agent server with a simple /chat REST endpoint for the frontend."""

from __future__ import annotations

import os

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import uvicorn

from a2a.server.apps import A2AFastAPIApplication
from a2a.server.request_handlers import DefaultRequestHandler
from a2a.server.tasks import InMemoryTaskStore
from a2a.types import AgentCapabilities, AgentCard, AgentSkill

from greeting_agent.executor import GreetingAgentExecutor


def main() -> None:
    host = os.getenv("A2A_HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "9998"))
    model_id = os.getenv("BEDROCK_MODEL_ID", "us.anthropic.claude-3-7-sonnet-20250219-v1:0")
    region = os.getenv("AWS_REGION", "us-east-1")

    skill = AgentSkill(
        id="greeting_assistant",
        name="Greeting assistant",
        description="Greet the user or tell them the current time.",
        tags=["greeting", "time", "hello"],
        examples=["hello", "hi there", "what time is it?", "what's the date?"],
    )

    agent_card = AgentCard(
        name="Greeting A2A Agent",
        description="Greet users and tell the current time. Only supports greetings and time queries.",
        url=f"http://localhost:{port}/",
        version="1.0.0",
        default_input_modes=["text"],
        default_output_modes=["text"],
        capabilities=AgentCapabilities(streaming=True),
        skills=[skill],
        supports_authenticated_extended_card=False,
    )

    executor = GreetingAgentExecutor(model_id=model_id, region_name=region)
    request_handler = DefaultRequestHandler(
        agent_executor=executor,
        task_store=InMemoryTaskStore(),
    )

    a2a_app = A2AFastAPIApplication(
        agent_card=agent_card,
        http_handler=request_handler,
    )
    asgi_app = a2a_app.build(
        agent_card_url="/.well-known/agent-card.json",
        rpc_url="/",
    )

    # Wrap with FastAPI to add /chat and CORS
    app = FastAPI(title="Greeting Agent")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.post("/chat")
    async def chat(request: Request) -> JSONResponse:
        """Simple REST endpoint for the frontend. Accepts { query: string } and returns { response: string }."""
        try:
            body = await request.json()
            query = body.get("query", "").strip()
            if not query:
                return JSONResponse(
                    status_code=400,
                    content={"error": "Missing or empty query"},
                )

            # Invoke the agent directly - bypass A2A event format
            text = await executor.invoke(query) or "No response from agent."

            # Optional debug: ?debug=1 returns raw structure (remove in production)
            if body.get("debug"):
                raw = await executor.invoke_debug(query)
                return JSONResponse(content={"response": text, "debug": raw})

            return JSONResponse(content={"response": text})
        except Exception as e:
            return JSONResponse(
                status_code=500,
                content={"error": str(e)},
            )

    # Mount A2A app - /chat is registered first so it takes precedence
    app.mount("/", asgi_app)

    uvicorn.run(app, host=host, port=port)


if __name__ == "__main__":
    main()
