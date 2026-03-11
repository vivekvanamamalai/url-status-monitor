import { useState } from 'react';
import DatePicker from './DatePicker';
import { HourlyStatusData } from '../services/api';

interface HourlyStatusTableProps {
  data: HourlyStatusData | null;
  loading: boolean;
  error: string | null;
  onFetch: (date: string) => void;
}

const HourlyStatusTable = ({ data, loading, error, onFetch }: HourlyStatusTableProps) => {
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);

  const handleDateSelect = (date: Date) => {
    setSelectedDate(date);
  };

  const handleFetch = () => {
    if (selectedDate) {
      const year = selectedDate.getFullYear();
      const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
      const day = String(selectedDate.getDate()).padStart(2, '0');
      const dateString = `${year}-${month}-${day}`;
      onFetch(dateString);
    }
  };

  const getStatusBadgeClass = (status: string) => {
    const statusLower = status.toLowerCase();
    if (statusLower.includes('up') && statusLower.includes('200')) {
      return 'status-success';
    }
    if (statusLower.includes('down') || statusLower.includes('error') || statusLower.includes('fail')) {
      return 'status-error';
    }
    if (statusLower.includes('not reachable') || statusLower.includes('404')) {
      return 'status-error';
    }
    if (statusLower === 'n/a') {
      return 'status-na';
    }
    return 'status-warning';
  };

  const formatHourlyCellStatus = (status: string) => {
    const trimmed = status.trim();
    const upper = trimmed.toUpperCase();

    if (upper === 'UP') return 'Up';
    if (upper === 'DOWN') return 'Down';

    if (upper.startsWith('UP ')) {
      // Preserve the rest of the text, just fix casing of the leading word
      return 'Up' + trimmed.slice(2);
    }

    if (upper.startsWith('DOWN ')) {
      return 'Down' + trimmed.slice(4);
    }

    return trimmed;
  };

  const hours = data?.hours || [];
  const rows = data?.rows || [];
  const hasData = rows.length > 0 && hours.length > 0;
  const maxDate = new Date();

  // Summary per hour: Time | Environments | UP | DOWN | NOT REACHABLE (classify cell text like getStatusBadgeClass)
  // When all cells for an hour are N/A, treat as no data and show em dashes in the summary row.
  const hourlySummary = (() => {
    if (!hasData) return [];
    return hours.map((time, hourIndex) => {
      let up = 0;
      let down = 0;
      let notReachable = 0;
      let naCount = 0;
      for (const row of rows) {
        const cell = (row.cells[hourIndex] ?? '').trim().toLowerCase();
        if (cell === 'n/a' || cell === '') {
          notReachable++;
          naCount++;
        } else if (cell.includes('up') && cell.includes('200')) {
          up++;
        } else if (cell.includes('not reachable') || cell.includes('404')) {
          notReachable++;
        } else if (cell.includes('down') || cell.includes('error') || cell.includes('fail')) {
          down++;
        } else {
          down++;
        }
      }
      const noData = naCount === rows.length;
      return { time, environments: rows.length, up, down, notReachable, noData };
    });
  })();

  const isServiceStartError =
    error &&
    error.includes('started tracking this AWS environment on Feb 5, 2026');

  return (
    <div className="bg-white rounded-xl border border-border shadow-card overflow-hidden">
      <div className="bg-white/95 backdrop-blur-md border-b border-border px-6 py-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          {/* Left side - Title */}
          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="p-1.5 bg-primary-50 rounded-lg">
              <svg className="w-5 h-5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Hourly Status Report</h2>
              <p className="text-slate-500 text-xs mt-0.5">
                View status history by hour (Starting from Feb 5, 2026)
              </p>
            </div>
          </div>
          
          {/* Right side - Date Picker and Fetch Button */}
          <div className="flex items-center gap-3 w-full sm:w-auto flex-shrink-0">
            <div className="flex-1 sm:flex-initial sm:min-w-[200px]">
              <DatePicker
                selectedDate={selectedDate}
                onDateSelect={handleDateSelect}
                maxDate={maxDate}
              />
            </div>
            <button
              onClick={handleFetch}
              disabled={!selectedDate || loading}
              className="px-4 py-2 h-[38px] bg-primary-600 text-white rounded-lg font-semibold text-sm hover:bg-primary-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 shadow-sm hover:shadow-md disabled:shadow-none whitespace-nowrap"
            >
              {loading ? (
                <>
                  <div className="animate-spin rounded-full w-4 h-4 border-2 border-white border-t-transparent"></div>
                  <span>Loading</span>
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <span>Show Details</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
      
      <div className="p-6 bg-surface-secondary">

        {/* Error Message */}
        {error && (
          isServiceStartError ? (
            <div className="mb-4 p-4 bg-slate-50 border border-border rounded-lg">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-primary-50 text-primary-600 flex-shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3M5 21h14a2 2 0 002-2V9a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 text-sm">No history for this date</p>
                  <p className="text-sm text-slate-600 mt-1">
                    Sorry, we couldn't generate the report for this day — we only started tracking this AWS environment on{' '}
                    <span className="font-medium">Feb 5, 2026</span>. Try selecting a later date.
                  </p>
                </div>
              </div>
            </div>
          ) : (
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
          )
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col justify-center items-center py-16 bg-white rounded-xl border border-border shadow-card">
            <div className="animate-spin rounded-full w-8 h-8 border-2 border-slate-200 border-t-primary-600 mb-3"></div>
            <p className="text-slate-600 font-medium text-sm">Loading hourly status data...</p>
          </div>
        )}

        {/* Data Table - Fixed Sticky Column */}
        {!loading && !error && hasData && (
          <div className="bg-white rounded-xl border border-border overflow-hidden shadow-card">
            <div className="overflow-x-auto">
              <div className="max-h-[600px] overflow-y-auto">
                <table className="min-w-full divide-y divide-border">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="sticky left-0 top-0 z-30 bg-slate-50 px-4 py-3 text-left text-sm font-semibold text-slate-700 uppercase tracking-wider border-r border-border border-b border-border min-w-[300px] max-w-[300px]">
                        <div className="flex items-center gap-2">
                          <svg className="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                          </svg>
                          <span>URL</span>
                        </div>
                      </th>
                      {hours.map((hour, index) => {
                        const s = hourlySummary[index];
                        const hasNoData = s?.noData ?? true;

                        const total = s?.environments ?? '–';
                        const up = s?.up ?? '–';
                        const down = s?.down ?? '–';
                        const notReachable = s?.notReachable ?? '–';

                        return (
                          <th
                            key={index}
                            className="sticky top-0 z-20 bg-slate-50 px-3 py-3 text-center text-sm font-semibold text-slate-700 uppercase tracking-wider min-w-[80px] border-b border-border"
                          >
                            <div className="font-mono leading-tight">
                              <div className="text-sm whitespace-nowrap">{hour}</div>
                              <div className="mt-0.5 text-[12px] whitespace-nowrap">
                                {hasNoData ? (
                                  <span className="text-slate-400">–</span>
                                ) : (
                                  <>
                                    <span className="text-slate-900">
                                      T-
                                      <span className="font-semibold text-slate-900">{total}</span>
                                    </span>
                                    <span className="text-slate-700">,</span>
                                    <span className="text-emerald-600">
                                      U-
                                      <span className="font-semibold text-emerald-600">{up}</span>
                                    </span>
                                    <span className="text-slate-700">,</span>
                                    <span className="text-red-600">
                                      D-
                                      <span className="font-semibold text-red-600">{down}</span>
                                    </span>
                                    <span className="text-slate-700">,</span>
                                    <span className="text-red-600">
                                      NR-
                                      <span className="font-semibold text-red-600">{notReachable}</span>
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-border">
                    {rows.map((row, rowIndex) => (
                      <tr key={rowIndex} className="hover:bg-slate-50 transition-colors">
                        <td className="sticky left-0 z-10 bg-white hover:bg-slate-50 px-4 py-3 text-sm border-r border-border min-w-[300px] max-w-[300px]">
                          <a
                            href={row.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary-600 hover:text-primary-700 hover:underline font-medium flex items-center gap-2 group/link"
                            title={row.url}
                          >
                            <svg className="w-4 h-4 flex-shrink-0 opacity-0 group-hover/link:opacity-100 transition-opacity text-primary-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                            </svg>
                            <span className="truncate block">{row.url}</span>
                          </a>
                        </td>
                        {row.cells.map((cell, cellIndex) => (
                          <td key={cellIndex} className="px-3 py-3 text-center">
                            {cell === 'N/A' ? (
                              <span className="text-slate-400">–</span>
                            ) : (
                              <span className={`status-badge ${getStatusBadgeClass(cell)}`}>
                                {formatHourlyCellStatus(cell)}
                              </span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
            <p className="text-slate-600 font-medium">No data available for the selected date</p>
            <p className="text-slate-500 text-sm mt-1">Try selecting a different date</p>
          </div>
        )}

        {!loading && !error && !hasData && !data && (
          <div className="text-center py-16 bg-white rounded-xl border border-border shadow-card">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary-50 mb-3">
              <svg className="w-6 h-6 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <p className="text-slate-700 font-semibold mb-1">Select a date to view hourly status</p>
            <p className="text-slate-500 text-sm">Click the date picker above to choose a date</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default HourlyStatusTable;
