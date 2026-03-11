import { useState, useRef, useEffect } from 'react';
import {
  sendWeatherAgentMessage,
  fetchScopeSummary,
  type SubAgentCall,
} from '../services/weatherAgentApi';

type MessageRole = 'user' | 'assistant';

interface ChatMessage {
  id: string;
  role: MessageRole;
  text: string;
  timestamp: Date;
  subAgentCalls?: SubAgentCall[];
}

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

/**
 * Formats markdown-like text for display in chat messages.
 */
const FormattedMessage = ({ text }: { text: string }) => {
  const paragraphs = text.split(/\n\n+/);

  return (
    <div className="whitespace-pre-wrap break-words">
      {paragraphs.map((para, idx) => {
        const isBoldHeader =
          para.trim().startsWith('**') && para.includes('**\n');
        if (isBoldHeader) {
          const [header, ...rest] = para.split('**\n');
          const headerText = header.replace(/\*\*/g, '').trim();
          const content = rest.join('**\n');

          return (
            <div key={idx} className={idx > 0 ? 'mt-3' : ''}>
              <h3 className="font-semibold text-slate-900 mb-1">{headerText}</h3>
              <FormattedParagraph text={content} />
            </div>
          );
        }

        if (para.includes('•') || para.includes('- ')) {
          return <FormattedBulletList key={idx} text={para} />;
        }

        return <FormattedParagraph key={idx} text={para} />;
      })}
    </div>
  );
};

const FormattedParagraph = ({ text }: { text: string }) => {
  const lines = text.split('\n');

  return (
    <>
      {lines.map((line, idx) => {
        const parts = line.split(/(\*\*[^*]+\*\*)/g);

        return (
          <p key={idx} className={idx > 0 ? 'mt-1' : ''}>
            {parts.map((part, partIdx) => {
              if (part.startsWith('**') && part.endsWith('**')) {
                const boldText = part.slice(2, -2);
                return (
                  <strong key={partIdx} className="font-semibold">
                    {boldText}
                  </strong>
                );
              }
              return <span key={partIdx}>{part}</span>;
            })}
          </p>
        );
      })}
    </>
  );
};

const FormattedBulletList = ({ text }: { text: string }) => {
  const lines = text.split('\n').filter((line) => line.trim());

  return (
    <ul className="list-none space-y-1">
      {lines.map((line, idx) => {
        const cleanLine = line.replace(/^[•\-\*]\s*/, '').trim();
        if (!cleanLine) return null;

        const parts = cleanLine.split(/(\*\*[^*]+\*\*)/g);

        return (
          <li key={idx} className="flex items-start gap-2">
            <span className="text-slate-600 mt-0.5">•</span>
            <span>
              {parts.map((part, partIdx) => {
                if (part.startsWith('**') && part.endsWith('**')) {
                  const boldText = part.slice(2, -2);
                  return (
                    <strong key={partIdx} className="font-semibold">
                      {boldText}
                    </strong>
                  );
                }
                return <span key={partIdx}>{part}</span>;
              })}
            </span>
          </li>
        );
      })}
    </ul>
  );
};

const SubAgentCallsSection = ({ calls }: { calls: SubAgentCall[] }) => {
  const [expanded, setExpanded] = useState(false);

  if (!calls || calls.length === 0) return null;

  return (
    <div className="mt-3 pt-3 border-t border-slate-200">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="text-xs font-medium text-slate-500 hover:text-slate-700 flex items-center gap-1"
      >
        {expanded ? (
          <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
              clipRule="evenodd"
            />
          </svg>
        ) : (
          <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
              clipRule="evenodd"
            />
          </svg>
        )}
        Sub-agent responses ({calls.length})
      </button>
      {expanded && (
        <div className="mt-2 space-y-2">
          {calls.map((c, i) => (
            <div
              key={`${c.agent_id}-${i}`}
              className="text-xs bg-slate-50 rounded-lg p-2 border border-slate-100"
            >
              <span className="font-medium text-slate-700">
                {c.agent_name || c.agent_id}
              </span>
              {c.error && (
                <p className="mt-1 text-red-600">{c.error}</p>
              )}
              {c.response && (
                <p className="mt-1 text-slate-600 line-clamp-4">{c.response}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const WeatherAgentChat = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scopeSummary, setScopeSummary] = useState<string>('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fetchScopeSummary().then(setScopeSummary).catch(() => setScopeSummary(''));
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || sending) return;

    setInput('');
    setError(null);

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMessage]);
    setSending(true);

    try {
      const { text: replyText, subAgentCalls } =
        await sendWeatherAgentMessage(text);
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        text: replyText,
        timestamp: new Date(),
        subAgentCalls,
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      const errorMessage: ChatMessage = {
        id: `error-${Date.now()}`,
        role: 'assistant',
        text:
          err instanceof Error
            ? err.message
            : 'Failed to get response. Please try again.',
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-12rem)] min-h-[400px] bg-white rounded-xl border border-border shadow-card overflow-hidden">
      <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <h2 className="text-2xl font-semibold text-slate-900 mb-2">
              {getGreeting()}
            </h2>
            <p className="text-slate-600 text-sm max-w-md">
              Welcome to My Orchestrator Agent. I route your questions to
              specialized sub-agents—ask anything within their scope.
            </p>
            {scopeSummary && (
              <p className="mt-3 text-slate-500 text-xs max-w-md">
                {scopeSummary}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4 max-w-2xl mx-auto">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm ${
                    msg.role === 'user'
                      ? 'bg-primary-600 text-white'
                      : 'bg-slate-100 text-slate-800 border border-border'
                  }`}
                >
                  <FormattedMessage text={msg.text} />
                   {/* Uncomment this to see the sub-agent calls  */}
                  {msg.role === 'assistant' && msg.subAgentCalls && (
                    <SubAgentCallsSection calls={msg.subAgentCalls} />
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-xl px-4 py-3 bg-slate-100 border border-border">
                  <div className="flex gap-1">
                    <span
                      className="w-2 h-2 rounded-full bg-slate-400 animate-bounce"
                      style={{ animationDelay: '0ms' }}
                    />
                    <span
                      className="w-2 h-2 rounded-full bg-slate-400 animate-bounce"
                      style={{ animationDelay: '150ms' }}
                    />
                    <span
                      className="w-2 h-2 rounded-full bg-slate-400 animate-bounce"
                      style={{ animationDelay: '300ms' }}
                    />
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {error && (
        <div className="mx-4 mb-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      <div className="p-4 border-t border-border bg-slate-50/50">
        <div className="max-w-2xl mx-auto flex gap-2">
          <div className="flex-1 flex items-center gap-2 rounded-xl border border-border bg-white px-4 py-2.5 shadow-sm focus-within:ring-2 focus-within:ring-primary-500 focus-within:border-primary-500">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="How can I help you today?"
              rows={1}
              className="flex-1 resize-none bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none min-h-[24px] max-h-32 py-1"
              disabled={sending}
            />
            <button
              type="button"
              className="flex-shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              aria-label="Add attachment"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 4v16m8-8H4"
                />
              </svg>
            </button>
          </div>
          <button
            type="button"
            onClick={handleSend}
            disabled={!input.trim() || sending}
            className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-full bg-slate-800 text-white hover:bg-slate-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors shadow-sm"
            aria-label="Send message"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};

export default WeatherAgentChat;
