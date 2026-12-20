import type { InitializeConfig } from "mermaid";
import {
  computeAccentTokens,
  DEFAULT_ACCENT_ID,
  hexToRgb,
  rgbToHex,
  type AccentPreference,
  type ResolvedTheme,
} from "./theme";

export interface MermaidRenderTheme {
  theme: ResolvedTheme;
  accent: AccentPreference;
}

export interface MermaidRenderOutput {
  svg: string;
  bindFunctions?: (element: Element) => void;
}

type MermaidModule = typeof import("mermaid");

let mermaidPromise: Promise<MermaidModule> | null = null;
let renderSeq = 0;

function loadMermaid(): Promise<MermaidModule> {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid");
  }
  return mermaidPromise;
}

function mixHex(aHex: string, bHex: string, weightA: number): string {
  const a = hexToRgb(aHex);
  const b = hexToRgb(bHex);
  const w = Math.min(1, Math.max(0, weightA));
  return rgbToHex({
    r: Math.round(a.r * w + b.r * (1 - w)),
    g: Math.round(a.g * w + b.g * (1 - w)),
    b: Math.round(a.b * w + b.b * (1 - w)),
  });
}

export function readCurrentMermaidTheme(): MermaidRenderTheme {
  if (typeof document === "undefined") {
    return { theme: "light", accent: DEFAULT_ACCENT_ID };
  }
  const root = document.documentElement;
  const theme: ResolvedTheme = root.dataset.theme === "dark" ? "dark" : "light";
  const accent: AccentPreference = root.dataset.accent || DEFAULT_ACCENT_ID;
  return { theme, accent };
}

export function getMermaidThemeSignature({ theme, accent }: MermaidRenderTheme): string {
  return `${theme}:${accent}`;
}

export function buildMermaidConfig({ theme, accent }: MermaidRenderTheme): InitializeConfig {
  const isDark = theme === "dark";
  const accentTokens = computeAccentTokens(accent, theme);
  const accentHex = accentTokens["--accent"] || (isDark ? "#8c72ff" : "#6b4eff");

  const surface = isDark ? "#191c22" : "#ffffff";
  const sidebar = isDark ? "#16181e" : "#f3f1ec";
  const codeBg = isDark ? "#101217" : "#f5f3ee";
  const textPrimary = isDark ? "#e6e8ec" : "#1f2328";
  const textSecondary = isDark ? "#a1a8b5" : "#57606a";
  const borderSubtle = isDark ? "#252933" : "#e6e3da";
  const borderStrong = isDark ? "#343a47" : "#d5d1c6";

  const primaryColor = mixHex(accentHex, surface, isDark ? 0.24 : 0.12);
  const secondaryColor = isDark ? "#222630" : sidebar;
  const tertiaryColor = isDark ? "#1c2028" : codeBg;
  const noteBg = mixHex(accentHex, surface, isDark ? 0.16 : 0.08);
  const fontFamily =
    '-apple-system, BlinkMacSystemFont, "Inter", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif';

  return {
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    theme: "base",
    darkMode: isDark,
    fontFamily,
    flowchart: {
      curve: "basis",
      padding: 16,
      nodeSpacing: 46,
      rankSpacing: 52,
    },
    themeVariables: {
      darkMode: isDark,
      background: surface,
      fontFamily,
      fontSize: "14px",
      primaryColor,
      primaryTextColor: textPrimary,
      primaryBorderColor: accentHex,
      secondaryColor,
      secondaryTextColor: textPrimary,
      secondaryBorderColor: borderStrong,
      tertiaryColor,
      tertiaryTextColor: textPrimary,
      tertiaryBorderColor: borderSubtle,
      lineColor: textSecondary,
      textColor: textPrimary,
      mainBkg: primaryColor,
      nodeBkg: primaryColor,
      nodeBorder: accentHex,
      clusterBkg: sidebar,
      clusterBorder: borderStrong,
      defaultLinkColor: textSecondary,
      titleColor: textPrimary,
      edgeLabelBackground: surface,
      actorBkg: primaryColor,
      actorBorder: accentHex,
      actorTextColor: textPrimary,
      actorLineColor: borderStrong,
      signalColor: textSecondary,
      signalTextColor: textPrimary,
      labelBoxBkgColor: secondaryColor,
      labelBoxBorderColor: borderStrong,
      labelTextColor: textPrimary,
      loopTextColor: textPrimary,
      noteBkgColor: noteBg,
      noteBorderColor: accentHex,
      noteTextColor: textPrimary,
      activationBkgColor: secondaryColor,
      activationBorderColor: accentHex,
      sectionBkgColor: secondaryColor,
      altSectionBkgColor: tertiaryColor,
      gridColor: borderSubtle,
      cScale0: primaryColor,
      cScale1: secondaryColor,
      cScale2: tertiaryColor,
    },
  };
}

export async function renderMermaidDiagram(
  source: string,
  renderTheme: MermaidRenderTheme
): Promise<MermaidRenderOutput> {
  const mermaidModule = await loadMermaid();
  const mermaid = mermaidModule.default;
  const config = buildMermaidConfig(renderTheme);
  const id = `r2-kb-mermaid-${++renderSeq}`;

  const result = await mermaid.render(id, source, { config });
  return {
    svg: result.svg,
    bindFunctions: result.bindFunctions
      ? (el: Element) => result.bindFunctions?.(el)
      : undefined,
  };
}

function formatMermaidError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "未知语法错误");
  const firstLine = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  return firstLine ? firstLine.slice(0, 220) : "请检查 Mermaid 图表语法是否正确。";
}

function escapeErrorText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface RenderMermaidBlocksOptions {
  theme: MermaidRenderTheme;
  isCancelled: () => boolean;
  renderer?: (source: string, theme: MermaidRenderTheme) => Promise<MermaidRenderOutput>;
}

export async function renderMermaidBlocksInContainer(
  container: HTMLElement,
  { theme, isCancelled, renderer = renderMermaidDiagram }: RenderMermaidBlocksOptions
): Promise<void> {
  const blocks = Array.from(
    container.querySelectorAll<HTMLElement>('[data-mermaid-block="true"]')
  );
  if (blocks.length === 0) return;

  const signature = getMermaidThemeSignature(theme);

  for (const block of blocks) {
    if (isCancelled()) return;
    if (block.dataset.mermaidRenderedSignature === signature) {
      continue;
    }

    const stageEl = block.querySelector<HTMLElement>('[data-mermaid-stage="true"]');
    const sourceEl = block.querySelector<HTMLElement>('[data-mermaid-source="true"]');
    const codeEl = sourceEl?.querySelector("code");
    const zoomBtn = block.querySelector<HTMLButtonElement>('[data-mermaid-zoom="true"]');
    const toggleBtn = block.querySelector<HTMLButtonElement>('[data-mermaid-toggle="true"]');

    if (!stageEl || !codeEl) continue;

    const source = (codeEl.textContent || "").trim();
    if (!source) {
      stageEl.innerHTML = `<div class="mermaid-error"><div class="mermaid-error-title">空的 Mermaid 图表</div></div>`;
      if (zoomBtn) zoomBtn.disabled = true;
      block.dataset.mermaidState = "error";
      block.dataset.mermaidRenderedSignature = signature;
      continue;
    }

    try {
      const rendered = await renderer(source, theme);
      if (isCancelled()) return;

      stageEl.innerHTML = `<div class="mermaid-svg-wrap">${rendered.svg}</div>`;
      rendered.bindFunctions?.(stageEl);

      if (zoomBtn) {
        zoomBtn.disabled = false;
      }
      block.dataset.mermaidState = "ready";
      block.dataset.mermaidRenderedSignature = signature;

      const isSourceView = block.dataset.mermaidView === "source";
      stageEl.hidden = isSourceView;
      if (sourceEl) sourceEl.hidden = !isSourceView;
      if (toggleBtn) toggleBtn.textContent = isSourceView ? "图表" : "源码";
    } catch (err) {
      if (isCancelled()) return;

      const message = formatMermaidError(err);
      stageEl.innerHTML = [
        `<div class="mermaid-error" role="alert">`,
        `<div class="mermaid-error-title">流程图渲染失败</div>`,
        `<div class="mermaid-error-detail">${escapeErrorText(message)}</div>`,
        `</div>`,
      ].join("");

      if (zoomBtn) {
        zoomBtn.disabled = true;
      }
      block.dataset.mermaidState = "error";
      block.dataset.mermaidRenderedSignature = signature;
      stageEl.hidden = false;
      if (sourceEl) sourceEl.hidden = false;
      if (toggleBtn) toggleBtn.textContent = "图表";
    }
  }
}
