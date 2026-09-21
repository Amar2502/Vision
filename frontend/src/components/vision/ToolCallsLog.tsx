import type { ToolCallEntry } from "@/lib/vision/types";
import { CheckCircle2, Loader2 } from "lucide-react";

function formatToolOutput(output: unknown): string {
  if (output == null || output === "") return "Completed.";

  if (Array.isArray(output)) {
    return `Retrieved ${output.length} result${output.length === 1 ? "" : "s"}.`;
  }

  if (typeof output === "string") {
    const trimmed = output.trim();
    return trimmed.length > 180 ? `${trimmed.slice(0, 180)}…` : trimmed;
  }

  if (typeof output === "object") {
    const record = output as Record<string, unknown>;
    if (typeof record.count === "number") {
      const label = Array.isArray(record.articles) ? "articles" : "records";
      return `Retrieved ${record.count} ${label}.`;
    }
    if (typeof record.note === "string") {
      return record.note;
    }

    try {
      const serialized = JSON.stringify(output);
      return serialized.length > 180
        ? `${serialized.slice(0, 180)}…`
        : serialized;
    } catch {
      return "Completed.";
    }
  }

  return String(output);
}

interface ToolCallsLogProps {
  tools: ToolCallEntry[];
}

export function ToolCallsLog({ tools }: ToolCallsLogProps) {
  return (
    <div className="space-y-1.5 text-xs mb-3">
      {tools.map((tool) => (
        <div
          key={tool.id}
          className="rounded-lg border border-white/10 bg-gray-950 p-2.5"
        >
          <div className="flex items-center gap-2 min-w-0">
            {tool.status === "running" ? (
              <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-gray-200">{tool.label}</span>
              <span className="text-gray-500 text-[11px] ml-2 font-mono">
                ({tool.name})
              </span>
            </div>
            <span
              className={[
                "shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full border",
                tool.status === "running"
                  ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
                  : "text-gray-400 border-white/10 bg-gray-900",
              ].join(" ")}
            >
              {tool.status === "running" ? "Running" : "Done"}
            </span>
          </div>

          {tool.status === "done" && tool.output !== undefined ? (
            <div className="mt-1.5 pt-1.5 border-t border-white/5 text-[11px] text-gray-400 leading-normal">
              {formatToolOutput(tool.output)}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
