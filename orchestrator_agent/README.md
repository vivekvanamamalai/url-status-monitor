# Orchestrator Agent

A **registry-driven** orchestrator that routes user queries to A2A sub-agents from the Agent-Registry, aggregates responses, and surfaces them in the "My Weather Agent" tab. It is **domain-agnostic**: capabilities and scope are determined entirely by the registry (name, description, skills, examples per agent). Uses Claude 3.7 Sonnet on AWS Bedrock for routing and aggregation, with LangGraph for workflow orchestration.

## Registry-driven behavior

- All agents in `orchestrator_agent/Agent-Registry.json` are loaded; no domain filtering.
- Optional request headers (e.g. for JIRA Basic auth) are read from `orchestrator_agent/Agent-Headers.json` and applied to every sub-agent call when the file exists.
- The router uses each agent's card (description, skills, examples) to decide which agent(s) to call for a given message. If the user's question does not match any agent, the orchestrator responds with a scope summary derived from the registry.
- **Stat-on-request**: On each `/chat` request, the registry file is checked (via `stat()`). If the file's mtime/size changed, the registry is reloaded. This keeps per-request overhead minimal (one stat when unchanged) while ensuring changes to the registry are picked up without restarting the server.

## Architecture

- **Router**: Claude 3.7 Sonnet selects which sub-agent(s) to call based on the user message and agent skills from the registry.
- **Sub-agents**: A2A JSON-RPC client sends `message/send` requests to sub-agents (mTLS required).
- **Aggregator**: LLM synthesizes sub-agent responses into a coherent answer.

## Prerequisites

- Python 3.10+
- AWS credentials configured for Bedrock (Claude 3.7 Sonnet)
- mTLS certificate and key for sub-agent authentication (poet.qa-lumen.xeninc.us)
- `Agent-Registry.json` and optional `Agent-Headers.json` in the `orchestrator_agent/` folder (or paths via `AGENT_REGISTRY_PATH` and `AGENT_HEADERS_PATH`)

## Setup

1. Create a virtual environment and install dependencies:

   ```bash
   cd url-status-monitor
   python -m venv .venv
   .venv\Scripts\activate   # Windows
   pip install -r orchestrator_agent/requirements.txt
   ```

   Or install from the project root:

   ```bash
   pip install -r orchestrator_agent/requirements.txt
   ```

2. Copy `.env.example` to `.env` and set your mTLS certificate paths:

   ```bash
   cp .env.example .env
   # Edit .env and set A2A_CERT_PATH and A2A_KEY_PATH to your cert/key files
   ```

   | Variable | Purpose |
   | -------- | ------- |
   | `BEDROCK_MODEL_ID` | Claude 3.7 Sonnet model (default: `us.anthropic.claude-3-7-sonnet-20250219-v1:0`) |
   | `AWS_REGION` | Bedrock region (default: `us-east-1`) |
   | `A2A_CERT_PATH` | Path to client certificate (.crt or .pem) for mTLS |
   | `A2A_KEY_PATH` | Path to client private key (.key) for mTLS |
   | `A2A_CLIENT_ID` | `X-Client-ID` header value (default: `orchestrator.client.com`) |
   | `AGENT_REGISTRY_PATH` | Path to Agent-Registry.json (default: `orchestrator_agent/Agent-Registry.json`) |
   | `AGENT_HEADERS_PATH` | Path to Agent-Headers.json (default: `orchestrator_agent/Agent-Headers.json`); optional, same headers applied to all sub-agent calls |
   | `ORCHESTRATOR_PORT` | Server port (default: 9999) |

3. Obtain mTLS certificate and key for the sub-agent domain (poet.qa-lumen.xeninc.us). Without these, sub-agent calls will fail with: "Access denied: Valid mTLS certificate or JWT token required".

## Running

From the **url-status-monitor** project root:

```bash
python -m orchestrator_agent
```

The server listens on `http://0.0.0.0:9999` by default.

- **POST /chat**: Accepts `{ "query": "..." }`, returns `{ "response": "...", "subAgentCalls": [...] }`. Uses the current registry (reloaded if the file changed).
- **GET /scope**: Returns `{ "summary": "..." }` — a short description of what the current registry agents can do (for UI welcome text).
- **GET /health**: Health check.

## Frontend

Add to `.env.local`:

```
VITE_WEATHER_ORCHESTRATOR_URL=http://localhost:9999/chat
```

The "My Weather Agent" tab in the app sends requests to this endpoint.

## Development

- Sub-agent calls use `httpx` with mTLS. Ensure cert paths are correct.
- For local development without mTLS, the server will return 503 with a clear error message.
