// components/chat/ChatMarkdown.tsx
"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// Prism highlighter
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";

type ChatMarkdownProps = {
    content: string;
};

// Remove all blank lines outside of ```code``` blocks
function stripBlankLinesOutsideCode(raw: string): string {
    const lines = raw.split(/\r?\n/);
    const result: string[] = [];
    let inCode = false;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();

        // Toggle code-fence state when we hit ``` or ```lang
        if (/^```/.test(trimmed)) {
            inCode = !inCode;
            result.push(line);
            continue;
        }

        if (inCode) {
            // Inside code: keep everything exactly
            result.push(line);
            continue;
        }

        // Thematic break candidates: --- *** ___
        if (trimmed === "---" || trimmed === "***" || trimmed === "___") {
            // Ensure a blank line before
            if (result.length > 0 && result[result.length - 1].trim() !== "") {
                result.push("");
            }

            // Keep the break line itself
            result.push(trimmed);

            // Ensure a blank line after
            // (we'll add it here; if the next line is already blank it doesn't hurt)
            result.push("");

            continue;
        }

        // Outside code: skip real blank lines
        if (trimmed !== "") {
            result.push(line);
        }
    }

    return result.join("\n");
}

export default function ChatMarkdown({ content }: ChatMarkdownProps) {
    const cleaned = React.useMemo(
        () => stripBlankLinesOutsideCode(content),
        [content]
    );

    return (
        <div className="markdown break-words text-[16px] leading-relaxed text-textPrimary whitespace-normal">
            <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                    /* Paragraphs */
                    p: ({ children }) => (
                        <p className="mt-2 mb-1 text-[16px] leading-relaxed text-textPrimary">
                            {children}
                        </p>
                    ),

                    /* Headings */
                    h1: ({ children }) => (
                        <h1 className="mt-4 mb-2 text-[22px] font-semibold text-textPrimary">
                            {children}
                        </h1>
                    ),
                    h2: ({ children }) => (
                        <h2 className="mt-0 mb-1 text-[20px] text-textPrimary">
                            {children}
                        </h2>
                    ),
                    h3: ({ children }) => (
                        <h3 className="mt-0 mb-1 text-[18px] font-semibold text-textPrimary">
                            {children}
                        </h3>
                    ),
                    h4: ({ children }) => (
                        <h4 className="mt-4 mb-0 text-[16px] font-semibold text-textPrimary">
                            {children}
                        </h4>
                    ),

                    /* Lists */
                    ul: ({ children }) => (
                        <ul className="my-1 ml-5 list-disc text-[16px] text-textPrimary space-y-1">
                            {children}
                        </ul>
                    ),
                    ol: ({ children }) => (
                        <ol className="my-1 ml-5 list-decimal text-[16px] text-textPrimary space-y-1">
                            {children}
                        </ol>
                    ),
                    li: ({ children }) => <li className="leading-relaxed">{children}</li>,

                    /* Links */
                    a: ({ children, href }) => (
                        <a
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[16px] text-[var(--blue)] underline-offset-2 hover:underline"
                        >
                            {children}
                        </a>
                    ),

                    /* Horizontal rule */
                    hr: () => <hr className="my-7 border-t border-white/10" />,

                    /* Blockquote */
                    blockquote: ({ children }) => (
                        <blockquote className="my-3 border-l-2 border-white/20 pl-3 text-[16px] text-textSecondary">
                            {children}
                        </blockquote>
                    ),

                    strong: ({ children }) => (
                        <strong className="font-semibold text-textPrimary">
                            {children}
                        </strong>
                    ),
                    b: ({ children }) => (
                        <b className="font-semibold text-textPrimary">
                            {children}
                        </b>
                    ),

                    /* Inline code */
                    code: ({ inline, className, children, ...props }: any) => {
                        const hasLanguage = className && /language-/.test(className);

                        // Block code with language -> handled by <pre> below.
                        if (!inline && hasLanguage) {
                            return (
                                <code className={className} {...props}>
                                    {children}
                                </code>
                            );
                        }

                        // Inline code (small gray pill)
                        return (
                            <code
                                className="rounded bg-black/40 px-[4px] py-[2px] font-mono text-[0.9em]"
                                {...props}
                            >
                                {children}
                            </code>
                        );
                    },

                    /* Code blocks (fenced ```bash, ```jsx, etc.) */
pre: ({ children }: { children?: React.ReactNode }) => {
    const child = Array.isArray(children) ? children[0] : children;
    const codeElement = child as React.ReactElement<{
        className?: string;
        children?: React.ReactNode;
    }>;

    const rawCode =
        (codeElement?.props?.children ?? "")
            ?.toString()
            .replace(/\n$/, "") ?? "";

    const className = codeElement?.props?.className || "";
    const langMatch = /language-([\w+-]+)/.exec(className);
    const langLabel = (langMatch?.[1] || "code").toLowerCase();

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(rawCode);
        } catch (err) {
            console.error("Copy failed", err);
        }
    };

return (
    <div className="my-2 w-[calc(100vw-6rem)] sm:w-auto max-w-full overflow-hidden rounded-2xl border border-white/10 bg-black/70">
        {/* Top bar */}
        <div className="flex h-9 items-center justify-between border-b border-white/10 bg-black/60 px-4 py-2 text-[12px] tracking-wide text-textSecondary">
            <span>{langLabel}</span>
            <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1 rounded px-2 py-0.5 text-[12px] text-textSecondary hover:bg-white/10"
                aria-label="Copy code"
            >
                <span>Copy code</span>
            </button>
        </div>

        {/* Code area */}
        <div className="w-full overflow-x-auto">
            <SyntaxHighlighter
                language={langLabel}
                style={oneDark as any}
                PreTag="div"
                wrapLongLines={false}
                customStyle={{
                    margin: 0,
                    padding: "12px",
                    background: "transparent",
                    fontSize: "12px",
                    lineHeight: 1.5,
                }}
                codeTagProps={{ className: "font-mono" }}
            >
                {rawCode}
            </SyntaxHighlighter>
        </div>
    </div>
);
},
                }}
            >
                {cleaned}
            </ReactMarkdown>
        </div>
    );
}
