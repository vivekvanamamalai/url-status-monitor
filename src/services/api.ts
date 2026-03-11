// Both APIs should have CORS headers configured
const HOURLY_STATUS_API = 'https://m4d4b2z5fnro4peuachhkrii3m0sqxqx.lambda-url.us-east-1.on.aws/';
const CURRENT_STATUS_API = 'https://lnr4lmqmkephy3yj5yybacovwe0oaeib.lambda-url.us-east-1.on.aws/';

export interface HourlyStatusRow {
  url: string;
  cells: string[];
}

export interface HourlyStatusData {
  ok: boolean;
  date: string;
  hours: string[];
  rows: HourlyStatusRow[];
}

export interface CurrentStatusResult {
  url: string;
  currentState: string;
  statusCode: number;
  hitTimestamp?: string;
}

export interface CurrentStatusData {
  ok: boolean;
  record: {
    results: CurrentStatusResult[];
  };
  runTimestamp?: string;
}

export const fetchHourlyStatus = async (date: string): Promise<HourlyStatusData> => {
  try {
    const url = `${HOURLY_STATUS_API}?date=${date}&=`;
    
    const response = await fetch(url, {
      method: 'GET',
    });
    
    if (!response.ok) {
      // Try to parse error message from response body
      let errorMessage = `HTTP error! status: ${response.status}`;
      try {
        const errorData = await response.json();
        // Check if API returned an error message
        if (errorData.error || errorData.message) {
          errorMessage = errorData.error || errorData.message;
        } else if (typeof errorData === 'string') {
          errorMessage = errorData;
        }
      } catch (parseError) {
        // If response is not JSON, try to get text
        try {
          const errorText = await response.text();
          if (errorText) {
            errorMessage = errorText;
          }
        } catch (textError) {
          // Keep default error message
        }
      }
      throw new Error(errorMessage);
    }
    
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error fetching hourly status:', error);
    // Re-throw with the error message
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Failed to fetch hourly status');
  }
};

export const fetchCurrentStatus = async (): Promise<CurrentStatusData> => {
  try {
    const response = await fetch(CURRENT_STATUS_API, {
      method: 'GET',
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error fetching current status:', error);
    // Provide helpful error message
    if (error instanceof TypeError && error.message.includes('Failed to fetch')) {
      throw new Error('Network error: Unable to fetch data. Please check your connection and try again.');
    }
    throw error;
  }
};
