import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import Prism from "prismjs";
import { copyText } from "../services/clipboard";
import { fetchProofProtectedBlob } from "../services/file";
import { openExternalURL } from "../services/platformNavigation";
import { openIdeaFile } from "../services/ideaBridge";
import { useI18n } from "../i18n";
import { buildDiffCodeRows, type DiffCodeRow } from "./gitDiffModel";
import "prismjs/themes/prism.css";
import "katex/dist/katex.min.css";
import "./MarkdownViewer.css";
// Reuse the language imports from global Prism context (since they are imported in CodeViewer, they might be available if loaded, 
// but strictly speaking we should import them here or centralize. For simplicity, we rely on the side-effects of CodeViewer imports 
// if both are used, or we re-import essential ones here to be safe)
import "prismjs/components/prism-javascript";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-tsx";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-json";
import "prismjs/components/prism-diff";

const monoFontFamily = [
  '"SFMono-Regular"',
  '"Cascadia Mono"',
  '"Sarasa Mono SC"',
  '"Noto Sans Mono CJK SC"',
  '"Source Han Mono SC"',
  'Menlo',
  'Monaco',
  '"Courier New"',
  'monospace',
].join(", ");

let mermaidInitialized = false;
let mermaidRenderId = 0;
let mermaidModulePromise: Promise<typeof import("mermaid")> | null = null;

async function getMermaid() {
  if (!mermaidModulePromise) {
    mermaidModulePromise = import("mermaid");
  }
  const mod = await mermaidModulePromise;
  return mod.default;
}

async function ensureMermaidInitialized() {
  const mermaid = await getMermaid();
  if (mermaidInitialized) return;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "default",
  });
  mermaidInitialized = true;
}

/**
 * mermaid 11.x 无法解析 flowchart 节点标签里的裸竖线（`B[|μ|]` 会报
 * "Syntax error in text"，`|` 被当成边标签分隔符）。这里仅对 flowchart/graph
 * 中未加引号的 `[]` 标签做引号包裹；已引号/含引号/其他图类型的输入原样保留。
 */
function makeMermaidSafe(source: string): string {
  if (!/^\s*(flowchart|graph)\b/m.test(source)) return source;
  return source.replace(
    /\b([A-Za-z_][\w-]*)\[([^\[\]"]*\|[^\[\]"]*)\]/g,
    (_, id, label) => `${id}["${label}"]`,
  );
}

function MermaidBlock({ chart }: { chart: string }) {
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const renderChart = async () => {
      const source = makeMermaidSafe(chart.trim());
      if (!source) {
        setSvg("");
        setError("");
        return;
      }

      await ensureMermaidInitialized();
      const mermaid = await getMermaid();
      const renderId = `mindfs-mermaid-${mermaidRenderId += 1}`;

      try {
        const { svg: renderedSvg } = await mermaid.render(renderId, source);
        if (!cancelled) {
          setSvg(renderedSvg);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setSvg("");
          setError(err instanceof Error ? err.message : "Failed to render Mermaid diagram.");
        }
      }
    };

    void renderChart();

    return () => {
      cancelled = true;
    };
  }, [chart]);

  if (error) {
    return (
      <pre
        style={{
          width: "100%",
          boxSizing: "border-box",
          background: "rgba(127, 29, 29, 0.05)",
          color: "#991b1b",
          padding: "16px",
          borderRadius: "10px",
          overflow: "auto",
          border: "1px solid rgba(239, 68, 68, 0.25)",
          fontFamily: monoFontFamily,
          fontSize: "13px",
          margin: "1.5em 0",
          lineHeight: "1.6",
          whiteSpace: "pre-wrap",
        }}
      >
        {`Mermaid render error\n\n${error}\n\n${chart}`}
      </pre>
    );
  }

  return (
    <div
      style={{
        width: "100%",
        boxSizing: "border-box",
        background: "rgba(0,0,0,0.02)",
        padding: "16px",
        borderRadius: "10px",
        overflow: "auto",
        border: "1px solid var(--border-color)",
        margin: "1.5em 0",
      }}
    >
      {svg ? (
        <div
          dangerouslySetInnerHTML={{ __html: svg }}
          style={{ minWidth: "fit-content" }}
        />
      ) : (
        <div style={{ color: "var(--text-secondary)", fontSize: "14px" }}>Rendering Mermaid diagram...</div>
      )}
    </div>
  );
}

function diffCodeRowPrefix(kind: DiffCodeRow["kind"]): string {
  if (kind === "add") return "+";
  if (kind === "del") return "-";
  if (kind === "ctx") return " ";
  return "";
}

function diffCodeRowStyle(kind: DiffCodeRow["kind"]): { background: string; color: string } {
  if (kind === "add") {
    return { background: "rgba(34, 197, 94, 0.14)", color: "#166534" };
  }
  if (kind === "del") {
    return { background: "rgba(239, 68, 68, 0.14)", color: "#991b1b" };
  }
  if (kind === "hunk") {
    return { background: "rgba(59, 130, 246, 0.10)", color: "#1d4ed8" };
  }
  if (kind === "meta") {
    return { background: "rgba(100, 116, 139, 0.10)", color: "#475569" };
  }
  return { background: "transparent", color: "inherit" };
}

function diffCodeSegmentBackground(rowKind: DiffCodeRow["kind"], segmentKind: "ctx" | "add" | "del"): string {
  if (rowKind === "add" && segmentKind === "add") {
    return "rgba(22, 163, 74, 0.22)";
  }
  if (rowKind === "del" && segmentKind === "del") {
    return "rgba(220, 38, 38, 0.22)";
  }
  return "transparent";
}

function renderDiffCode(rawContent: string) {
  const rows = buildDiffCodeRows(rawContent);
  return rows.map((row, index) => {
    const { background, color } = diffCodeRowStyle(row.kind);
    const prefix = diffCodeRowPrefix(row.kind);
    const content = row.segments?.length
      ? row.segments.map((segment, segmentIndex) => (
        <span
          key={`${segmentIndex}-${segment.kind}-${segment.text}`}
          style={{
            background: diffCodeSegmentBackground(row.kind, segment.kind),
            borderRadius: segment.kind === "ctx" ? 0 : "3px",
          }}
        >
          {segment.text}
        </span>
      ))
      : row.text || " ";

    return (
      <span
        key={`${index}-${row.kind}-${row.text}`}
        style={{
          display: "block",
          margin: "0 -8px",
          padding: "0 8px",
          background,
          color,
        }}
      >
        {prefix}{content}
      </span>
    );
  });
}

function MarkdownCodeBlock({
  className,
  rawContent,
  language,
  sourceLineProps,
}: {
  className: string;
  rawContent: string;
  language: string;
  sourceLineProps: Record<string, unknown>;
}) {
  const { t } = useI18n();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const highlightedHtml = useMemo(() => {
    if (!language || language === "diff") return "";
    const grammar = Prism.languages[language] ?? Prism.languages.markup;
    try {
      return Prism.highlight(rawContent, grammar, language);
    } catch {
      return "";
    }
  }, [language, rawContent]);

  const handleCopy = () => {
    if (resetTimerRef.current) {
      window.clearTimeout(resetTimerRef.current);
    }
    void copyText(rawContent)
      .then(() => {
        setCopyState("copied");
      })
      .catch(() => {
        setCopyState("failed");
      })
      .finally(() => {
        resetTimerRef.current = window.setTimeout(() => {
          setCopyState("idle");
          resetTimerRef.current = null;
        }, 1200);
      });
  };

  const isCopied = copyState === "copied";
  const isFailed = copyState === "failed";

  return (
    <div
      {...sourceLineProps}
      style={{
        position: "relative",
        width: "100%",
        boxSizing: "border-box",
        margin: "1.5em 0",
      }}
    >
      <button
        type="button"
        onClick={handleCopy}
        aria-label={isCopied ? t("markdown.codeCopied") : t("markdown.copyCode")}
        title={isCopied ? t("markdown.copied") : isFailed ? t("markdown.copyFailed") : t("markdown.copyCode")}
        style={{
          position: "absolute",
          top: "4px",
          right: "4px",
          zIndex: 1,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: "24px",
          height: "24px",
          borderRadius: "6px",
          border: "none",
          background: "transparent",
          color: isFailed ? "#b91c1c" : "#2563eb",
          cursor: "pointer",
          opacity: isFailed ? 1 : 0.5,
          padding: 0,
        }}
      >
        {isCopied ? (
          <span
            aria-hidden="true"
            style={{
              fontSize: "13px",
              fontWeight: 800,
              lineHeight: 1,
            }}
          >
            ✓
          </span>
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            width="14"
            height="14"
            viewBox="0 0 24 24"
          >
            <path
              fill="currentColor"
              d="M20 2H10c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2m0 12H10V4h10z"
            />
            <path
              fill="currentColor"
              d="M14 20H4V10h2V8H4c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2v-2h-2z"
            />
          </svg>
        )}
      </button>
      <pre
        className={className}
        style={{
          width: "100%",
          boxSizing: "border-box",
          background: "var(--mindfs-code-bg, #f8fafc)",
          color: "var(--mindfs-code-text, var(--text-primary))",
          padding: "16px",
          borderRadius: "10px",
          overflow: "auto",
          border: "1px solid var(--mindfs-code-border, var(--border-color))",
          fontFamily: monoFontFamily,
          fontSize: "13px",
          margin: 0,
          lineHeight: "1.6",
          whiteSpace: "pre",
          tabSize: 2 as any,
          fontVariantLigatures: "none",
          boxShadow: "none",
        }}
      >
        {language === "diff" ? (
          <code
            className={className}
            style={{
              display: "block",
              textShadow: "none",
              fontFamily: monoFontFamily,
              tabSize: 2 as any,
              fontVariantLigatures: "none",
              whiteSpace: "pre",
              border: "none",
              background: "transparent",
            }}
          >
            {renderDiffCode(rawContent)}
          </code>
        ) : highlightedHtml ? (
          <code
            className={className}
            dangerouslySetInnerHTML={{ __html: highlightedHtml }}
            style={{ display: "block", textShadow: "none", fontFamily: monoFontFamily, border: "none", background: "transparent" }}
          />
        ) : (
          <code
            className={className}
            style={{
              display: "block",
              textShadow: "none",
              fontFamily: monoFontFamily,
              tabSize: 2 as any,
              fontVariantLigatures: "none",
              whiteSpace: "pre",
              border: "none",
              background: "transparent",
            }}
          >
            {rawContent}
          </code>
        )}
      </pre>
    </div>
  );
}

function normalizePosixPath(input: string): string {
  const absolute = input.startsWith("/");
  const parts = input.split("/").filter((part) => part && part !== ".");
  const normalized: string[] = [];
  for (const part of parts) {
    if (part === "..") {
      normalized.pop();
      continue;
    }
    normalized.push(part);
  }
  return absolute ? `/${normalized.join("/")}` : normalized.join("/");
}

function dirnamePosix(input: string): string {
  const normalized = normalizePosixPath(input.replace(/\\/g, "/"));
  if (!normalized || !normalized.includes("/")) return ".";
  const parts = normalized.split("/");
  parts.pop();
  return parts.join("/") || ".";
}

function resolveMarkdownHref(currentPath: string, href: string): string {
  let trimmed = href.trim();
  if (!trimmed) return "";
  try { trimmed = decodeURIComponent(trimmed); } catch { /* A literal % is valid in file names. */ }
  // Local Windows targets have a leading slash while passing through the
  // Markdown URL filters; the native bridge needs the original drive path.
  if (/^\/?[a-z]:[\\/]/i.test(trimmed)) return trimmed.replace(/^\//, "").replace(/\\/g, "/");
  if (trimmed.startsWith("/")) {
    return trimmed;
  }
  const baseDir = currentPath ? dirnamePosix(currentPath) : ".";
  return normalizePosixPath(`${baseDir}/${trimmed}`);
}

type MarkdownLinkNode = {
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: MarkdownLinkNode[];
};

// Preserve only recognizable file references before both HTML sanitization and
// react-markdown's URL filter. A drive letter or filename:line otherwise looks
// like an unsupported protocol and becomes href="", which reloads the chat.
// Keep the existing sanitizer and protocol allowlist for all other URLs.
function rehypeLocalFileLinks() {
  return (tree: MarkdownLinkNode) => {
    const visit = (node: MarkdownLinkNode) => {
      if (node.tagName === "a" && typeof node.properties?.href === "string") {
        let href = node.properties.href;
        if (/^file:\/\//i.test(href)) {
          href = href.replace(/^file:\/\/(?:localhost(?=\/))?/i, "");
          if (href && !href.startsWith("/") && !/^[a-z]:(?:[\\/]|%5c|%2f)/i.test(href)) href = `//${href}`;
        }
        if (/^\/?[a-z]:(?:[\\/]|%5c|%2f)/i.test(href)) {
          // Markdown percent-encodes backslashes before reaching this plugin.
          href = `/${href.replace(/^\//, "").replace(/\\|%5c|%2f/gi, "/")}`;
        } else if (/^[^/:\\?#]+\.[^/:\\?#]+:\d+(?::\d+)?$/.test(href)) {
          href = `./${href}`;
        }
        node.properties.href = href;
      }
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}

function isExternalHref(href: string): boolean {
  return /^(https?:|mailto:|tel:)/i.test(href);
}

function markdownText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(markdownText).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return markdownText(node.props.children);
  return "";
}

function anchorSourceSymbol(href: string, children: React.ReactNode): string {
  if (href && !href.startsWith("#")) return "";
  const label = markdownText(children).trim();
  return /^[A-Z_$][A-Za-z0-9_$]*(?:\.[A-Z_$][A-Za-z0-9_$]*)*$/.test(label) ? label : "";
}

function isDirectImageSrc(src: string): boolean {
  return /^(https?:|data:|blob:)/i.test(src);
}

const markdownSanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    p: [...(defaultSchema.attributes?.p || []), "align"],
    img: [...(defaultSchema.attributes?.img || []), "alt", "title", "width"],
  },
};

function normalizeMarkdownMathDelimiters(content: string): string {
  const lines = content.split("\n");
  let fenced = false;
  let fenceMarker = "";

  return lines
    .map((line) => {
      const fenceMatch = /^(\s*)(`{3,}|~{3,})/.exec(line);
      if (fenceMatch) {
        const marker = fenceMatch[2][0];
        if (!fenced) {
          fenced = true;
          fenceMarker = marker;
        } else if (marker === fenceMarker) {
          fenced = false;
          fenceMarker = "";
        }
        return line;
      }

      if (fenced) return line;

      const trimmed = line.trim();
      if (trimmed === "\\[" || trimmed === "\\]") {
        return `${line.slice(0, line.indexOf(trimmed))}$$`;
      }

      return line.replace(/\\\((.+?)\\\)/g, (_match, formula: string) => `$${formula}$`);
    })
    .join("\n");
}

function MarkdownImage({
  src = "",
  alt = "",
  title,
  width,
  currentPath = "",
  root,
}: {
  src?: string;
  alt?: string;
  title?: string;
  width?: number | string;
  currentPath?: string;
  root?: string;
}) {
  const [resolvedSrc, setResolvedSrc] = useState("");

  useEffect(() => {
    let cancelled = false;
    let objectURL = "";

    async function loadImage() {
      const trimmedSrc = src.trim();
      if (!trimmedSrc) {
        setResolvedSrc("");
        return;
      }

      if (isDirectImageSrc(trimmedSrc)) {
        setResolvedSrc(trimmedSrc);
        return;
      }

      if (!root) {
        setResolvedSrc(trimmedSrc);
        return;
      }

      try {
        const resolvedPath = resolveMarkdownHref(currentPath, trimmedSrc);
        if (!resolvedPath) {
          setResolvedSrc("");
          return;
        }
        const blob = await fetchProofProtectedBlob({ rootId: root, path: resolvedPath });
        if (cancelled) return;
        objectURL = URL.createObjectURL(blob);
        setResolvedSrc(objectURL);
      } catch {
        if (!cancelled) {
          setResolvedSrc("");
        }
      }
    }

    void loadImage();

    return () => {
      cancelled = true;
      if (objectURL) {
        URL.revokeObjectURL(objectURL);
      }
    };
  }, [currentPath, root, src]);

  if (!resolvedSrc) {
    return (
      <span
        style={{
          display: "inline-block",
          color: "var(--text-secondary)",
          fontSize: "13px",
        }}
      >
        {alt || title || src}
      </span>
    );
  }

  return <img src={resolvedSrc} alt={alt} title={title} width={width} />;
}

function MarkdownViewerInner({
  content,
  currentPath = "",
  root,
  onFileClick,
  targetLine,
  contentRef,
  variant = "inline",
}: {
  content: string;
  currentPath?: string;
  root?: string;
  onFileClick?: (path: string) => void;
  targetLine?: number;
  contentRef?: React.RefObject<HTMLDivElement | null>;
  /** inline：聊天、工具输出等小块内容；document：文件预览的完整文档排版 */
  variant?: "inline" | "document";
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onFileClickRef = useRef(onFileClick);
  const sourceLineSelector = useMemo(() => {
    if (!targetLine || targetLine < 1) return "";
    return "[data-source-line]";
  }, [targetLine]);
  const normalizedContent = useMemo(() => normalizeMarkdownMathDelimiters(content), [content]);

  useEffect(() => {
    onFileClickRef.current = onFileClick;
  }, [onFileClick]);

  useEffect(() => {
    if (contentRef) {
      contentRef.current = containerRef.current;
    }
  }, [contentRef, content]);

  useEffect(() => {
    if (!targetLine || targetLine < 1 || !containerRef.current || !sourceLineSelector) {
      return;
    }
    const elements = Array.from(containerRef.current.querySelectorAll<HTMLElement>(sourceLineSelector));
    if (elements.length === 0) return;
    let target: HTMLElement | null = null;
    for (const el of elements) {
      const line = Number.parseInt(el.dataset.sourceLine || "", 10);
      if (!Number.isFinite(line)) continue;
      if (line <= targetLine) {
        target = el;
        continue;
      }
      break;
    }
    (target || elements[0]).scrollIntoView({ block: "center", behavior: "auto" });
  }, [content, sourceLineSelector, targetLine]);

  const getSourceLineProps = (node: any): Record<string, string> => {
    const line = node?.position?.start?.line;
    if (!Number.isFinite(line)) return {};
    return { "data-source-line": String(line) };
  };

  // 聊天、工具输出等场景沿用原来的内联样式；文件预览（variant="document"）只保留行号标记，排版交给 prose 样式。
  const sharedComponents: Components = {
    img: ({ src, alt, title, width }) => (
      <MarkdownImage
        src={src}
        alt={alt}
        title={title}
        width={width}
        currentPath={currentPath}
        root={root}
      />
    ),
    a: ({ href = "", children, ...props }) => {
      const symbolTarget = anchorSourceSymbol(href, children);
      if ((!href || href.startsWith("#")) && !symbolTarget || isExternalHref(href) || (!onFileClick && !root)) {
        const shouldOpenExternally = isExternalHref(href);
        return (
          <a
            {...props}
            href={shouldOpenExternally || href.startsWith("#") ? href : undefined}
            style={{ color: "var(--accent-color)", cursor: shouldOpenExternally ? "pointer" : undefined }}
            onClick={
              shouldOpenExternally
                ? (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    openExternalURL(href);
                  }
                : undefined
            }
          >
            {children}
          </a>
        );
      }
      const resolvedPath = symbolTarget || resolveMarkdownHref(currentPath, href);
      return (
        <a
          {...props}
          href="#"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (resolvedPath) {
              if (onFileClickRef.current) onFileClickRef.current(resolvedPath);
              else if (root) openIdeaFile(root, resolvedPath);
            }
          }}
          style={{ color: "var(--accent-color)", cursor: "pointer" }}
        >
          {children}
        </a>
      );
    },
    pre: ({ node, children }: any) => {
      const codeElement = React.Children.only(children) as React.ReactElement<any>;
      const className = codeElement?.props?.className || "";
      const rawContent = String(codeElement?.props?.children ?? "").replace(/\n$/, "");
      const match = /language-(\w+)/.exec(className);
      const language = match ? match[1] : "";

      if (language === "mermaid") {
        return (
          <div {...getSourceLineProps(node)}>
            <MermaidBlock chart={rawContent} />
          </div>
        );
      }

      return (
        <MarkdownCodeBlock
          className={className}
          rawContent={rawContent}
          language={language}
          sourceLineProps={getSourceLineProps(node)}
        />
      );
    },
  };
  const inlineComponents: Components = {
    h1: ({ node, ...props }: any) => (
      <h1 style={{ fontSize: "24px", marginTop: 0 }} {...getSourceLineProps(node)} {...props} />
    ),
    h2: ({ node, ...props }: any) => (
      <h2 style={{ fontSize: "20px" }} {...getSourceLineProps(node)} {...props} />
    ),
    h3: ({ node, ...props }: any) => (
      <h3 style={{ fontSize: "17px", marginTop: "1.25em" }} {...getSourceLineProps(node)} {...props} />
    ),
    p: ({ node, ...props }: any) => (
      <p style={{ margin: "0 0 1em", whiteSpace: "pre-wrap" }} {...getSourceLineProps(node)} {...props} />
    ),
    ul: ({ node, ...props }: any) => (
      <ul style={{ margin: "0 0 1em", paddingLeft: "1.4em" }} {...getSourceLineProps(node)} {...props} />
    ),
    ol: ({ node, ...props }: any) => (
      <ol style={{ margin: "0 0 1em", paddingLeft: "1.4em" }} {...getSourceLineProps(node)} {...props} />
    ),
    li: (props) => (
      <li style={{ margin: "0.2em 0" }} {...props} />
    ),
    table: ({ node, ...props }: any) => (
      <div
        {...getSourceLineProps(node)}
        style={{
          width: "100%",
          overflowX: "auto",
          margin: "1.25em 0",
          border: "1px solid var(--border-color)",
          borderRadius: "10px",
          background: "rgba(0,0,0,0.02)",
        }}
      >
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: "14px",
            lineHeight: 1.6,
            minWidth: "520px",
          }}
          {...props}
        />
      </div>
    ),
    thead: (props) => (
      <thead
        style={{
          background: "rgba(0,0,0,0.04)",
        }}
        {...props}
      />
    ),
    tr: (props) => (
      <tr
        style={{
          borderBottom: "1px solid var(--border-color)",
        }}
        {...props}
      />
    ),
    th: (props) => (
      <th
        style={{
          padding: "10px 12px",
          textAlign: "left",
          fontWeight: 600,
          whiteSpace: "nowrap",
          verticalAlign: "top",
        }}
        {...props}
      />
    ),
    td: (props) => (
      <td
        style={{
          padding: "10px 12px",
          verticalAlign: "top",
          borderTop: "1px solid rgba(0,0,0,0.03)",
        }}
        {...props}
      />
    ),
    blockquote: ({ node, ...props }: any) => (
      <blockquote style={{ 
        borderLeft: "3px solid var(--accent-color)", 
        margin: "1.5em 0", 
        paddingLeft: "16px", 
        color: "var(--text-secondary)",
        fontStyle: "italic",
        background: "rgba(0,0,0,0.02)",
        padding: "12px 16px",
        borderRadius: "0 8px 8px 0"
      }} {...getSourceLineProps(node)} {...props} />
    ),
    code({ className, children, ...props }: any) {
      return (
        <code
          className={className}
          style={{
            background: "rgba(0,0,0,0.05)",
            padding: "2px 4px",
            borderRadius: "4px",
            color: "inherit",
            fontFamily: monoFontFamily,
            fontSize: "0.9em",
          }}
          {...props}
        >
          {children}
        </code>
      );
    },
    ...sharedComponents,
  };
  const documentComponents: Components = {
    h1: ({ node, ...props }: any) => <h1 {...getSourceLineProps(node)} {...props} />,
    h2: ({ node, ...props }: any) => <h2 {...getSourceLineProps(node)} {...props} />,
    h3: ({ node, ...props }: any) => <h3 {...getSourceLineProps(node)} {...props} />,
    h4: ({ node, ...props }: any) => <h4 {...getSourceLineProps(node)} {...props} />,
    h5: ({ node, ...props }: any) => <h5 {...getSourceLineProps(node)} {...props} />,
    h6: ({ node, ...props }: any) => <h6 {...getSourceLineProps(node)} {...props} />,
    p: ({ node, ...props }: any) => <p {...getSourceLineProps(node)} {...props} />,
    ul: ({ node, ...props }: any) => <ul {...getSourceLineProps(node)} {...props} />,
    ol: ({ node, ...props }: any) => <ol {...getSourceLineProps(node)} {...props} />,
    li: ({ node, ...props }: any) => <li {...getSourceLineProps(node)} {...props} />,
    blockquote: ({ node, ...props }: any) => <blockquote {...getSourceLineProps(node)} {...props} />,
    table: ({ node, ...props }: any) => (
        <div className="markdown-table-wrap" {...getSourceLineProps(node)}>
          <table {...props} />
        </div>
      ),
    code: ({ className, children, ...props }: any) => <code className={className} {...props}>{children}</code>,
        ...sharedComponents,
  };

  return (
    <div
      ref={containerRef}
      className={variant === "document" ? "markdown-viewer markdown-document prose" : "markdown-viewer"}
      style={variant === "document" ? undefined : {
        padding: "0", // 移除内层 padding，由 FileViewer 统一控制
        color: "var(--text-primary)",
        lineHeight: 1.75,
        fontSize: "15px",
      }}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        remarkRehypeOptions={{ allowDangerousHtml: true }}
        rehypePlugins={[rehypeRaw, rehypeLocalFileLinks, [rehypeSanitize, markdownSanitizeSchema], rehypeKatex]}
        components={variant === "document" ? documentComponents : inlineComponents}
      >
        {normalizedContent}
      </ReactMarkdown>
    </div>
  );
}

export const MarkdownViewer = memo(MarkdownViewerInner, (prev, next) => (
  prev.content === next.content &&
  prev.currentPath === next.currentPath &&
  prev.root === next.root &&
  prev.targetLine === next.targetLine &&
  prev.variant === next.variant
));
