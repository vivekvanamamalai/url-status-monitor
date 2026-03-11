// Weather Agent API Configuration
const LUMEN_WEATHER_AGENT_URL =
  import.meta.env.VITE_LUMEN_WEATHER_AGENT_URL ??
  'https://poet.dev-lumen.xeninc.us/api/v1/users/poojag%40backflipt.com/weather.gov_api_v3.6.0/agents/weatherops-command-center/chat';

// Local dev proxy URL (same-origin). Configure your dev server to proxy this path to LUMEN_WEATHER_AGENT_URL.
// const LUMEN_WEATHER_AGENT_PROXY_URL =
//   import.meta.env.VITE_LUMEN_WEATHER_AGENT_PROXY_URL ?? '/lumen/weather-agent';

// Bearer token for Authorization header (if needed, otherwise leave empty)
const LUMEN_AGENT_BEARER_TOKEN = import.meta.env.VITE_LUMEN_AGENT_BEARER_TOKEN ?? '';

// Session cookie for authentication
// Note: Cookies are sent automatically via credentials: 'include' if same-origin or CORS allows.
// For cross-origin requests, you may need a backend proxy to handle the session cookie.
// This variable is kept for reference/configuration purposes.
// const _LUMEN_AGENT_SESSION_ID =
//   import.meta.env.VITE_LUMEN_AGENT_SESSION_ID ??
//   '';

// Custom header authorization (email for the agent)
const LUMEN_AGENT_CUSTOM_AUTH = import.meta.env.VITE_LUMEN_AGENT_CUSTOM_AUTH ?? 'vikasbackflipt@gmail.com';

export interface LumenAgentResponse {
  text: string;
  raw?: unknown;
}

/**
 * Sends a message to the Lumen Weather Agent API.
 * Returns the agent's reply text.
 */
export const sendLumenAgentMessage = async (message: string): Promise<LumenAgentResponse> => {
  const body = {
    query: message,
    customHeaders: {
      Authorization: LUMEN_AGENT_CUSTOM_AUTH,
    },
  };

  // Use same-origin proxy in local dev to avoid CORS (browser -> localhost proxy -> Lumen API)
  const requestUrl = LUMEN_WEATHER_AGENT_URL;

  // Build headers
  const headers: HeadersInit = {
    Accept: '*/*',
    'Content-Type': 'application/json',
    ...(import.meta.env.DEV
      ? {}
      : {
          Origin: 'https://poet.dev-lumen.xeninc.us',
          Referer: 'https://poet.dev-lumen.xeninc.us/poet/1',
        }),
  };

  // Add Bearer token if provided
  if (LUMEN_AGENT_BEARER_TOKEN) {
    headers.Authorization = `Bearer ${LUMEN_AGENT_BEARER_TOKEN}`;
  }

  const response = await fetch(requestUrl, {
    method: 'POST',
    headers,
    // credentials: 'include' sends cookies if same-origin or CORS allows credentials
    // For cross-origin requests, ensure the API has Access-Control-Allow-Credentials: true
    // and Access-Control-Allow-Origin set to your app's origin (not *)
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
    try {
      const errorText = await response.text();
      if (errorText) {
        errorMessage = errorText;
      }
    } catch {
      // Keep default error message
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
