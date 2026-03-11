# Greeting A2A Agent

An Agent-to-Agent (A2A) greeting agent using AWS Bedrock Claude 3.7 Sonnet. Supports:

- **greet_user** – Greet the user (hello, hi, hey)
- **get_current_time** – Return the current date and time

For any question not related to greetings or time, the agent returns:  
*"This question is not supported by the available tools. I can only greet you or tell you the current time."*

## Setup

1. Install dependencies:
   ```bash
   cd greeting_agent
   pip install -r requirements.txt
   ```

2. Configure AWS credentials (for Bedrock):
   ```bash
   export AWS_ACCESS_KEY_ID=...
   export AWS_SECRET_ACCESS_KEY=...
   export AWS_REGION=us-east-1
   ```

3. Run the server (from the **url-status-monitor** directory, not greeting_agent):
   ```bash
   cd url-status-monitor
   python -m greeting_agent
   ```

   Default: `http://localhost:9998`

## Environment variables

| Variable | Default |
|----------|---------|
| `PORT` | 9998 |
| `A2A_HOST` | 0.0.0.0 |
| `AWS_REGION` | us-east-1 |
| `BEDROCK_MODEL_ID` | us.anthropic.claude-3-7-sonnet-20250219-v1:0 |

## API

- **POST /chat** – REST endpoint for the frontend:
  - Request: `{ "query": "hello" }`
  - Response: `{ "response": "Hello! Nice to meet you..." }`

- **GET /.well-known/agent-card.json** – A2A agent card
- **POST /** – A2A RPC endpoint
