import { useState } from 'react';
import { format } from 'date-fns';
import { fetchCurrentStatus, CurrentStatusData } from '../services/api';

const CurrentStatusTable = () => {
  const [data, setData] = useState<CurrentStatusData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadCurrentStatus = async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await fetchCurrentStatus();
      setData(result);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch current status';
      setError(errorMessage);
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadgeClass = (state: string, statusCode: number) => {
    const stateLower = state.toLowerCase();
    if (stateLower === 'up' && statusCode === 200) {
      return 'status-success';
    }
    if (stateLower === 'down' || statusCode >= 500) {
      return 'status-error';
    }
    if (stateLower.includes('not reachable') || statusCode === 404) {
      return 'status-error';
    }
    return 'status-warning';
  };

  const getStatusIcon = (state: string, statusCode: number) => {
    const stateLower = state.toLowerCase();
    if (stateLower === 'up' && statusCode === 200) {
      return (
        <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
        </svg>
      );
    }
    if (stateLower === 'down' || statusCode >= 500 || stateLower.includes('not reachable') || statusCode === 404) {
      return (
        <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
        </svg>
      );
    }
    return (
      <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
        <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
      </svg>
    );
  };

  const formatStatusLabel = (state: string) => {
    const lower = state.toLowerCase();
    if (lower === 'up') return 'Up';
    if (lower === 'down') return 'Down';
    if (lower.includes('not reachable')) return 'Not Reachable';
    return state;
  };

  const results = data?.record?.results || [];
  const hasData = results.length > 0;
  const timestamp = data?.runTimestamp ? new Date(data.runTimestamp) : null;
  const formattedTimestamp = timestamp ? format(timestamp, 'MMM d, yyyy, h:mm:ss a') : null;

  // Summary counts for Current Status (Environments | UP | DOWN | NOT REACHABLE)
  const summary = (() => {
    let up = 0;
    let down = 0;
    let notReachable = 0;
    for (const r of results) {
      const stateLower = r.currentState.toLowerCase();
      if (stateLower === 'up' && r.statusCode === 200) up++;
      else if (stateLower.includes('not reachable') || r.statusCode === 404) notReachable++;
      else down++;
    }
    return { environments: results.length, up, down, notReachable };
  })();

  return (
    <div className="bg-white rounded-xl border border-border shadow-card overflow-hidden">
      <div className="bg-white/95 backdrop-blur-md border-b border-border px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="p-1.5 bg-primary-50 rounded-lg flex-shrink-0">
              <svg className="w-5 h-5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-lg font-semibold text-slate-900">Current Status</h2>
              <p className="text-slate-500 text-xs mt-0.5">Real-time status of all monitored URLs</p>
            </div>
          </div>
          <div className="ml-4 flex items-center gap-3 flex-shrink-0">
            {formattedTimestamp && (
              <div className="flex items-center gap-1.5 text-slate-500 text-sm font-medium whitespace-nowrap">
                <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{formattedTimestamp}</span>
              </div>
            )}
            <button
              onClick={loadCurrentStatus}
              disabled={loading}
              className="px-4 py-2 h-[38px] bg-primary-600 hover:bg-primary-700 rounded-lg text-sm font-semibold text-white transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm hover:shadow-md disabled:shadow-none whitespace-nowrap"
              title="Refresh"
            >
              {loading ? (
                <>
                  <div className="animate-spin rounded-full w-4 h-4 border-2 border-white border-t-transparent"></div>
                  <span>Loading</span>
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  <span>Refresh</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
      
      <div className="p-6 bg-surface-secondary">
        {/* Error Message */}
        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-start">
              <svg className="w-5 h-5 text-red-500 mt-0.5 mr-3 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
              <div>
                <p className="font-semibold text-red-800 text-sm">Error</p>
                <p className="text-sm text-red-700 mt-1">{error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col justify-center items-center py-16 bg-white rounded-xl border border-border shadow-card">
            <div className="animate-spin rounded-full w-8 h-8 border-2 border-slate-200 border-t-primary-600 mb-3"></div>
            <p className="text-slate-600 font-medium text-sm">Fetching current status...</p>
          </div>
        )}

        {/* Summary Table (top) */}
        {!loading && !error && hasData && (
          <div className="mb-4 bg-white rounded-xl border border-border overflow-hidden shadow-card">
            <table className="min-w-full divide-y divide-border">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-slate-700">Environments</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-emerald-600">Up</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-red-600">Down</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-red-600">Not Reachable</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-border">
                <tr>
                  <td className="px-4 py-3 text-sm text-slate-900">{summary.environments}</td>
                  <td className="px-4 py-3 text-center text-sm">
                    <span className="text-emerald-600 font-semibold">{summary.up}</span>
                  </td>
                  <td className="px-4 py-3 text-center text-sm">
                    <span className="text-red-600 font-semibold">{summary.down}</span>
                  </td>
                  <td className="px-4 py-3 text-center text-sm">
                    <span className="text-red-600 font-semibold">{summary.notReachable}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Data Table */}
        {!loading && !error && hasData && (
          <div className="bg-white rounded-xl border border-border overflow-hidden shadow-card">
            <div className="max-h-[600px] overflow-y-auto">
              <table className="min-w-full divide-y divide-border table-fixed">
                <thead className="bg-slate-50 sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-slate-700 uppercase tracking-wider w-[40%]">
                      <div className="flex items-center gap-2">
                        <svg className="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                        </svg>
                        <span>URL</span>
                      </div>
                    </th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-slate-700 uppercase tracking-wider w-[20%]">
                      Status
                    </th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-slate-700 uppercase tracking-wider w-[20%]">
                      Code
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-slate-700 uppercase tracking-wider w-[20%]">
                      Timestamp
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-border">
                  {results.map((result, index) => (
                    <tr key={index} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 text-sm w-[40%]">
                        <a
                          href={result.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary-600 hover:text-primary-700 hover:underline font-medium flex items-center gap-2 group/link"
                          title={result.url}
                        >
                          <svg className="w-4 h-4 flex-shrink-0 opacity-0 group-hover/link:opacity-100 transition-opacity text-primary-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                          </svg>
                          <span className="truncate block">{result.url}</span>
                        </a>
                      </td>
                      <td className="px-4 py-3 text-center w-[20%]">
                        <span className={`status-badge ${getStatusBadgeClass(result.currentState, result.statusCode)} inline-flex items-center gap-1.5`}>
                          {getStatusIcon(result.currentState, result.statusCode)}
                          {formatStatusLabel(result.currentState)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center w-[20%]">
                        <span className="inline-flex items-center justify-center w-10 h-5 rounded-md bg-slate-100 text-slate-700 font-mono text-sm font-semibold">
                          {result.statusCode}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600 font-mono w-[20%]">
                        {result.hitTimestamp ? new Date(result.hitTimestamp).toLocaleString() : 'N/A'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Empty States */}
        {!loading && !error && !hasData && data && (
          <div className="text-center py-16 bg-white rounded-xl border border-border shadow-card">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-slate-100 mb-3">
              <svg className="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <p className="text-slate-600 font-medium">No current status data available</p>
          </div>
        )}

        {!loading && !error && !hasData && !data && (
          <div className="text-center py-16 bg-white rounded-xl border border-border shadow-card">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary-50 mb-3">
              <svg className="w-6 h-6 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </div>
            <p className="text-slate-700 font-semibold mb-1">Click refresh to fetch current status</p>
            <p className="text-slate-500 text-sm">Get real-time status of all monitored URLs</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default CurrentStatusTable;
