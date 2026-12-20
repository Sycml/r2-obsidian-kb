import { Marked, type Token } from "marked";
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";
import yaml from "js-yaml";
import katex from "katex";
import "katex/contrib/mhchem";
import type {
  FrontmatterData,
  ParsedObsidianNote,
  TocItem,
  VaultFileEntry,
} from "../types";

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "webp", "avif", "svg"]);
const AUDIO_EXTENSIONS = new Set(["mp3", "wav", "ogg", "m4a"]);
const VIDEO_EXTENSIONS = new Set(["mp4", "webm"]);
const HTML_EXTENSIONS = new Set(["html", "htm"]);

const ALLOWED_HTML_SANDBOX_TOKENS = new Set([
  "allow-scripts",
  "allow-forms",
  "allow-popups",
  "allow-popups-to-escape-sandbox",
  "allow-downloads",
]);

export const HTML_IFRAME_SANDBOX = Array.from(ALLOWED_HTML_SANDBOX_TOKENS).join(" ");

export function isHtmlExtension(ext: string): boolean {
  return HTML_EXTENSIONS.has(ext.toLowerCase());
}

export function buildHtmlPreviewHref(htmlKey: string, currentNoteKey?: string | null): string {
  const params = new URLSearchParams();
  if (currentNoteKey) {
    params.set("note", currentNoteKey);
  }
  params.set("preview", htmlKey);
  return `?${params.toString()}`;
}

const CALLOUT_ALIASES: Record<string, { kind: string; label: string }> = {
  note: { kind: "note", label: "Note" },
  abstract: { kind: "abstract", label: "Abstract" },
  summary: { kind: "abstract", label: "Summary" },
  tldr: { kind: "abstract", label: "TL;DR" },
  info: { kind: "info", label: "Info" },
  todo: { kind: "todo", label: "Todo" },
  tip: { kind: "tip", label: "Tip" },
  hint: { kind: "tip", label: "Hint" },
  important: { kind: "tip", label: "Important" },
  success: { kind: "success", label: "Success" },
  check: { kind: "success", label: "Check" },
  done: { kind: "success", label: "Done" },
  question: { kind: "question", label: "Question" },
  help: { kind: "question", label: "Help" },
  faq: { kind: "question", label: "FAQ" },
  warning: { kind: "warning", label: "Warning" },
  caution: { kind: "warning", label: "Caution" },
  attention: { kind: "warning", label: "Attention" },
  failure: { kind: "danger", label: "Failure" },
  fail: { kind: "danger", label: "Fail" },
  missing: { kind: "danger", label: "Missing" },
  danger: { kind: "danger", label: "Danger" },
  error: { kind: "danger", label: "Error" },
  bug: { kind: "danger", label: "Bug" },
  example: { kind: "example", label: "Example" },
  quote: { kind: "quote", label: "Quote" },
  cite: { kind: "quote", label: "Cite" },
};

let purifyHookInstalled = false;

function ensurePurifyHooks() {
  if (purifyHookInstalled) return;
  purifyHookInstalled = true;
  DOMPurify.addHook("uponSanitizeAttribute", (node, data) => {
    if (node.tagName !== "IFRAME") return;
    if (data.attrName === "src") {
      if (!data.attrValue.startsWith("/api/asset?")) {
        data.keepAttr = false;
      }
    } else if (data.attrName === "sandbox") {
      const safeTokens = data.attrValue
        .split(/\s+/)
        .map((token) => token.trim().toLowerCase())
        .filter((token) => ALLOWED_HTML_SANDBOX_TOKENS.has(token));
      data.attrValue = Array.from(new Set(safeTokens)).join(" ");
    }
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(text: string): string {
  return escapeHtml(text);
}

export function slugifyHeading(text: string): string {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]+/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "section";
}

function normalizeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item ?? "").trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[,\s]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function formatPropertyValue(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (Array.isArray(value)) {
    return value.map((v) => formatPropertyValue(v)).join(", ");
  }
  if (typeof value === "object" && value !== null) {
    return JSON.stringify(value);
  }
  return String(value ?? "");
}

export function extractFrontmatter(markdown: string): {
  frontmatter: FrontmatterData;
  body: string;
} {
  const empty: FrontmatterData = { tags: [], aliases: [], properties: [] };
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    return { frontmatter: empty, body: markdown };
  }

  const rawYaml = match[1];
  const body = markdown.slice(match[0].length);

  try {
    const parsed = yaml.load(rawYaml);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { frontmatter: empty, body };
    }

    const record = parsed as Record<string, unknown>;
    const title = typeof record.title === "string" ? record.title.trim() : undefined;
    const rawTags = [
      ...normalizeStringArray(record.tags),
      ...normalizeStringArray(record.tag),
    ].map((t) => t.replace(/^#/, ""));
    const tags = Array.from(new Set(rawTags));
    const aliases = Array.from(
      new Set([
        ...normalizeStringArray(record.aliases),
        ...normalizeStringArray(record.alias),
      ])
    );

    const properties: Array<{ key: string; value: string }> = [];
    for (const [k, v] of Object.entries(record)) {
      if (v === undefined || v === null || v === "") continue;
      const lower = k.toLowerCase();
      if (lower === "title" || lower === "tags" || lower === "tag" || lower === "aliases" || lower === "alias") {
        continue;
      }
      properties.push({ key: k, value: formatPropertyValue(v) });
    }

    return {
      frontmatter: { title, tags, aliases, properties },
      body,
    };
  } catch {
    // Gracefully fall back if frontmatter YAML has syntax issues
    return { frontmatter: empty, body };
  }
}

export interface VaultIndex {
  byExactKey: Map<string, VaultFileEntry>;
  byKeyWithoutExt: Map<string, VaultFileEntry>;
  byName: Map<string, VaultFileEntry[]>;
  byBasename: Map<string, VaultFileEntry[]>;
}

export function createVaultIndex(files: VaultFileEntry[]): VaultIndex {
  const byExactKey = new Map<string, VaultFileEntry>();
  const byKeyWithoutExt = new Map<string, VaultFileEntry>();
  const byName = new Map<string, VaultFileEntry[]>();
  const byBasename = new Map<string, VaultFileEntry[]>();

  for (const file of files) {
    const lowerKey = file.key.toLowerCase();
    byExactKey.set(lowerKey, file);

    if (file.isNote) {
      const noExt = lowerKey.replace(/\.md$/i, "");
      byKeyWithoutExt.set(noExt, file);
    }

    const lowerName = file.name.toLowerCase();
    const nameList = byName.get(lowerName) || [];
    nameList.push(file);
    byName.set(lowerName, nameList);

    const lowerBase = file.basename.toLowerCase();
    const baseList = byBasename.get(lowerBase) || [];
    baseList.push(file);
    byBasename.set(lowerBase, baseList);
  }

  return { byExactKey, byKeyWithoutExt, byName, byBasename };
}

function getDirname(key: string): string {
  const idx = key.lastIndexOf("/");
  return idx >= 0 ? key.slice(0, idx) : "";
}

function resolveRelativePath(baseDir: string, relativePath: string): string {
  const parts = baseDir ? baseDir.split("/") : [];
  for (const segment of relativePath.split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") {
      parts.pop();
    } else {
      parts.push(segment);
    }
  }
  return parts.join("/");
}

function pickClosestEntry(candidates: VaultFileEntry[], currentNoteKey: string): VaultFileEntry {
  if (candidates.length === 1) return candidates[0];
  const currentSegments = getDirname(currentNoteKey).split("/").filter(Boolean);

  let best = candidates[0];
  let bestScore = -1;

  for (const candidate of candidates) {
    const candSegments = getDirname(candidate.key).split("/").filter(Boolean);
    let shared = 0;
    while (
      shared < currentSegments.length &&
      shared < candSegments.length &&
      currentSegments[shared].toLowerCase() === candSegments[shared].toLowerCase()
    ) {
      shared++;
    }
    const score = shared * 100 - candSegments.length;
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best;
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function resolveVaultTarget(
  rawTarget: string,
  currentNoteKey: string,
  index: VaultIndex,
  preferNote: boolean
): VaultFileEntry | null {
  let target = safeDecodeURIComponent(rawTarget.trim());
  if (!target) return null;

  target = target.replace(/\\/g, "/");
  const isRootAnchored = target.startsWith("/");
  target = target.replace(/^\/+/, "");
  if (!target) return null;

  const currentDir = getDirname(currentNoteKey);

  // 1. Relative path resolution (./ or ../) or relative to current note's directory
  if (!isRootAnchored && (target.startsWith("./") || target.startsWith("../") || currentDir)) {
    const rel = resolveRelativePath(currentDir, target).toLowerCase();
    const exactRel = index.byExactKey.get(rel) || index.byKeyWithoutExt.get(rel);
    if (exactRel) return exactRel;
  }

  const lower = target.toLowerCase();

  // 2. Exact full path match
  const exact = index.byExactKey.get(lower);
  if (exact) return exact;

  // 3. Path without .md extension
  const exactNoExt = index.byKeyWithoutExt.get(lower.replace(/\.md$/i, ""));
  if (exactNoExt) return exactNoExt;

  // 4. Shortest-path match by filename (with extension)
  const byNameMatches = index.byName.get(lower);
  if (byNameMatches && byNameMatches.length > 0) {
    return pickClosestEntry(byNameMatches, currentNoteKey);
  }

  // 5. Shortest-path match by basename (without extension)
  const byBaseMatches = index.byBasename.get(lower.replace(/\.md$/i, ""));
  if (byBaseMatches && byBaseMatches.length > 0) {
    const filtered = preferNote
      ? byBaseMatches.filter((f) => f.isNote)
      : byBaseMatches;
    const pool = filtered.length > 0 ? filtered : byBaseMatches;
    return pickClosestEntry(pool, currentNoteKey);
  }

  return null;
}

function parseEmbedWidth(aliasPart?: string): { alt?: string; width?: number } {
  if (!aliasPart) return {};
  const trimmed = aliasPart.trim();
  const sizeMatch = trimmed.match(/^(\d+)(?:x\d+)?$/);
  if (sizeMatch) {
    return { width: Number.parseInt(sizeMatch[1], 10) };
  }
  return { alt: trimmed };
}

function parseHtmlEmbedOptions(aliasPart?: string): { title?: string; height?: number } {
  if (!aliasPart) return {};
  const trimmed = aliasPart.trim();
  if (!trimmed) return {};
  const heightMatch = trimmed.match(/^(?:\d+x)?(\d+)$/i);
  if (heightMatch) {
    const parsed = Number.parseInt(heightMatch[1], 10);
    if (Number.isFinite(parsed)) {
      return { height: Math.min(1200, Math.max(240, parsed)) };
    }
  }
  return { title: trimmed };
}

function renderHtmlEmbedCard(
  resolved: VaultFileEntry,
  currentNoteKey: string,
  aliasPart?: string
): string {
  const { title, height } = parseHtmlEmbedOptions(aliasPart);
  const displayTitle = title || resolved.name;
  const assetUrl = `/api/asset?key=${encodeURIComponent(resolved.key)}`;
  const previewHref = buildHtmlPreviewHref(resolved.key, currentNoteKey);
  const heightStyle = height ? ` style="height:${height}px"` : "";
  return `<div class="obs-embed obs-embed-html"><div class="obs-embed-html-bar"><div class="obs-embed-html-meta"><span class="obs-embed-badge">HTML</span><span class="obs-embed-html-title" title="${escapeAttr(resolved.key)}">${escapeHtml(displayTitle)}</span></div><div class="obs-embed-html-actions"><a href="${escapeAttr(previewHref)}" class="obs-embed-action is-primary" data-html-key="${escapeAttr(resolved.key)}">全屏预览</a><a href="${escapeAttr(assetUrl)}" target="_blank" rel="noopener noreferrer" class="obs-embed-action">新标签页</a></div></div><iframe src="${escapeAttr(assetUrl)}" title="${escapeAttr(displayTitle)}" loading="lazy" sandbox="${HTML_IFRAME_SANDBOX}" referrerpolicy="no-referrer"${heightStyle}></iframe></div>`;
}

function transformTextSegment(
  segment: string,
  currentNoteKey: string,
  index: VaultIndex,
  inlineTags: Set<string>
): string {
  // 1. Obsidian embeds: ![[target|aliasOrWidth]]
  let out = segment.replace(/!\[\[([^\]]+)\]\]/g, (_full, inner: string) => {
    const [targetWithHeading, aliasPart] = inner.split("|");
    const [rawTarget, rawHeading] = targetWithHeading.split("#");
    const resolved = resolveVaultTarget(rawTarget, currentNoteKey, index, false);

    if (!resolved) {
      return `<span class="obs-embed-missing">未找到附件：${escapeHtml(rawTarget.trim())}</span>`;
    }

    const assetUrl = `/api/asset?key=${encodeURIComponent(resolved.key)}`;

    if (IMAGE_EXTENSIONS.has(resolved.ext)) {
      const { alt, width } = parseEmbedWidth(aliasPart);
      const safeAlt = escapeAttr(alt || resolved.basename);
      const widthAttr = width ? ` style="max-width:${Math.min(width, 1600)}px"` : "";
      return `<figure class="obs-embed obs-embed-image"><img src="${escapeAttr(assetUrl)}" alt="${safeAlt}" loading="lazy" class="obs-img" data-lightbox-src="${escapeAttr(assetUrl)}"${widthAttr} /></figure>`;
    }

    if (resolved.ext === "pdf") {
      return `<div class="obs-embed obs-embed-pdf"><div class="obs-embed-pdf-bar"><span>PDF：${escapeHtml(resolved.name)}</span><a href="${escapeAttr(assetUrl)}" target="_blank" rel="noopener noreferrer">新标签页打开</a></div><iframe src="${escapeAttr(assetUrl)}" title="${escapeAttr(resolved.name)}" loading="lazy"></iframe></div>`;
    }

    if (isHtmlExtension(resolved.ext)) {
      return renderHtmlEmbedCard(resolved, currentNoteKey, aliasPart);
    }

    if (AUDIO_EXTENSIONS.has(resolved.ext)) {
      return `<div class="obs-embed obs-embed-media"><audio controls src="${escapeAttr(assetUrl)}"></audio></div>`;
    }

    if (VIDEO_EXTENSIONS.has(resolved.ext)) {
      return `<div class="obs-embed obs-embed-media"><video controls src="${escapeAttr(assetUrl)}"></video></div>`;
    }

    if (resolved.isNote) {
      const display = aliasPart?.trim() || resolved.basename;
      const headingSlug = rawHeading ? slugifyHeading(rawHeading) : "";
      const href = `?note=${encodeURIComponent(resolved.key)}${headingSlug ? `#${encodeURIComponent(headingSlug)}` : ""}`;
      return `<div class="obs-embed obs-embed-note"><span class="obs-embed-badge">嵌入笔记</span><a href="${escapeAttr(href)}" class="obs-wikilink" data-note-key="${escapeAttr(resolved.key)}"${headingSlug ? ` data-note-heading="${escapeAttr(headingSlug)}"` : ""}>${escapeHtml(display)}</a></div>`;
    }

    return `<a href="${escapeAttr(assetUrl)}" target="_blank" rel="noopener noreferrer" class="obs-wikilink">${escapeHtml(aliasPart?.trim() || resolved.name)}</a>`;
  });

  // 2. Obsidian wikilinks: [[target#heading|alias]]
  out = out.replace(/\[\[([^\]]+)\]\]/g, (_full, inner: string) => {
    const [targetWithHeading, aliasPart] = inner.split("|");
    const hashIdx = targetWithHeading.indexOf("#");
    const rawTarget = (hashIdx >= 0 ? targetWithHeading.slice(0, hashIdx) : targetWithHeading).trim();
    const rawHeading = hashIdx >= 0 ? targetWithHeading.slice(hashIdx + 1).trim() : "";

    // Same-note heading link: [[#Section]]
    if (!rawTarget && rawHeading) {
      const slug = slugifyHeading(rawHeading);
      const display = aliasPart?.trim() || rawHeading;
      return `<a href="#${escapeAttr(slug)}" class="obs-wikilink" data-note-key="${escapeAttr(currentNoteKey)}" data-note-heading="${escapeAttr(slug)}">${escapeHtml(display)}</a>`;
    }

    const resolved = resolveVaultTarget(rawTarget, currentNoteKey, index, true);
    const display =
      aliasPart?.trim() ||
      (rawHeading ? `${rawTarget} › ${rawHeading}` : rawTarget.split("/").pop() || rawTarget);

    if (!resolved) {
      return `<span class="obs-wikilink is-unresolved" title="未找到笔记：${escapeAttr(rawTarget)}">${escapeHtml(display)}</span>`;
    }

    if (resolved.isNote) {
      const headingSlug = rawHeading ? slugifyHeading(rawHeading) : "";
      const href = `?note=${encodeURIComponent(resolved.key)}${headingSlug ? `#${encodeURIComponent(headingSlug)}` : ""}`;
      return `<a href="${escapeAttr(href)}" class="obs-wikilink" data-note-key="${escapeAttr(resolved.key)}"${headingSlug ? ` data-note-heading="${escapeAttr(headingSlug)}"` : ""}>${escapeHtml(display)}</a>`;
    }

    if (isHtmlExtension(resolved.ext)) {
      const previewHref = buildHtmlPreviewHref(resolved.key, currentNoteKey);
      return `<a href="${escapeAttr(previewHref)}" class="obs-wikilink obs-html-link" data-html-key="${escapeAttr(resolved.key)}">${escapeHtml(display)}<span class="obs-html-badge" aria-hidden="true">HTML</span></a>`;
    }

    const assetUrl = `/api/asset?key=${encodeURIComponent(resolved.key)}`;
    return `<a href="${escapeAttr(assetUrl)}" target="_blank" rel="noopener noreferrer" class="obs-wikilink">${escapeHtml(display)}</a>`;
  });

  // 3. Obsidian highlights: ==highlighted text==
  out = out.replace(/==([^=\n]+)==/g, (_full, text: string) => `<mark class="obs-mark">${text}</mark>`);

  // 4. Inline Obsidian tags: #tag or #parent/child (not headings, not hex colors, not URL fragments)
  out = out.replace(
    /(<[^>]+>|\]\([^)\n]*\))|(^|[\s(（【\[])#([\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*)/gu,
    (full, ignored: string | undefined, prefix: string | undefined, tag: string | undefined) => {
      if (ignored || !tag) {
        return full;
      }
      // Skip pure numeric or hex color-like tokens (#123, #fff, #1a2b3c)
      if (/^[0-9]+$/.test(tag) || /^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(tag)) {
        return full;
      }
      inlineTags.add(tag);
      return `${prefix || ""}<span class="obs-tag">#${escapeHtml(tag)}</span>`;
    }
  );

  return out;
}

function isEscaped(text: string, index: number): boolean {
  let backslashes = 0;
  for (let i = index - 1; i >= 0 && text[i] === "\\"; i--) {
    backslashes++;
  }
  return backslashes % 2 === 1;
}

function findClosingDoubleDollar(text: string, start: number): number {
  for (let i = start; i < text.length - 1; i++) {
    if (text[i] === "$" && text[i + 1] === "$" && !isEscaped(text, i)) {
      return i;
    }
  }
  return -1;
}

function findClosingSingleDollar(text: string, start: number): number {
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\n" || ch === "\r") {
      return -1;
    }
    if (ch === "$" && !isEscaped(text, i)) {
      const prev = text[i - 1];
      const next = text[i + 1];
      if (prev && !/[ \t]/.test(prev) && next !== "$" && !(next && /[0-9]/.test(next))) {
        return i;
      }
    }
  }
  return -1;
}

function renderMathExpression(
  tex: string,
  displayMode: boolean,
  inlineContainer = false
): string {
  const trimmed = tex.trim();
  if (!trimmed) return "";

  const rendered = katex.renderToString(trimmed, {
    displayMode,
    throwOnError: false,
    strict: "ignore",
    trust: false,
    output: "htmlAndMathml",
  });

  if (displayMode) {
    const tag = inlineContainer ? "span" : "div";
    const suffix = inlineContainer ? "" : "\n";
    return `<${tag} class="obs-math obs-math-display" data-math-display="true">${rendered}</${tag}>${suffix}`;
  }

  return `<span class="obs-math obs-math-inline">${rendered}</span>`;
}

export function detectMermaidDiagramLabel(source: string): string {
  const lines = source.split(/\r?\n/);
  let inFrontmatter = false;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    if (i === 0 && trimmed === "---") {
      inFrontmatter = true;
      continue;
    }
    if (inFrontmatter) {
      if (trimmed === "---") {
        inFrontmatter = false;
      }
      continue;
    }
    if (trimmed.startsWith("%%")) continue;

    const head = trimmed.toLowerCase();
    if (/^(flowchart|graph)\b/.test(head)) return "流程图";
    if (/^sequencediagram\b/.test(head)) return "时序图";
    if (/^classdiagram\b/.test(head)) return "类图";
    if (/^statediagram(?:-v2)?\b/.test(head)) return "状态图";
    if (/^erdiagram\b/.test(head)) return "ER 图";
    if (/^gantt\b/.test(head)) return "甘特图";
    if (/^pie\b/.test(head)) return "饼图";
    if (/^mindmap\b/.test(head)) return "思维导图";
    if (/^timeline\b/.test(head)) return "时间线";
    if (/^gitgraph\b/.test(head)) return "Git 图";
    if (/^journey\b/.test(head)) return "用户旅程";
    if (/^quadrantchart\b/.test(head)) return "象限图";
    if (/^xychart(?:-beta)?\b/.test(head)) return "坐标图表";
    if (/^architecture(?:-beta)?\b/.test(head)) return "架构图";
    if (/^block(?:-beta)?\b/.test(head)) return "框图";
    if (/^sankey(?:-beta)?\b/.test(head)) return "桑基图";
    if (/^kanban\b/.test(head)) return "看板";
    if (/^c4\w*\b/.test(head)) return "C4 架构图";
    break;
  }

  return "流程图";
}

function renderMermaidBlock(source: string): string {
  const trimmedSource = source.trim();
  const diagramLabel = detectMermaidDiagramLabel(trimmedSource);

  return [
    `<div class="mermaid-block" data-mermaid-block="true" data-mermaid-view="diagram">`,
    `<div class="mermaid-block-header">`,
    `<div class="mermaid-block-meta"><span class="mermaid-badge">Mermaid</span><span class="mermaid-kind">${escapeHtml(diagramLabel)}</span></div>`,
    `<div class="mermaid-block-actions">`,
    `<button type="button" class="mermaid-action-btn" data-mermaid-toggle="true">源码</button>`,
    `<button type="button" class="mermaid-action-btn" data-mermaid-zoom="true" disabled>放大</button>`,
    `<button type="button" class="mermaid-action-btn" data-mermaid-copy="true">复制</button>`,
    `</div>`,
    `</div>`,
    `<div class="mermaid-stage" data-mermaid-stage="true"><div class="mermaid-loading">正在渲染图表...</div></div>`,
    `<pre class="mermaid-source" data-mermaid-source="true" hidden><code class="language-mermaid">${escapeHtml(trimmedSource)}</code></pre>`,
    `</div>\n`,
  ].join("");
}

function extractPlainTextFromTokens(tokens: Token[]): string {
  const parts: string[] = [];

  for (const token of tokens) {
    const anyToken = token as Token & {
      text?: string;
      tokens?: Token[];
    };

    if (anyToken.type === "inlineMath" && typeof anyToken.text === "string") {
      parts.push(anyToken.text);
      continue;
    }

    if (Array.isArray(anyToken.tokens) && anyToken.tokens.length > 0) {
      parts.push(extractPlainTextFromTokens(anyToken.tokens));
      continue;
    }

    if (anyToken.type === "html" && typeof anyToken.text === "string") {
      parts.push(anyToken.text.replace(/<[^>]+>/g, ""));
      continue;
    }

    if (typeof anyToken.text === "string") {
      parts.push(anyToken.text);
    }
  }

  return parts.join("").replace(/\s+/g, " ").trim();
}

function splitProtectedInlineSegments(
  text: string
): Array<{ value: string; protected: boolean }> {
  const segments: Array<{ value: string; protected: boolean }> = [];
  let cursor = 0;
  let i = 0;

  const pushPlain = (end: number) => {
    if (end > cursor) {
      segments.push({ value: text.slice(cursor, end), protected: false });
    }
  };

  while (i < text.length) {
    const ch = text[i];

    // 1. Inline code spans (`...`)
    if (ch === "`") {
      let tickEnd = i;
      while (tickEnd < text.length && text[tickEnd] === "`") {
        tickEnd++;
      }
      const tickLen = tickEnd - i;
      let search = tickEnd;
      let closeStart = -1;

      while (search < text.length) {
        if (text[search] === "\n" && text[search + 1] === "\n") {
          break;
        }
        if (text[search] === "`") {
          let runEnd = search;
          while (runEnd < text.length && text[runEnd] === "`") {
            runEnd++;
          }
          if (runEnd - search === tickLen) {
            closeStart = search;
            break;
          }
          search = runEnd;
          continue;
        }
        search++;
      }

      if (closeStart >= 0) {
        pushPlain(i);
        const end = closeStart + tickLen;
        segments.push({ value: text.slice(i, end), protected: true });
        i = end;
        cursor = end;
        continue;
      }

      i = tickEnd;
      continue;
    }

    // 2. Display math ($$...$$) and inline math ($...$)
    if (ch === "$" && !isEscaped(text, i)) {
      if (text[i + 1] === "$") {
        const closeIdx = findClosingDoubleDollar(text, i + 2);
        if (closeIdx > i + 2 && text.slice(i + 2, closeIdx).trim().length > 0) {
          pushPlain(i);
          const end = closeIdx + 2;
          segments.push({ value: text.slice(i, end), protected: true });
          i = end;
          cursor = end;
          continue;
        }
        i += 2;
        continue;
      }

      if (i + 1 < text.length && !/\s/.test(text[i + 1])) {
        const closeIdx = findClosingSingleDollar(text, i + 1);
        if (closeIdx > i + 1) {
          pushPlain(i);
          const end = closeIdx + 1;
          segments.push({ value: text.slice(i, end), protected: true });
          i = end;
          cursor = end;
          continue;
        }
      }
    }

    i++;
  }

  pushPlain(text.length);
  return segments;
}

/**
 * Applies Obsidian transformations while strictly skipping fenced code blocks,
 * inline code spans, and LaTeX math expressions.
 */
function preprocessObsidianMarkdown(
  markdown: string,
  currentNoteKey: string,
  index: VaultIndex,
  inlineTags: Set<string>
): string {
  // Split out fenced code blocks first (``` or ~~~)
  const fenceRegex = /(^[ \t]*(?:```|~~~)[^\n]*\n[\s\S]*?^[ \t]*(?:```|~~~)[ \t]*$)/gm;
  const parts = markdown.split(fenceRegex);

  return parts
    .map((part, idx) => {
      // Odd indices are matched fenced code blocks
      if (idx % 2 === 1) return part;

      return splitProtectedInlineSegments(part)
        .map((segment) =>
          segment.protected
            ? segment.value
            : transformTextSegment(segment.value, currentNoteKey, index, inlineTags)
        )
        .join("");
    })
    .join("");
}

export function renderObsidianNote(
  rawMarkdown: string,
  currentNoteKey: string,
  files: VaultFileEntry[]
): ParsedObsidianNote {
  ensurePurifyHooks();

  const { frontmatter, body } = extractFrontmatter(rawMarkdown);
  const index = createVaultIndex(files);
  const inlineTags = new Set<string>();
  const toc: TocItem[] = [];
  const usedHeadingIds = new Map<string, number>();

  const preprocessed = preprocessObsidianMarkdown(body, currentNoteKey, index, inlineTags);

  const marked = new Marked({
    gfm: true,
    breaks: true,
  });

  marked.use({
    extensions: [
      {
        name: "blockMath",
        level: "block",
        start(src: string) {
          const match = src.match(/(?:^|\n)[ \t]{0,3}\$\$/);
          if (!match || match.index === undefined) return undefined;
          return match[0].startsWith("\n") ? match.index + 1 : match.index;
        },
        tokenizer(src: string) {
          const leadMatch = src.match(/^[ \t]{0,3}\$\$/);
          if (!leadMatch) return undefined;
          const openEnd = leadMatch[0].length;
          const closeIdx = findClosingDoubleDollar(src, openEnd);
          if (closeIdx < 0) return undefined;

          const afterClose = src.slice(closeIdx + 2);
          const trailingMatch = afterClose.match(/^[ \t]*(?:\r?\n|$)/);
          if (!trailingMatch) return undefined;

          const content = src.slice(openEnd, closeIdx).trim();
          if (!content) return undefined;

          return {
            type: "blockMath",
            raw: src.slice(0, closeIdx + 2 + trailingMatch[0].length),
            text: content,
          };
        },
        renderer(token) {
          return renderMathExpression(String(token.text ?? ""), true, false);
        },
      },
      {
        name: "inlineMath",
        level: "inline",
        start(src: string) {
          const idx = src.indexOf("$");
          return idx >= 0 ? idx : undefined;
        },
        tokenizer(src: string) {
          if (src.startsWith("$$")) {
            const closeIdx = findClosingDoubleDollar(src, 2);
            if (closeIdx > 2) {
              const content = src.slice(2, closeIdx).trim();
              if (content) {
                return {
                  type: "inlineMath",
                  raw: src.slice(0, closeIdx + 2),
                  text: content,
                  displayMode: true,
                };
              }
            }
            return undefined;
          }

          if (src.startsWith("$") && src.length >= 3 && !/\s/.test(src[1])) {
            const closeIdx = findClosingSingleDollar(src, 1);
            if (closeIdx > 1) {
              const content = src.slice(1, closeIdx);
              if (content) {
                return {
                  type: "inlineMath",
                  raw: src.slice(0, closeIdx + 1),
                  text: content,
                  displayMode: false,
                };
              }
            }
          }

          return undefined;
        },
        renderer(token) {
          return renderMathExpression(
            String(token.text ?? ""),
            Boolean((token as { displayMode?: boolean }).displayMode),
            true
          );
        },
      },
    ],
    renderer: {
      heading({ tokens, depth }) {
        const innerHtml = this.parser.parseInline(tokens);
        const plainText = extractPlainTextFromTokens(tokens) || innerHtml.replace(/<[^>]+>/g, "").trim();
        const baseSlug = slugifyHeading(plainText);
        const count = usedHeadingIds.get(baseSlug) || 0;
        usedHeadingIds.set(baseSlug, count + 1);
        const id = count === 0 ? baseSlug : `${baseSlug}-${count}`;

        if (depth >= 1 && depth <= 4 && plainText) {
          toc.push({ id, text: plainText, depth });
        }

        return `<h${depth} id="${escapeAttr(id)}" class="note-heading">${innerHtml}<a class="heading-anchor" href="#${escapeAttr(id)}" aria-label="锚点链接">#</a></h${depth}>\n`;
      },

      code({ text, lang }) {
        const normalizedLang = (lang || "").trim().split(/\s+/)[0].toLowerCase();

        if (normalizedLang === "mermaid") {
          return renderMermaidBlock(text);
        }

        if (normalizedLang === "math") {
          return renderMathExpression(text, true, false);
        }

        let highlighted = "";
        let displayLang = normalizedLang || "text";

        if (normalizedLang && hljs.getLanguage(normalizedLang)) {
          highlighted = hljs.highlight(text, { language: normalizedLang }).value;
        } else {
          highlighted = escapeHtml(text);
        }

        return `<div class="code-block"><div class="code-block-header"><span class="code-lang">${escapeHtml(displayLang)}</span><button type="button" class="code-copy-btn" data-copy-code="true">复制</button></div><pre><code class="hljs language-${escapeAttr(displayLang)}">${highlighted}</code></pre></div>\n`;
      },

      image({ href, title, text }) {
        const trimmedHref = (href || "").trim();
        let finalSrc = trimmedHref;
        const isExternal =
          /^https?:\/\//i.test(trimmedHref) ||
          trimmedHref.startsWith("data:") ||
          trimmedHref.startsWith("/api/asset?");

        if (!isExternal && trimmedHref) {
          const hashIdx = trimmedHref.indexOf("#");
          const rawTarget = (hashIdx >= 0 ? trimmedHref.slice(0, hashIdx) : trimmedHref).trim();
          const resolved = rawTarget
            ? resolveVaultTarget(rawTarget, currentNoteKey, index, false)
            : null;
          if (resolved) {
            if (isHtmlExtension(resolved.ext)) {
              return renderHtmlEmbedCard(resolved, currentNoteKey, text || title || undefined);
            }
            finalSrc = `/api/asset?key=${encodeURIComponent(resolved.key)}`;
          } else if (/\.html?$/i.test(rawTarget)) {
            const decodedTarget = safeDecodeURIComponent(rawTarget);
            return `<span class="obs-embed-missing">未找到附件：${escapeHtml(decodedTarget)}</span>`;
          }
        }

        const safeSrc = escapeAttr(finalSrc);
        const safeAlt = escapeAttr(text || "");
        const titleAttr = title ? ` title="${escapeAttr(title)}"` : "";
        return `<img src="${safeSrc}" alt="${safeAlt}"${titleAttr} loading="lazy" class="obs-img" data-lightbox-src="${safeSrc}" />`;
      },

      link({ href, title, tokens }) {
        const innerHtml = this.parser.parseInline(tokens);
        const titleAttr = title ? ` title="${escapeAttr(title)}"` : "";
        const trimmedHref = (href || "").trim();

        if (!trimmedHref) {
          return `<a${titleAttr}>${innerHtml}</a>`;
        }

        // External URLs / explicit URI schemes / protocol-relative URLs
        if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmedHref) || trimmedHref.startsWith("//")) {
          const isWebExternal = /^https?:\/\//i.test(trimmedHref) || trimmedHref.startsWith("//");
          const extraAttrs = isWebExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
          return `<a href="${escapeAttr(trimmedHref)}"${titleAttr}${extraAttrs}>${innerHtml}</a>`;
        }

        // Already-resolved internal app links
        if (trimmedHref.startsWith("/api/") || trimmedHref.startsWith("?")) {
          return `<a href="${escapeAttr(trimmedHref)}"${titleAttr}>${innerHtml}</a>`;
        }

        const hashIdx = trimmedHref.indexOf("#");
        const rawTarget = (hashIdx >= 0 ? trimmedHref.slice(0, hashIdx) : trimmedHref).trim();
        const rawHeading = hashIdx >= 0 ? trimmedHref.slice(hashIdx + 1).trim() : "";
        const decodedHeading = rawHeading ? safeDecodeURIComponent(rawHeading) : "";
        const headingSlug = decodedHeading ? slugifyHeading(decodedHeading) : "";

        // Same-note heading link: [text](#heading)
        if (!rawTarget && headingSlug) {
          return `<a href="#${escapeAttr(headingSlug)}" class="obs-wikilink" data-note-key="${escapeAttr(currentNoteKey)}" data-note-heading="${escapeAttr(headingSlug)}"${titleAttr}>${innerHtml}</a>`;
        }

        if (!rawTarget) {
          return `<a href="#"${titleAttr}>${innerHtml}</a>`;
        }

        const resolved = resolveVaultTarget(rawTarget, currentNoteKey, index, true);
        if (!resolved) {
          const decodedTarget = safeDecodeURIComponent(rawTarget);
          const fallbackTitle = title || `未找到笔记：${decodedTarget}`;
          return `<span class="obs-wikilink is-unresolved" title="${escapeAttr(fallbackTitle)}">${innerHtml}</span>`;
        }

        if (resolved.isNote) {
          const noteHref = `?note=${encodeURIComponent(resolved.key)}${headingSlug ? `#${encodeURIComponent(headingSlug)}` : ""}`;
          return `<a href="${escapeAttr(noteHref)}" class="obs-wikilink" data-note-key="${escapeAttr(resolved.key)}"${headingSlug ? ` data-note-heading="${escapeAttr(headingSlug)}"` : ""}${titleAttr}>${innerHtml}</a>`;
        }

        if (isHtmlExtension(resolved.ext)) {
          const previewHref = buildHtmlPreviewHref(resolved.key, currentNoteKey);
          return `<a href="${escapeAttr(previewHref)}" class="obs-wikilink obs-html-link" data-html-key="${escapeAttr(resolved.key)}"${titleAttr}>${innerHtml}<span class="obs-html-badge" aria-hidden="true">HTML</span></a>`;
        }

        const assetUrl = `/api/asset?key=${encodeURIComponent(resolved.key)}`;
        return `<a href="${escapeAttr(assetUrl)}" target="_blank" rel="noopener noreferrer" class="obs-wikilink"${titleAttr}>${innerHtml}</a>`;
      },

      blockquote({ tokens }) {
        const innerHtml = this.parser.parse(tokens).trim();
        const calloutMatch = innerHtml.match(
          /^<p>\[!([a-zA-Z0-9_-]+)\]([+-])?(?:[ \t]*([^\n<]*))?(?:(?:<br\s*\/?>|\r?\n)([\s\S]*?))?<\/p>([\s\S]*)$/
        );

        if (!calloutMatch) {
          return `<blockquote>${innerHtml}</blockquote>\n`;
        }

        const rawType = calloutMatch[1].toLowerCase();
        const fold = calloutMatch[2] || "";
        const customTitle = (calloutMatch[3] || "").trim();
        const firstParaRest = (calloutMatch[4] || "").trim();
        const restHtml = (calloutMatch[5] || "").trim();

        const meta = CALLOUT_ALIASES[rawType] || {
          kind: "note",
          label: rawType.charAt(0).toUpperCase() + rawType.slice(1),
        };
        const titleText = customTitle || meta.label;
        const bodyHtml = `${firstParaRest ? `<p>${firstParaRest}</p>` : ""}${restHtml}`;

        if (fold === "+" || fold === "-") {
          const openAttr = fold === "+" ? " open" : "";
          return `<details class="callout callout-${meta.kind}" data-callout="${meta.kind}"${openAttr}><summary class="callout-title"><span class="callout-title-text">${escapeHtml(titleText)}</span></summary>${bodyHtml ? `<div class="callout-content">${bodyHtml}</div>` : ""}</details>\n`;
        }

        return `<div class="callout callout-${meta.kind}" data-callout="${meta.kind}"><div class="callout-title"><span class="callout-title-text">${escapeHtml(titleText)}</span></div>${bodyHtml ? `<div class="callout-content">${bodyHtml}</div>` : ""}</div>\n`;
      },
    },
  });

  const rawHtml = marked.parse(preprocessed) as string;

  const cleanHtml = DOMPurify.sanitize(rawHtml, {
    ADD_TAGS: [
      "details",
      "summary",
      "mark",
      "iframe",
      "figure",
      "figcaption",
      "audio",
      "video",
      "source",
      "semantics",
      "annotation",
    ],
    ADD_ATTR: [
      "open",
      "hidden",
      "disabled",
      "data-callout",
      "data-note-key",
      "data-note-heading",
      "data-html-key",
      "data-copy-code",
      "data-lightbox-src",
      "data-math-display",
      "data-mermaid-block",
      "data-mermaid-view",
      "data-mermaid-stage",
      "data-mermaid-source",
      "data-mermaid-toggle",
      "data-mermaid-zoom",
      "data-mermaid-copy",
      "encoding",
      "xmlns",
      "loading",
      "controls",
      "target",
      "rel",
      "aria-label",
      "aria-hidden",
      "sandbox",
      "referrerpolicy",
      "style",
    ],
  });

  return {
    frontmatter,
    html: cleanHtml,
    toc,
    inlineTags: Array.from(inlineTags),
  };
}
