import { Bot, Loader2, Send, Sparkles, User, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface ChatBotProps {
  isOpen: boolean;
  onClose: () => void;
}

const MAX_MESSAGES_PER_DAY = 3;

const INLINE_TOKEN_RE =
  /(\*\*(?!\s)[^*]+?(?<!\s)\*\*|`[^`]+`|\*(?!\s|\*)[^*\n]+?(?<!\s|\*)\*)/g;

const renderInline = (text: string, prefix: string): React.ReactNode[] => {
  const parts = text.split(INLINE_TOKEN_RE);
  return parts.map((part, i) => {
    const key = `${prefix}-${i}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={key} className="text-brand-50 font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={key}
          className="bg-brand-700/50 text-accent px-1.5 py-0.5 rounded text-xs border border-brand-700"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
};

/**
 * Renders markdown safely as React nodes (eliminates dangerouslySetInnerHTML XSS).
 * Handles headings (###), bullet/numbered lists, bold, italic, and inline code
 * without letting list-marker asterisks collide with bold markers.
 */
const SafeMarkdown: React.FC<{ content: string }> = React.memo(({ content }) => {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];
  let listType: "ul" | "ol" | null = null;
  let listItems: string[] = [];

  const flushList = (keyIdx: number) => {
    if (!listType || listItems.length === 0) return;
    const Tag = listType;
    const listClass =
      listType === "ul"
        ? "list-disc pl-4 space-y-1.5 my-2"
        : "list-decimal pl-4 space-y-1.5 my-2";
    blocks.push(
      <Tag key={`list-${keyIdx}`} className={listClass}>
        {listItems.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInline(item, `li-${keyIdx}-${idx}`)}
          </li>
        ))}
      </Tag>,
    );
    listType = null;
    listItems = [];
  };

  lines.forEach((line, i) => {
    const bulletMatch = line.match(/^\s*[-*]\s+(.+)$/);
    if (bulletMatch) {
      if (listType !== "ul") flushList(i);
      listType = "ul";
      listItems.push(bulletMatch[1]);
      return;
    }

    const orderedMatch = line.match(/^\s*\d+\.\s+(.+)$/);
    if (orderedMatch) {
      if (listType !== "ol") flushList(i);
      listType = "ol";
      listItems.push(orderedMatch[1]);
      return;
    }

    flushList(i);

    const trimmed = line.trim();
    if (!trimmed) return;

    const headingMatch = trimmed.match(/^###\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <strong
          key={`h-${i}`}
          className="block mt-3 mb-1 text-accent text-base"
        >
          {renderInline(headingMatch[1], `h-${i}`)}
        </strong>,
      );
      return;
    }

    blocks.push(
      <p key={`p-${i}`} className="leading-relaxed">
        {renderInline(trimmed, `p-${i}`)}
      </p>,
    );
  });

  flushList(lines.length);

  return <div className="space-y-2">{blocks}</div>;
});

SafeMarkdown.displayName = "SafeMarkdown";

const ChatBot: React.FC<ChatBotProps> = ({ isOpen, onClose }) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "Hi! I'm Adhi's digital assistant. Ask me anything about his projects, experience, or skills!",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messageCount, setMessageCount] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const today = new Date().toISOString().split("T")[0];
    try {
      const storedData = localStorage.getItem("chat_limit_data");
      if (storedData) {
        const { date, count } = JSON.parse(storedData);
        if (date === today && typeof count === "number") {
          setMessageCount(count);
          return;
        }
      }
      localStorage.setItem(
        "chat_limit_data",
        JSON.stringify({ date: today, count: 0 }),
      );
    } catch {
      // Ignore storage failures in private browsing contexts
    }
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const generateResponse = async (history: Message[], userMsg: string) => {
    try {
      setLoading(true);
      const response = await fetch("/.netlify/functions/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, userMsg }),
      });

      if (!response.ok) {
        throw new Error("Network response was not ok");
      }

      const data = await response.json();
      const aiText =
        data.text ||
        "I'm sorry, I couldn't process that. Try asking about Adhi's RAG system!";
      setMessages((prev) => [...prev, { role: "assistant", content: aiText }]);
    } catch (err) {
      console.error("Chat API Error:", err);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "I'm having trouble connecting to my brain. Please try again later!",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading || messageCount >= MAX_MESSAGES_PER_DAY) {
      return;
    }

    const userMsg = input.trim();
    const history = messages;
    setMessages((prev) => [...prev, { role: "user", content: userMsg }]);
    setInput("");

    const newCount = messageCount + 1;
    setMessageCount(newCount);
    const today = new Date().toISOString().split("T")[0];
    try {
      localStorage.setItem(
        "chat_limit_data",
        JSON.stringify({ date: today, count: newCount }),
      );
    } catch {
      // Ignore storage errors
    }

    generateResponse(history, userMsg);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-label="Adhi's AI assistant"
      className="fixed bottom-8 right-8 w-[90vw] md:w-[400px] h-[600px] max-h-[80vh] bg-brand-900 border border-brand-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden z-[100] font-sans"
    >
      {/* Header */}
      <div className="p-4 bg-brand-800 flex items-center justify-between text-brand-50 border-b border-brand-700">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-brand-700 rounded-lg flex items-center justify-center">
            <Sparkles size={16} className="text-accent" />
          </div>
          <div>
            <h3 className="font-bold text-sm leading-none">Adhi&apos;s AI</h3>
            <span className="text-[10px] text-brand-400">Assistant</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          className="hover:bg-brand-700 p-1 rounded-md transition-colors text-brand-400 hover:text-brand-50"
        >
          <X size={20} />
        </button>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        data-lenis-prevent="true"
        className="flex-grow p-4 space-y-4 overflow-y-auto bg-brand-900 custom-scrollbar"
      >
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex gap-3 ${m.role === "user" ? "flex-row-reverse" : ""}`}
          >
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${m.role === "user" ? "bg-brand-100 text-brand-900" : "bg-brand-800 border border-brand-700 text-brand-300"}`}
            >
              {m.role === "user" ? <User size={14} /> : <Bot size={14} />}
            </div>
            <div
              className={`max-w-[80%] p-3 rounded-2xl text-sm ${m.role === "user" ? "bg-brand-100 text-brand-900 rounded-tr-none" : "bg-brand-800 text-brand-200 border border-brand-700 rounded-tl-none"}`}
            >
              <SafeMarkdown content={m.content} />
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-brand-800 border border-brand-700 flex items-center justify-center shrink-0 text-brand-300">
              <Bot size={14} />
            </div>
            <div className="bg-brand-800 border border-brand-700 p-3 rounded-2xl flex items-center gap-2">
              <Loader2 className="animate-spin text-accent" size={16} />
              <span className="text-sm text-brand-400">Thinking...</span>
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="p-4 bg-brand-900 border-t border-brand-800">
        {messageCount >= MAX_MESSAGES_PER_DAY && (
          <div className="text-xs text-brand-400 text-center mb-3 bg-brand-800 py-2 rounded-lg border border-brand-700">
            You&apos;ve reached the limit of {MAX_MESSAGES_PER_DAY} messages for
            today.
          </div>
        )}
        <form onSubmit={handleSubmit} className="relative">
          <input
            type="text"
            aria-label="Ask about Adhi's projects"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              messageCount >= MAX_MESSAGES_PER_DAY
                ? "Daily limit reached"
                : "Ask about my projects..."
            }
            disabled={messageCount >= MAX_MESSAGES_PER_DAY}
            className="w-full bg-brand-800 border border-brand-700 rounded-xl px-4 py-3 text-sm text-brand-50 focus:outline-none focus:border-accent transition-all pr-12 placeholder:text-brand-500 disabled:opacity-50 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            aria-label="Send message"
            disabled={
              !input.trim() || loading || messageCount >= MAX_MESSAGES_PER_DAY
            }
            className="absolute right-2 top-2 p-1.5 bg-brand-100 hover:bg-white disabled:opacity-50 disabled:bg-brand-800 rounded-lg transition-colors"
          >
            <Send size={18} className="text-brand-900" />
          </button>
        </form>
      </div>
    </div>
  );
};

export default ChatBot;
