"use client";

import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { streamChat } from "@/lib/vision/api";
import type { ChatMessage } from "@/lib/vision/types";
import { ChatMarkdown } from "@/components/vision/ChatMarkdown";
import { ToolCallsLog } from "@/components/vision/ToolCallsLog";
import {
  Bot,
  X,
  Send,
  Square,
  Sparkles,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Trash2,
  Maximize2,
  Minimize2,
  Terminal,
  Copy,
  Check,
  Database,
} from "lucide-react";

const TOOL_LABELS: Record<string, string> = {
  get_date_and_time: "Verifying System Time",
  search_intelligence: "Searching Hybrid Intel Archive",
  search_video_briefings: "Searching Video Transcripts",
  search_web: "Querying Exa Neural Index",
  get_latest_news_for_country: "Scanning Country Telemetry",
  get_latest_news_for_category: "Scanning Sector Telemetry",
  get_latest_news_for_source: "Scanning Outlet Telemetry",
  get_latest_news_for_importance: "Scanning Priority Threats",
  get_latest_news: "Querying Local Intelligence Database",
  get_earthquakes: "Checking Seismic Hazards",
  read_article_url: "Extracting Article Content",
  WikipediaQueryRun: "Querying Wikipedia Knowledge Base",
  wikipedia: "Querying Wikipedia Knowledge Base",
  ArxivQueryRun: "Scanning arXiv Research Papers",
  arxiv: "Scanning arXiv Research Papers",
  YahooFinanceNewsTool: "Querying Financial Telemetry",
  yahoo_finance_news: "Querying Financial Telemetry",
};

function formatToolLabel(name: string): string {
  return TOOL_LABELS[name] ?? name.replace(/_/g, " ");
}

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

const STARTER_PROMPTS = [
  {
    tag: "HYBRID RAG",
    prompt: "Summarize the highest-threat global dispatches from the past 24 hours.",
  },
  {
    tag: "GEOPOLITICS",
    prompt: "What major geopolitical or economic developments involve India right now?",
  },
  {
    tag: "SEISMIC",
    prompt: "Report active seismic events worldwide (M ≥ 2.5) and regional impact.",
  },
  {
    tag: "VIDEO + WEB",
    prompt: "Synthesize recent AI & semiconductor briefings across feeds and broadcast transcripts.",
  },
];

interface AgentDrawerProps {
  open: boolean;
  onClose: () => void;
  variant?: "drawer" | "studio";
  onOpenStudio?: () => void;
  pendingPrompt?: string | null;
  onClearPendingPrompt?: () => void;
}

export function AgentDrawer({
  open,
  onClose,
  variant = "drawer",
  onOpenStudio,
  pendingPrompt,
  onClearPendingPrompt,
}: AgentDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [maximized, setMaximized] = useState(false);
  const [threadId, setThreadId] = useState<string>(() => createId());

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const assistantIdRef = useRef<string | null>(null);
  const recognitionRef = useRef<unknown>(null);

  const isStudio = variant === "studio";

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input]);

  const updateAssistant = useCallback(
    (updater: (message: ChatMessage) => ChatMessage) => {
      const assistantId = assistantIdRef.current;
      if (!assistantId) return;

      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantId ? updater(message) : message
        )
      );
    },
    []
  );

  const stopGenerating = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    assistantIdRef.current = null;
  }, []);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || streaming) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const userMessage: ChatMessage = {
        id: createId(),
        role: "user",
        content: text,
      };
      const assistantMessage: ChatMessage = {
        id: createId(),
        role: "assistant",
        content: "",
        toolCalls: [],
        streamingStarted: false,
      };

      assistantIdRef.current = assistantMessage.id;
      setMessages((prev) => [...prev, userMessage, assistantMessage]);
      setInput("");
      setStreaming(true);

      try {
        await streamChat(
          text,
          (event) => {
            if (event.event === "on_tool_start") {
              updateAssistant((message) => ({
                ...message,
                toolCalls: [
                  ...(message.toolCalls ?? []),
                  {
                    id: createId(),
                    name: event.name,
                    label: formatToolLabel(event.name),
                    status: "running",
                  },
                ],
              }));
            }

            if (event.event === "on_tool_end") {
              updateAssistant((message) => {
                const toolCalls = [...(message.toolCalls ?? [])];
                const reverseIndex = [...toolCalls]
                  .reverse()
                  .findIndex(
                    (tool) =>
                      tool.name === event.name && tool.status === "running"
                  );

                if (reverseIndex >= 0) {
                  const index = toolCalls.length - 1 - reverseIndex;
                  toolCalls[index] = {
                    ...toolCalls[index],
                    status: "done",
                    output: event.output,
                  };
                }

                return { ...message, toolCalls };
              });
            }

            if (event.event === "on_chat_model_stream") {
              const token = event.data?.chunk?.content ?? "";
              if (!token) return;

              updateAssistant((message) => ({
                ...message,
                streamingStarted: true,
                content: message.content + token,
              }));
            }

            if (event.event === "error") {
              updateAssistant((current) => ({
                ...current,
                streamingStarted: true,
                content: current.content || event.message,
                error: true,
              }));
            }

            if (event.event === "trace") {
              updateAssistant((message) => ({
                ...message,
                trace: {
                  ttft_ms: event.ttft_ms,
                  total_ms: event.total_ms,
                  tools_used: event.tools_used,
                  input_tokens: event.input_tokens,
                  output_tokens: event.output_tokens,
                  thread_id: event.thread_id,
                },
              }));
            }
          },
          controller.signal,
          threadId
        );
      } catch (err) {
        if (controller.signal.aborted) {
          updateAssistant((current) => ({
            ...current,
            streamingStarted: true,
            content:
              current.content || "_Generation stopped by operator._",
            toolCalls: (current.toolCalls ?? []).map((t) =>
              t.status === "running" ? { ...t, status: "done" } : t
            ),
          }));
          return;
        }

        const message =
          err instanceof Error
            ? err.message
            : "An error occurred during query processing.";

        updateAssistant((current) => ({
          ...current,
          streamingStarted: true,
          content: current.content || message,
          error: true,
        }));
      } finally {
        setStreaming(false);
        assistantIdRef.current = null;
      }
    },
    [streaming, threadId, updateAssistant]
  );

  useEffect(() => {
    if (pendingPrompt && !streaming) {
      void sendMessage(pendingPrompt);
      onClearPendingPrompt?.();
    }
  }, [pendingPrompt, sendMessage, streaming, onClearPendingPrompt]);

  const toggleVoiceInput = () => {
    if (typeof window === "undefined") return;
    const SpeechRecognition =
      (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition: unknown })
        .webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("Voice input is not supported in this browser.");
      return;
    }

    if (isListening && recognitionRef.current) {
      (recognitionRef.current as { stop: () => void }).stop();
      setIsListening(false);
      return;
    }

    try {
      const recognition = new (SpeechRecognition as new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: (e: { results: Array<Array<{ transcript: string }>> }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      })();

      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = "en-US";

      recognition.onresult = (e) => {
        const transcript = e.results[0][0].transcript;
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
      recognitionRef.current = recognition;
      setIsListening(true);
    } catch (err) {
      console.error(err);
      setIsListening(false);
    }
  };

  const speakMessage = (msgId: string, text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const cleanText = text.replace(/[*#_`~]/g, "");
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 1.05;

    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);

    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  const copyMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (streaming) {
      stopGenerating();
    } else {
      void sendMessage(input);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!streaming) {
        void sendMessage(input);
      }
    }
  };

  if (!open) return null;

  return (
    <>
      {!isStudio && (
        <div
          className={`fixed inset-0 bg-black/65 backdrop-blur-xs z-30 ${
            maximized ? "block" : "lg:hidden"
          }`}
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={
          isStudio
            ? "flex-1 flex flex-col h-full overflow-hidden bg-[#04060b] vision-grid-bg"
            : `border-l border-white/[0.07] bg-[#060912]/95 backdrop-blur-2xl flex flex-col z-40 transition-all duration-200 shrink-0 shadow-2xl ${
                maximized
                  ? "fixed inset-y-0 right-0 w-full md:w-[780px]"
                  : "fixed inset-y-0 right-0 w-full sm:w-[440px] lg:static lg:w-[440px]"
              }`
        }
      >
        {/* Header */}
        <div className="h-12 px-4 sm:px-5 border-b border-white/[0.06] bg-[#050811]/90 backdrop-blur-xl flex items-center justify-between shrink-0 select-none">
          <div className="flex items-center gap-2.5 text-slate-100">
            <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
              <Bot className="w-4 h-4 text-sky-400" />
            </div>
            <div className="flex items-center gap-2.5">
              <span className="font-display font-bold text-white tracking-wide text-xs uppercase">
                {isStudio ? "Analyst Research Studio" : "Vision Copilot"}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.06] text-[10px] text-slate-400 font-mono">
                <Database className="w-2.5 h-2.5 text-emerald-400" />
                Hybrid CRAG
              </span>
              {streaming && (
                <span className="inline-flex items-center gap-1 text-[10px] text-sky-300 font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-ping" />
                  LIVE
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  stopGenerating();
                  setMessages([]);
                  setThreadId(createId());
                }}
                title="Start New Thread"
                aria-label="Start New Thread"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            {!isStudio && onOpenStudio && (
              <button
                type="button"
                onClick={onOpenStudio}
                title="Open Full Analyst Studio"
                aria-label="Open Full Analyst Studio"
                className="p-1.5 rounded-lg text-slate-400 hover:text-sky-300 hover:bg-white/[0.06] transition-colors cursor-pointer hidden md:inline-flex"
              >
                <Sparkles className="w-4 h-4 text-sky-400" />
              </button>
            )}

            {!isStudio && (
              <button
                type="button"
                onClick={() => setMaximized(!maximized)}
                title={maximized ? "Dock Drawer" : "Expand Drawer"}
                aria-label={maximized ? "Dock Drawer" : "Expand Drawer"}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer hidden md:inline-flex"
              >
                {maximized ? (
                  <Minimize2 className="w-4 h-4 text-sky-400" />
                ) : (
                  <Maximize2 className="w-4 h-4 text-sky-400" />
                )}
              </button>
            )}

            {!isStudio && (
              <button
                type="button"
                onClick={onClose}
                title="Close Copilot"
                aria-label="Close Copilot"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Messages Column */}
        <div className="flex-1 overflow-y-auto px-4 py-5">
          <div
            className={`${
              isStudio ? "max-w-4xl mx-auto" : "w-full"
            } space-y-4`}
          >
            {messages.length === 0 ? (
              <div
                className={`flex flex-col items-center justify-center text-center ${
                  isStudio ? "py-14" : "py-8"
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-sky-500/12 border border-sky-500/30 flex items-center justify-center mb-4 shadow-[0_0_28px_rgba(56,189,248,0.16)]">
                  <Sparkles className="w-6 h-6 text-sky-400" />
                </div>
                <h3 className="font-display font-bold text-white text-base sm:text-lg mb-1.5">
                  VISION Intelligence Analyst
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 max-w-md mb-6 leading-relaxed">
                  Powered by LangGraph CRAG with Hybrid FTS5 + Qdrant retrieval, broadcast transcript search, Exa neural search, arXiv, Wikipedia &amp; USGS telemetry.
                </p>

                <div
                  className={`grid gap-2.5 w-full ${
                    isStudio ? "grid-cols-1 sm:grid-cols-2 max-w-2xl" : "grid-cols-1"
                  }`}
                >
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.prompt}
                      type="button"
                      disabled={streaming}
                      onClick={() => void sendMessage(item.prompt)}
                      className="text-left bg-[#090e1a] hover:bg-[#0e1526] border border-white/[0.08] hover:border-sky-500/40 rounded-xl p-3.5 transition-all cursor-pointer group space-y-1"
                    >
                      <span className="inline-block text-[9px] font-mono font-semibold tracking-wider text-sky-400 uppercase">
                        {item.tag}
                      </span>
                      <div className="text-xs sm:text-[13px] font-medium text-slate-200 group-hover:text-white leading-snug">
                        {item.prompt}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message, idx) => {
                const isLast = idx === messages.length - 1;
                const hasTools =
                  message.role === "assistant" &&
                  (message.toolCalls?.length ?? 0) > 0;
                const showStream =
                  message.role === "assistant" && Boolean(message.content);
                const showThinking =
                  message.role === "assistant" &&
                  !message.streamingStarted &&
                  !hasTools &&
                  isLast &&
                  streaming;

                return (
                  <div
                    key={message.id}
                    className={`flex ${
                      message.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`rounded-2xl p-4 text-sm leading-relaxed border shadow-md ${
                        isStudio ? "max-w-[85%]" : "max-w-[95%]"
                      } ${
                        message.role === "user"
                          ? "bg-sky-500/14 text-slate-100 border-sky-500/30 font-medium"
                          : message.error
                            ? "bg-rose-950/35 text-rose-200 border-rose-500/40"
                            : "bg-[#090e1a] text-slate-100 border-white/[0.08]"
                      }`}
                    >
                      {message.role === "assistant" && message.content && (
                        <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2 mb-3 text-xs text-slate-400 font-mono">
                          <span className="font-semibold text-sky-400 flex items-center gap-1.5 text-[10px] tracking-wider uppercase">
                            <Terminal className="w-3.5 h-3.5" />
                            Analyst Briefing
                          </span>
                          <div className="flex items-center gap-2.5 font-sans">
                            <button
                              type="button"
                              onClick={() =>
                                void copyMessage(message.id, message.content)
                              }
                              className="text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer text-[11px] font-medium"
                            >
                              {copiedMsgId === message.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="text-emerald-300">
                                    Copied
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                speakMessage(message.id, message.content)
                              }
                              className="text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer text-[11px] font-medium"
                            >
                              {speakingMsgId === message.id ? (
                                <>
                                  <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                                  <span className="text-rose-400">Stop</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                                  <span>Speak</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}

                      {hasTools && (
                        <ToolCallsLog tools={message.toolCalls ?? []} />
                      )}

                      {showStream &&
                        (message.error ? (
                          <p className="text-sm leading-relaxed m-0">
                            {message.content}
                          </p>
                        ) : (
                          <ChatMarkdown content={message.content} />
                        ))}

                      {message.role === "assistant" && message.trace && (
                        <div className="mt-3 pt-2 border-t border-white/[0.06] flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono text-slate-400">
                          <span>
                            TTFT {(message.trace.ttft_ms / 1000).toFixed(2)}s
                          </span>
                          <span>
                            Total {(message.trace.total_ms / 1000).toFixed(2)}s
                          </span>
                          <span>
                            {message.trace.tools_used}{" "}
                            {message.trace.tools_used === 1 ? "tool" : "tools"}
                          </span>
                          {(message.trace.input_tokens ?? 0) +
                            (message.trace.output_tokens ?? 0) >
                            0 && (
                            <span>
                              {(message.trace.input_tokens ?? 0) +
                                (message.trace.output_tokens ?? 0)}{" "}
                              tok
                            </span>
                          )}
                        </div>
                      )}

                      {message.role === "user" && message.content}

                      {showThinking && (
                        <span className="inline-flex items-center gap-2 text-sky-400 text-xs font-mono font-semibold">
                          <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping" />
                          <span>RETRIEVING TELEMETRY &amp; SOURCES...</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Composer */}
        <div className="p-3 sm:px-4 border-t border-white/[0.06] bg-[#050811]/90 shrink-0">
          <form
            onSubmit={handleSubmit}
            className={isStudio ? "max-w-4xl mx-auto" : "w-full"}
          >
            <div className="flex items-end gap-2 bg-[#090e1a] border border-white/[0.08] rounded-2xl p-1.5 focus-within:border-sky-500/50 focus-within:ring-1 focus-within:ring-sky-500/20 shadow-lg">
              <button
                type="button"
                onClick={toggleVoiceInput}
                title={isListening ? "Stop Voice Input" : "Voice Dictation"}
                aria-label={isListening ? "Stop Voice Input" : "Voice Dictation"}
                className={`p-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
                  isListening
                    ? "bg-rose-500/20 text-rose-400"
                    : "text-slate-400 hover:text-white hover:bg-white/[0.05]"
                }`}
              >
                {isListening ? (
                  <MicOff className="w-4 h-4 animate-pulse text-rose-400" />
                ) : (
                  <Mic className="w-4 h-4 text-sky-400" />
                )}
              </button>

              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isListening
                    ? "Listening..."
                    : "Ask about dispatches, regions, threats, or transcripts..."
                }
                rows={1}
                disabled={streaming}
                className="flex-1 bg-transparent text-slate-100 text-xs sm:text-[13px] focus:outline-none resize-none px-1.5 py-2 placeholder:text-slate-500 font-sans max-h-32 overflow-y-auto"
              />

              {streaming ? (
                <button
                  type="submit"
                  title="Stop generating"
                  aria-label="Stop generating"
                  className="p-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 transition-colors cursor-pointer shrink-0"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  title="Send prompt"
                  aria-label="Send prompt"
                  className="p-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer font-semibold shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="mt-1.5 px-1 flex items-center justify-between text-[10px] text-slate-600 font-mono">
              <span>Enter to send · Shift+Enter for newline</span>
              <span>⌘K Command · C Copilot</span>
            </div>
          </form>
        </div>
      </aside>
    </>
  );
}
