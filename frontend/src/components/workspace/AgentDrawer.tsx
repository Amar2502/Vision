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
  Sparkles,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Trash2,
  Maximize2,
  Minimize2,
  Terminal,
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
  "What are the top breaking global news dispatches today?",
  "Synthesize key geopolitical developments in India.",
  "Report on active earthquakes and seismic hazards (M ≥ 2.5).",
  "Fetch latest AI and technology intelligence dispatches.",
];

interface AgentDrawerProps {
  open: boolean;
  onClose: () => void;
  pendingPrompt?: string | null;
  onClearPendingPrompt?: () => void;
}

export function AgentDrawer({
  open,
  onClose,
  pendingPrompt,
  onClearPendingPrompt,
}: AgentDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [maximized, setMaximized] = useState(false);
  const [threadId, setThreadId] = useState<string>(() => createId());

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const assistantIdRef = useRef<string | null>(null);
  const recognitionRef = useRef<unknown>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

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
        if (controller.signal.aborted) return;

        const message =
          err instanceof Error ? err.message : "An error occurred during query processing.";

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
      (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition;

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

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(input);
    }
  };

  if (!open) return null;

  return (
    <aside
      className={`border-l border-white/[0.06] bg-[#070a11] flex flex-col z-30 transition-all duration-200 shrink-0 shadow-2xl ${
        maximized
          ? "absolute inset-y-0 right-0 w-full md:w-[720px]"
          : "w-88 sm:w-[420px]"
      }`}
    >
      {/* Drawer Header */}
      <div className="h-14 px-4 border-b border-white/[0.06] bg-[#070a11]/90 backdrop-blur-xl flex items-center justify-between shrink-0 select-none">
        <div className="flex items-center gap-2.5 text-slate-100 font-semibold text-sm">
          <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
            <Bot className="w-4 h-4 text-sky-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-white tracking-wide text-xs">Vision Agent</span>
              {streaming && (
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-ping" />
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setThreadId(createId());
              }}
              title="Clear Conversation History"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setMaximized(!maximized)}
            title={maximized ? "Default Width" : "Expand Full Width"}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer hidden md:inline-block"
          >
            {maximized ? (
              <Minimize2 className="w-4 h-4 text-cyan-400" />
            ) : (
              <Maximize2 className="w-4 h-4 text-cyan-400" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close Panel"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Messages Scroll Area (Spacious, High Contrast) */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-5">
            <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mb-3 shadow-md">
              <Sparkles className="w-6 h-6 text-cyan-400" />
            </div>
            <h3 className="font-bold text-white text-base mb-1 font-mono">
              AI INTEL ANALYST CO-PILOT
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 max-w-sm mb-6 leading-relaxed">
              Equipped with real-time Exa Web Search, Wikipedia, arXiv, financial telemetry, and local SQLite dispatches.
            </p>
            <div className="space-y-2 w-full max-w-sm">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={streaming}
                  onClick={() => void sendMessage(prompt)}
                  className="w-full text-left text-xs sm:text-sm font-medium text-slate-200 bg-slate-900/90 hover:bg-slate-900 border border-slate-700/80 hover:border-cyan-500/50 rounded-xl p-3 transition-all cursor-pointer shadow-sm"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) => {
            const showToolCalls =
              message.role === "assistant" &&
              !message.streamingStarted &&
              (message.toolCalls?.length ?? 0) > 0;
            const showStream =
              message.role === "assistant" &&
              message.streamingStarted &&
              Boolean(message.content);
            const showThinking =
              message.role === "assistant" &&
              !message.streamingStarted &&
              (message.toolCalls?.length ?? 0) === 0 &&
              streaming;

            return (
              <div
                key={message.id}
                className={`flex ${
                  message.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[92%] rounded-2xl p-4 text-sm leading-relaxed border shadow-md ${
                    message.role === "user"
                      ? "bg-slate-800 text-white border-slate-700 font-medium"
                      : message.error
                        ? "bg-rose-950/40 text-rose-200 border-rose-800"
                        : "bg-slate-900/95 text-slate-100 border-slate-800"
                  }`}
                >
                  {message.role === "assistant" && message.content && (
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-3 text-xs text-slate-400 font-mono">
                      <span className="font-bold text-cyan-400 flex items-center gap-1.5">
                        <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                        ANALYST BRIEFING
                      </span>
                      <button
                        type="button"
                        onClick={() => speakMessage(message.id, message.content)}
                        className="text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer font-sans text-xs font-semibold"
                      >
                        {speakingMsgId === message.id ? (
                          <>
                            <VolumeX className="w-4 h-4 text-rose-400" />
                            <span className="text-rose-400">Stop</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-4 h-4 text-cyan-400" />
                            <span>Read Aloud</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {showToolCalls && (
                    <ToolCallsLog tools={message.toolCalls ?? []} />
                  )}

                  {showStream && (
                    message.error ? (
                      message.content
                    ) : (
                      <ChatMarkdown content={message.content} />
                    )
                  )}

                  {message.role === "assistant" && message.trace && (
                    <div className="mt-3 pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-400">
                      <span>TTFT {(message.trace.ttft_ms / 1000).toFixed(2)}s</span>
                      <span>Total {(message.trace.total_ms / 1000).toFixed(2)}s</span>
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
                    <span className="inline-flex items-center gap-2 text-cyan-400 text-xs font-mono font-bold">
                      <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                      <span>QUERYING SATELLITE & INTEL FEEDS...</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Box */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-white/[0.06] bg-[#070a11] shrink-0"
      >
        <div className="flex items-center gap-2 bg-slate-900/60 border border-white/[0.08] rounded-2xl p-1.5 focus-within:border-sky-500/50 focus-within:ring-1 focus-within:ring-sky-500/20 shadow-lg">
          <button
            type="button"
            onClick={toggleVoiceInput}
            title={isListening ? "Stop Voice Input" : "Voice Dictation"}
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              isListening
                ? "bg-rose-500/20 text-rose-400"
                : "text-slate-400 hover:text-white"
            }`}
          >
            {isListening ? (
              <MicOff className="w-4 h-4 animate-pulse text-rose-400" />
            ) : (
              <Mic className="w-4 h-4 text-sky-400" />
            )}
          </button>

          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isListening
                ? "Listening..."
                : "Ask about news, geopolitical events, threats..."
            }
            rows={1}
            disabled={streaming}
            className="flex-1 bg-transparent text-slate-100 text-xs focus:outline-none resize-none px-2 py-1 placeholder:text-slate-500 font-sans"
          />

          <button
            type="submit"
            disabled={streaming || !input.trim()}
            className="p-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-black disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-sm font-semibold"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </aside>
  );
}
