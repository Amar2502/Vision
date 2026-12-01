import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Components } from "react-markdown";

const markdownComponents: Components = {
  h1: ({ children }) => (
    <h1 className="text-base font-bold text-slate-100 mt-4 mb-2 first:mt-0 tracking-tight">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="text-[15px] font-semibold text-slate-100 mt-4 mb-2 first:mt-0 tracking-tight">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-300 mt-4 mb-2 first:mt-0 border-b border-white/[0.08] pb-1.5">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="text-[13px] font-semibold text-sky-400 mt-3 mb-1.5">
      {children}
    </h4>
  ),
  p: ({ children }) => (
    <p className="mb-2.5 last:mb-0 text-slate-300 leading-relaxed">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="list-disc pl-5 mb-2.5 space-y-1.5">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="list-decimal pl-5 mb-2.5 space-y-1.5">{children}</ol>
  ),
  li: ({ children }) => (
    <li className="text-slate-300 leading-relaxed">{children}</li>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-white">{children}</strong>
  ),
  em: ({ children }) => <em className="text-slate-400 italic">{children}</em>,
  hr: () => <hr className="border-0 border-t border-white/[0.08] my-3" />,
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-sky-400/50 pl-3 my-2.5 text-slate-400 italic">
      {children}
    </blockquote>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-sky-400 underline decoration-sky-400/40 underline-offset-2 hover:text-sky-300 hover:decoration-sky-300 transition-colors"
    >
      {children}
    </a>
  ),
  code: ({ className, children }) => {
    const isBlock = className?.includes("language-");
    if (isBlock) {
      return (
        <code className="block overflow-x-auto rounded-lg bg-[#050810] border border-white/[0.08] px-3 py-2 my-2 text-xs font-mono text-slate-200">
          {children}
        </code>
      );
    }
    return (
      <code className="rounded bg-[#050810] border border-white/[0.08] px-1.5 py-0.5 text-[12px] font-mono text-sky-300">
        {children}
      </code>
    );
  },
  pre: ({ children }) => <pre className="overflow-x-auto my-2">{children}</pre>,
};

interface ChatMarkdownProps {
  content: string;
}

export function ChatMarkdown({ content }: ChatMarkdownProps) {
  return (
    <div className="chat-markdown min-w-0">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {content}
      </ReactMarkdown>
    </div>
  );
}
