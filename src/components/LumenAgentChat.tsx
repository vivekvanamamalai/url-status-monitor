import { useState, useRef, useEffect } from 'react';
import { sendLumenAgentMessage } from '../services/lumenAgentApi';

type MessageRole = 'user' | 'assistant';

interface ChatMessage {
  id: string;
  role: MessageRole;
  text: string;
  timestamp: Date;
}

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

/**
 * Formats markdown-like text for display in chat messages.
 * Handles: **bold**, • bullets, line breaks, and basic formatting.
 */
const FormattedMessage = ({ text }: { text: string }) => {
  // Split by double newlines for paragraphs
  const paragraphs = text.split(/\n\n+/);
  
  return (
    <div className="whitespace-pre-wrap break-words">
      {paragraphs.map((para, idx) => {
        // Check if paragraph starts with ** (bold header)
        const isBoldHeader = para.trim().startsWith('**') && para.includes('**\n');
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
        
        // Check if paragraph contains bullet points
        if (para.includes('•') || para.includes('- ')) {
          return <FormattedBulletList key={idx} text={para} />;
        }
        
        return <FormattedParagraph key={idx} text={para} />;
      })}
    </div>
  );
};

const FormattedParagraph = ({ text }: { text: string }) => {
  // Split by single newlines and process each line
  const lines = text.split('\n');
  
  return (
    <>
      {lines.map((line, idx) => {
        // Handle bold text **text**
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        
        return (
          <p key={idx} className={idx > 0 ? 'mt-1' : ''}>
            {parts.map((part, partIdx) => {
              if (part.startsWith('**') && part.endsWith('**')) {
                const boldText = part.slice(2, -2);
                return <strong key={partIdx} className="font-semibold">{boldText}</strong>;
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
        // Remove bullet markers (• or -)
        const cleanLine = line.replace(/^[•\-\*]\s*/, '').trim();
        if (!cleanLine) return null;
        
        // Handle bold text in list items
        const parts = cleanLine.split(/(\*\*[^*]+\*\*)/g);
        
        return (
          <li key={idx} className="flex items-start gap-2">
            <span className="text-slate-600 mt-0.5">•</span>
            <span>
              {parts.map((part, partIdx) => {
                if (part.startsWith('**') && part.endsWith('**')) {
                  const boldText = part.slice(2, -2);
                  return <strong key={partIdx} className="font-semibold">{boldText}</strong>;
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

const LumenAgentChat = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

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
      const { text: replyText } = await sendLumenAgentMessage(text);
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        text: replyText,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      const errorMessage: ChatMessage = {
        id: `error-${Date.now()}`,
        role: 'assistant',
        text: err instanceof Error ? err.message : 'Failed to get response. Please try again.',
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
      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <h2 className="text-2xl font-semibold text-slate-900 mb-2">{getGreeting()}</h2>
            <p className="text-slate-600 text-sm max-w-md leading-relaxed space-y-2">
              Welcome to Lumen Weather Agent!
              <br />
              Ask your questions about weather alerts, forecasts, and weather-related information.
              <br />
              <span className="italic text-slate-500">
                Try &quot;list all the available weather alert types&quot; or &quot;What&apos;s the weather forecast?&quot;
              </span>
            </p>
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
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-xl px-4 py-3 bg-slate-100 border border-border">
                  <div className="flex gap-1">
                    <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Error toast */}
      {error && (
        <div className="mx-4 mb-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Input area */}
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
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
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
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};

export default LumenAgentChat;
