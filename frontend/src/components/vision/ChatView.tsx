"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { streamChat } from "@/lib/vision/api";
import { soundFx } from "@/lib/vision/sound";
import type { ChatMessage } from "@/lib/vision/types";
import { ChatMarkdown } from "@/components/vision/ChatMarkdown";
import { ToolCallsLog } from "@/components/vision/ToolCallsLog";
import { Bot, Mic, MicOff, Volume2, VolumeX, Send, Sparkles } from "lucide-react";

const TOOL_LABELS: Record<string, string> = {
  get_date_and_time: "Checking System Time",
  search_intelligence: "Searching Hybrid Intel Archive",
  search_video_briefings: "Searching Video Transcripts",
  search_web: "Searching Web Index",
  get_latest_news_for_country: "Fetching Country News",
  get_latest_news_for_category: "Fetching Category News",
  get_latest_news_for_source: "Fetching Outlet Feeds",
  get_latest_news_for_importance: "Fetching Priority Stories",
  get_latest_news: "Searching Local News Database",
  get_earthquakes: "Checking Seismic Hazards",
  read_article_url: "Extracting Article Content",
  WikipediaQueryRun: "Querying Wikipedia",
  wikipedia: "Querying Wikipedia",
  ArxivQueryRun: "Searching arXiv Papers",
  arxiv: "Searching arXiv Papers",
  YahooFinanceNewsTool: "Fetching Market Telemetry",
  yahoo_finance_news: "Fetching Market Telemetry",
};

function formatToolLabel(name: string): string {
  return TOOL_LABELS[name] ?? name.replace(/_/g, " ");
}

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

const STARTER_PROMPTS = [
  "What are the top breaking global news stories in the last 24 hours?",
  "Summarize key geopolitical news in India.",
  "What major earthquakes or seismic hazards occurred recently?",
  "Fetch recent technology and artificial intelligence news.",
];

interface ChatViewProps {
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
}

export function ChatView({ initialPrompt, onClearInitialPrompt }: ChatViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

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

              updateAssistant((message) => {
                if (!message.streamingStarted) {
                  soundFx.playAlert();
                }
                return {
                  ...message,
                  streamingStarted: true,
                  content: message.content + token,
                };
              });
            }

            if (event.event === "error") {
              updateAssistant((current) => ({
                ...current,
                streamingStarted: true,
                content: current.content || event.message,
                error: true,
              }));
            }
          },
          controller.signal
        );
      } catch (err) {
        if (controller.signal.aborted) return;

        const message =
          err instanceof Error ? err.message : "Something went wrong.";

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
    [streaming, updateAssistant]
  );

  useEffect(() => {
    if (initialPrompt && !streaming) {
      void sendMessage(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [initialPrompt, sendMessage, streaming, onClearInitialPrompt]);

  const toggleVoiceInput = () => {
    if (typeof window === "undefined") return;
    const SpeechRecognition =
      (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("Web Speech API is not supported in this browser.");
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
    soundFx.playClick();
    void sendMessage(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      soundFx.playClick();
      void sendMessage(input);
    }
  };

  return (
    <section className="vision-card flex flex-col h-[calc(100vh-140px)] min-h-[540px] overflow-hidden">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-3 p-4 border-b border-white/10 bg-gray-900/50">
        <div className="flex items-center gap-2.5">
          <Bot className="w-5 h-5 text-emerald-400 shrink-0" />
          <div>
            <h2 className="text-sm font-semibold text-white m-0">
              Vision Intelligence Agent
            </h2>
            <p className="text-xs text-gray-400 m-0">
              Ask questions about live news, geopolitical events, web search, or research
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {streaming ? (
            <span className="text-xs text-emerald-400 font-medium py-1 px-3 rounded-full bg-emerald-500/10 border border-emerald-500/20">
              Streaming Response...
            </span>
          ) : (
            <span className="text-xs text-gray-400 py-1 px-3 rounded-full bg-gray-950 border border-white/10">
              Ready
            </span>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <div className="w-10 h-10 rounded-xl bg-gray-900 border border-white/10 flex items-center justify-center mb-3">
              <Sparkles className="w-5 h-5 text-emerald-400" />
            </div>
            <h3 className="text-sm font-semibold text-white mb-1">
              Start an Intelligence Briefing
            </h3>
            <p className="text-xs text-gray-400 max-w-md mb-6 leading-relaxed">
              Vision Agent queries your local news corpus, live web search, Wikipedia, arXiv, and financial news to provide clear briefings.
            </p>
            <div className="flex flex-wrap gap-2 justify-center max-w-2xl">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={streaming}
                  onClick={() => {
                    soundFx.playClick();
                    void sendMessage(prompt);
                  }}
                  className="text-left text-xs text-gray-300 bg-gray-900 border border-white/10 hover:border-gray-700 hover:text-white rounded-lg px-3.5 py-2.5 transition-all cursor-pointer"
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
                className={[
                  "flex",
                  message.role === "user" ? "justify-end" : "justify-start",
                ].join(" ")}
              >
                <div
                  className={[
                    "max-w-[85%] rounded-xl p-4 text-xs leading-relaxed border shadow-md relative",
                    message.role === "user"
                      ? "bg-slate-800 text-gray-100 border-slate-700"
                      : message.error
                        ? "bg-red-950/50 text-red-300 border-red-800"
                        : "bg-gray-900 text-gray-100 border-white/10",
                  ].join(" ")}
                >
                  {message.role === "assistant" && message.content && (
                    <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2 text-xs text-gray-400">
                      <span className="font-semibold text-emerald-400 flex items-center gap-1.5">
                        <Bot className="w-3.5 h-3.5" />
                        Vision Agent
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          speakMessage(message.id, message.content);
                        }}
                        className="text-gray-400 hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        {speakingMsgId === message.id ? (
                          <>
                            <VolumeX className="w-3.5 h-3.5 text-red-400" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Read Aloud</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {showToolCalls && <ToolCallsLog tools={message.toolCalls ?? []} />}

                  {showStream && (
                    message.error ? (
                      message.content
                    ) : (
                      <ChatMarkdown content={message.content} />
                    )
                  )}

                  {message.role === "user" && message.content}

                  {showThinking && (
                    <span className="inline-flex items-center gap-2 text-gray-400 text-xs">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                      Analyzing request...
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Form */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-white/10 p-3.5 bg-gray-950"
      >
        <div className="flex gap-2 items-center">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              toggleVoiceInput();
            }}
            title={isListening ? "Stop Voice Input" : "Voice Dictation"}
            className={[
              "p-2.5 rounded-lg border transition-colors cursor-pointer shrink-0",
              isListening
                ? "bg-red-500/20 text-red-400 border-red-500/40"
                : "bg-gray-900 text-gray-400 border-white/10 hover:text-white hover:border-gray-700",
            ].join(" ")}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isListening
                ? "Listening..."
                : "Ask Vision about news, countries, markets, or events..."
            }
            rows={1}
            disabled={streaming}
            className="flex-1 resize-none rounded-lg bg-gray-900 border border-white/10 text-gray-100 text-xs px-3.5 py-2.5 outline-none focus:border-emerald-500/50 disabled:opacity-60 placeholder:text-gray-500"
          />

          <button
            type="submit"
            disabled={streaming || !input.trim()}
            className="shrink-0 bg-emerald-500 text-gray-950 hover:bg-emerald-400 py-2.5 px-4 rounded-lg cursor-pointer text-xs font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            <span>Send</span>
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </section>
  );
}
