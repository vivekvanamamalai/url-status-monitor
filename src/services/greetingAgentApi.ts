// Greeting Agent API Configuration
const GREETING_AGENT_URL =
  import.meta.env.VITE_GREETING_AGENT_URL ?? 'http://localhost:9998/chat';

export interface GreetingAgentResponse {
  text: string;
  raw?: unknown;
}

/**
 * Sends a message to the Greeting Agent API.
 * Returns the agent's reply text.
 */
export const sendGreetingAgentMessage = async (message: string): Promise<GreetingAgentResponse> => {
  const body = { query: message };

  const response = await fetch(GREETING_AGENT_URL, {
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
      const errorData = await response.json() as { error?: string };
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
    error?: string;
  };

  if (data.error) {
    throw new Error(data.error);
  }

  if (!data.response) {
    throw new Error('No response received from agent');
  }

  return { text: data.response, raw: data };
};
