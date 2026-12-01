import { useState } from "react";
import type { ToolCallEntry } from "@/lib/vision/types";
import { CheckCircle2, ChevronDown, Loader2 } from "lucide-react";

function tryParseToolPayload(output: unknown): unknown {
  if (typeof output !== "string") return output;
  const trimmed = output.trim();
  if (!trimmed) return "";

  // Handle LangChain ToolMessage stringified repr: content='[...]' ...
  if (trimmed.startsWith("content=")) {
    const match = trimmed.match(/^content=(["'])([\s\S]*)\1(?:\s+name=|$)/);
    if (match) {
      try {
        return JSON.parse(match[2].replace(/\\'/g, "'").replace(/\\"/g, '"'));
      } catch {
        return match[2];
      }
    }
  }

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed;
    }
  }

  return trimmed;
}

function summarizeToolOutput(name: string, output: unknown): {
  summary: string;
  titles: string[];
} {
  const parsed = tryParseToolPayload(output);

  if (parsed == null || parsed === "") {
    return { summary: "Completed.", titles: [] };
  }

  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      return { summary: "No matching records found (0 results).", titles: [] };
    }
    const first = parsed[0];
    if (first && typeof first === "object" && "error" in first) {
      return {
        summary: String((first as { error: unknown }).error),
        titles: [],
      };
    }

    const titles = parsed
      .slice(0, 3)
      .map((item) => {
        if (item && typeof item === "object") {
          const obj = item as Record<string, unknown>;
          if (typeof obj.title === "string") return obj.title;
          if (typeof obj.place === "string") {
            const mag = obj.magnitude != null ? `M${obj.magnitude} · ` : "";
            return `${mag}${obj.place}`;
          }
        }
        return "";
      })
      .filter(Boolean);

    const unit =
      name === "get_earthquakes"
        ? "seismic events"
        : name === "arxiv"
          ? "papers"
          : name === "search_video_briefings"
            ? "video briefings"
            : "records";

    return {
      summary: `Retrieved ${parsed.length} ${unit}`,
      titles,
    };
  }

  if (typeof parsed === "object") {
    const record = parsed as Record<string, unknown>;
    if (typeof record.date === "string" && typeof record.time === "string") {
      return { summary: `${record.date} · ${record.time.slice(0, 8)}`, titles: [] };
    }
    if (typeof record.count === "number") {
      return { summary: `Retrieved ${record.count} records.`, titles: [] };
    }
    try {
      const s = JSON.stringify(parsed);
      return { summary: s.length > 140 ? `${s.slice(0, 140)}…` : s, titles: [] };
    } catch {
      return { summary: "Completed.", titles: [] };
    }
  }

  const text = String(parsed).trim();
  return {
    summary: text.length > 150 ? `${text.slice(0, 150)}…` : text,
    titles: [],
  };
}

interface ToolCallsLogProps {
  tools: ToolCallEntry[];
}

export function ToolCallsLog({ tools }: ToolCallsLogProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-1.5 text-xs mb-3">
      {tools.map((tool) => {
        const info =
          tool.status === "done" && tool.output !== undefined
            ? summarizeToolOutput(tool.name, tool.output)
            : null;
        const hasTitles = (info?.titles.length ?? 0) > 0;
        const isExpanded = Boolean(expandedIds[tool.id]);

        return (
          <div
            key={tool.id}
            className="rounded-xl border border-white/[0.07] bg-[#060911]/90 px-3 py-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              {tool.status === "running" ? (
                <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              )}
              <div className="min-w-0 flex-1 truncate">
                <span className="font-medium text-slate-200">{tool.label}</span>
                <span className="text-slate-500 text-[11px] ml-1.5 font-mono">
                  {tool.name}
                </span>
              </div>

              {hasTitles && (
                <button
                  type="button"
                  onClick={() => toggleExpand(tool.id)}
                  className="text-slate-400 hover:text-sky-300 p-0.5 transition-colors"
                  title="Preview retrieved items"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      isExpanded ? "rotate-180" : ""
                    }`}
                  />
                </button>
              )}

              <span
                className={[
                  "shrink-0 text-[10px] font-mono font-medium px-2 py-0.5 rounded-full border",
                  tool.status === "running"
                    ? "text-emerald-300 border-emerald-500/30 bg-emerald-500/10"
                    : "text-slate-400 border-white/[0.08] bg-slate-900/70",
                ].join(" ")}
              >
                {tool.status === "running" ? "LIVE" : "OK"}
              </span>
            </div>

            {info && (
              <div className="mt-1.5 pt-1.5 border-t border-white/[0.05] text-[11px] text-slate-400 leading-normal">
                <div>{info.summary}</div>
                {isExpanded && info.titles.length > 0 && (
                  <ul className="mt-1.5 space-y-1 pl-3 border-l border-sky-500/30 text-slate-300">
                    {info.titles.map((t, i) => (
                      <li key={i} className="truncate">
                        {t}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
