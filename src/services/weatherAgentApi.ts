// Orchestrator Weather Agent API Configuration
const WEATHER_ORCHESTRATOR_URL =
  import.meta.env.VITE_WEATHER_ORCHESTRATOR_URL ?? 'http://localhost:9999/chat';

const ORCHESTRATOR_BASE_URL = WEATHER_ORCHESTRATOR_URL.replace(/\/chat\/?$/, '');

export interface SubAgentCall {
  agent_id: string;
  agent_name: string;
  response?: string;
  error?: string;
}

export interface WeatherAgentResponse {
  text: string;
  subAgentCalls?: SubAgentCall[];
  raw?: unknown;
}

/**
 * Sends a message to the Orchestrator Weather Agent API.
 * Returns the agent's reply text and optional sub-agent call details.
 */
export const sendWeatherAgentMessage = async (
  message: string
): Promise<WeatherAgentResponse> => {
  const body = { query: message };

  const response = await fetch(WEATHER_ORCHESTRATOR_URL, {
    method: 'POST',
    headers: {
      Accept: '*/*',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
    try {
      const errorData = (await response.json()) as { error?: string };
      if (errorData?.error) {
        errorMessage = errorData.error;
      }
    } catch {
      try {
        const errorText = await response.text();
        if (errorText) {
          errorMessage = errorText;
        }
      } catch {
        // Keep default error message
      }
    }
    throw new Error(errorMessage);
  }

  const data = (await response.json()) as {
    response?: string;
    subAgentCalls?: SubAgentCall[];
    error?: string;
  };

  if (data.error) {
    throw new Error(data.error);
  }

  if (!data.response) {
    throw new Error('No response received from agent');
  }

  return {
    text: data.response,
    subAgentCalls: data.subAgentCalls,
    raw: data,
  };
};

/**
 * Fetches the current scope summary from the orchestrator (what agents can do).
 */
export const fetchScopeSummary = async (): Promise<string> => {
  const response = await fetch(`${ORCHESTRATOR_BASE_URL}/scope`);
  if (!response.ok) {
    return '';
  }
  const data = (await response.json()) as { summary?: string };
  return data.summary ?? '';
};
