import { useState, FormEvent, useEffect } from 'react';
import HourlyStatusTable from './components/HourlyStatusTable';
import CurrentStatusTable from './components/CurrentStatusTable';
import LumenAgentChat from './components/LumenAgentChat';
import GreetingAgentChat from './components/GreetingAgentChat';
import WeatherAgentChat from './components/WeatherAgentChat';
import { fetchHourlyStatus, HourlyStatusData } from './services/api';
import backfliptLogo from '/backflipt-logo.png';

type TabId = 'url-status' | 'lumen-agent' | 'greeting-agent' | 'my-weather-agent';

const MIN_HOURLY_DATE = '2026-02-05';
const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL ?? 'devopsadmin@backflipt.com';
const ADMIN_PASSWORD = import.meta.env.VITE_ADMIN_PASSWORD ?? 'Backflipt123$';

function App() {
  // Login state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Tab state
  const [activeTab, setActiveTab] = useState<TabId>('url-status');

  // Hourly status state
  const [hourlyData, setHourlyData] = useState<HourlyStatusData | null>(null);
  const [hourlyLoading, setHourlyLoading] = useState<boolean>(false);
  const [hourlyError, setHourlyError] = useState<string | null>(null);

  // Restore auth state on reload
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem('aws-env-monitor-auth');
      if (stored === 'true') {
        setIsAuthenticated(true);
      }
    } catch {
      // Ignore storage errors and fall back to login screen
    }
  }, []);

  const handleLoginSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginError(null);

    if (!loginEmail || !loginPassword) {
      setLoginError('Please enter both email and password.');
      return;
    }

    setLoginLoading(true);

    // Simple client-side validation against env credentials
    if (loginEmail === ADMIN_EMAIL && loginPassword === ADMIN_PASSWORD) {
      setIsAuthenticated(true);
      try {
        window.localStorage.setItem('aws-env-monitor-auth', 'true');
      } catch {
        // Ignore storage issues; auth will just not persist
      }
      setLoginEmail('');
      setLoginPassword('');
      setLoginError(null);
    } else {
      setLoginError('Invalid email or password. Please try again.');
    }

    setLoginLoading(false);
  };

  const handleFetchHourlyStatus = async (date: string) => {
    try {
      setHourlyLoading(true);
      setHourlyError(null);

      // If user selects a date before our service start date, show a friendly message
      if (date < MIN_HOURLY_DATE) {
        setHourlyData(null);
        setHourlyError(
          "Sorry, we couldn't generate the report — we only started tracking this AWS environment on Feb 5, 2026."
        );
        return;
      }

      const result = await fetchHourlyStatus(date);
      setHourlyData(result);
    } catch (err) {
      setHourlyError(err instanceof Error ? err.message : 'Failed to fetch hourly status');
      setHourlyData(null);
    } finally {
      setHourlyLoading(false);
    }
  };

  const handleLogout = () => {
    // Simple client-side logout
    setIsAuthenticated(false);
    try {
      window.localStorage.removeItem('aws-env-monitor-auth');
    } catch {
      // Ignore storage errors
    }
    setHourlyData(null);
    setHourlyError(null);
    setHourlyLoading(false);
  };

  // Show login page until authenticated
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex">
        {/* Left side - Branding (same gradient as fileview-ui) */}
        <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-primary-600 via-primary-700 to-accent-dark p-12 flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <img
                src={backfliptLogo}
                alt="AWS Environment Status Monitor Logo"
                className="w-10 h-10"
              />
              <div className="flex flex-col leading-tight">
                <h1 className="font-display font-bold text-2xl text-white">
                  AWS Environment Status Monitor
                </h1>
                <span className="text-primary-100 text-[11px] mt-1">
                  Powered by DevOps
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <h2 className="text-4xl font-display font-bold text-white leading-tight">
              AWS Environment Status Monitoring
            </h2>
            <p className="text-primary-100 text-lg max-w-md">
              Environment Status Monitor provides real-time visibility across all AWS environments. Provides quick status checks and hourly history.
            </p>
          </div>

          <div className="text-primary-200 text-sm">
            © 2026 Backflipt. All rights reserved.
          </div>
        </div>

        {/* Right side - Login form */}
        <div className="flex-1 flex items-center justify-center p-8 bg-surface-secondary">
          <div className="w-full max-w-md">
            {/* Mobile logo + heading */}
            <div className="lg:hidden flex items-center justify-center gap-3 mb-8">
              <img
                src={backfliptLogo}
                alt="Backflipt logo"
                className="w-10 h-10"
              />
              <h1 className="text-xl font-bold text-slate-900">
                AWS Environment Status Monitor
              </h1>
            </div>

            <div className="bg-white rounded-xl border border-border shadow-card p-8">
              <div className="text-center mb-6">
                <h2 className="text-2xl font-semibold text-slate-900">Sign in</h2>
                <p className="text-slate-500 text-sm mt-2">
                  Sign in to your account to continue
                </p>
              </div>

              {loginError && (
                <div className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm flex items-start gap-2">
                  <svg className="w-4 h-4 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path
                      fillRule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span>{loginError}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-600">
                    Email
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className="w-full h-10 rounded-lg border border-border bg-white px-3 pr-3 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      placeholder="Enter your email"
                      autoComplete="email"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-600">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full h-10 rounded-lg border border-border bg-white px-3 pr-9 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      placeholder="Enter your password"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-600"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a10.05 10.05 0 012.478-4.568M6.228 6.228A9.967 9.967 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.05 10.05 0 01-4.132 5.411M15 12a3 3 0 00-3-3m0 0a2.996 2.996 0 012.12.879M12 9a2.996 2.996 0 00-2.12.879M3 3l18 18"
                          />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.543 7-1.275 4.057-5.065 7-9.543 7-4.477 0-8.268-2.943-9.542-7z"
                          />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loginLoading}
                  className="w-full h-10 mt-2 inline-flex items-center justify-center rounded-lg bg-primary-600 text-white text-sm font-semibold shadow-sm hover:bg-primary-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors"
                >
                  {loginLoading ? (
                    <>
                      <div className="animate-spin rounded-full w-4 h-4 border-2 border-white border-t-transparent mr-2" />
                      Signing in...
                    </>
                  ) : (
                    'Sign in'
                  )}
                </button>

                {/* <p className="text-[11px] text-slate-400 text-center mt-2">
                  Access is restricted to authorized DevOps administrators.
                </p> */}
              </form>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-[#007dc6]/5 to-slate-50">
      {/* Fixed header */}
      <div className="fixed top-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-b border-border/60 shadow-sm">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="py-2 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img src={backfliptLogo} alt="Backflipt logo" className="w-8 h-8" />
              <h1 className="font-display font-bold text-lg md:text-xl text-slate-900">
                Backflipt
              </h1>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 6L9 4C9 3.46957 9.21071 2.96086 9.58579 2.58579C9.96086 2.21071 10.4696 2 11 2L18 2C18.5304 2 19.0391 2.21071 19.4142 2.58579C19.7893 2.96086 20 3.46957 20 4L20 20C20 20.5304 19.7893 21.0391 19.4142 21.4142C19.0391 21.7893 18.5304 22 18 22L11 22C10.4696 22 9.96086 21.7893 9.58579 21.4142C9.21071 21.0391 9 20.5304 9 20L9 18" />
                <path d="M5 12L15 12" />
                <path d="M12 9L15 12L12 15" />
              </svg>
              <span>Logout</span>
            </button>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 border-t border-border/60">
            <button
              type="button"
              onClick={() => setActiveTab('url-status')}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'url-status'
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              URL Status Monitor
            </button>
            {/* <button
              type="button"
              onClick={() => setActiveTab('lumen-agent')}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'lumen-agent'
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              Lumen Weather Agent
            </button> */}
            {/* <button
              type="button"
              onClick={() => setActiveTab('greeting-agent')}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'greeting-agent'
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              Greeting Agent
            </button> */}
            <button
              type="button"
              onClick={() => setActiveTab('my-weather-agent')}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'my-weather-agent'
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              My Orchestrator Agent
            </button>
          </div>
        </div>
      </div>

      {/* Content with padding to account for fixed header */}
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-6 lg:pb-8">
        {activeTab === 'url-status' ? (
          <>
            {/* Page heading */}
            <div className="mb-6 flex flex-col items-start gap-1">
              <h2 className="text-2xl md:text-3xl font-bold text-slate-900">
                AWS Environment Status Monitor
              </h2>
              <p className="text-slate-600 text-sm max-w-2xl">
                Monitor and track the status of your AWS environments in real-time with comprehensive hourly reports.
              </p>
            </div>

            {/* Tables */}
            <div className="space-y-6">
              <HourlyStatusTable
                data={hourlyData}
                loading={hourlyLoading}
                error={hourlyError}
                onFetch={handleFetchHourlyStatus}
              />
              <CurrentStatusTable />
            </div>
          </>
        ) : activeTab === 'lumen-agent' ? (
          <LumenAgentChat />
        ) : activeTab === 'greeting-agent' ? (
          <GreetingAgentChat />
        ) : (
          <WeatherAgentChat />
        )}
      </div>
    </div>
  );
}

export default App;
