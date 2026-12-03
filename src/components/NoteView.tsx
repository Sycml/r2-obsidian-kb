import { useEffect, useState, type MouseEvent } from "react";
import { BookOpen, Clock, FileWarning, Flame, Loader2 } from "lucide-react";
import { formatDuration } from "../lib/readingStats";
import type { NoteResponse, ParsedObsidianNote } from "../types";

interface NoteViewProps {
  activeNoteKey?: string | null;
  note: NoteResponse | null;
  parsed: ParsedObsidianNote | null;
  loading: boolean;
  error: string | null;
  noteReadingSeconds: number;
  prevNote: { key: string; name: string } | null;
  nextNote: { key: string; name: string } | null;
  onNavigateNote: (key: string, headingId?: string) => void;
  onOpenHtmlPreview?: (htmlKey: string) => void;
  onRetry?: () => void;
  onOpenHeatmap: () => void;
  onOpenSidebar?: () => void;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function getFileDisplayName(key: string): string {
  const filename = key.split("/").pop() || key;
  return filename.replace(/\.md$/i, "");
}

export function NoteView({
  activeNoteKey,
  note,
  parsed,
  loading,
  error,
  noteReadingSeconds,
  prevNote,
  nextNote,
  onNavigateNote,
  onOpenHtmlPreview,
  onRetry,
  onOpenHeatmap,
  onOpenSidebar,
}: NoteViewProps) {
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!lightboxSrc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxSrc(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxSrc]);

  const handleContentClick = async (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    // 1. Copy code button
    const copyBtn = target.closest<HTMLButtonElement>("[data-copy-code]");
    if (copyBtn) {
      const codeEl = copyBtn.closest(".code-block")?.querySelector("code");
      if (codeEl && navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(codeEl.textContent || "");
          const old = copyBtn.textContent;
          copyBtn.textContent = "已复制";
          setTimeout(() => {
            copyBtn.textContent = old || "复制";
          }, 1500);
        } catch {
          // Clipboard permission denied
        }
      }
      return;
    }

    // 2. Internal Obsidian wikilink navigation
    const wikiLink = target.closest<HTMLAnchorElement>("a[data-note-key]");
    if (wikiLink) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const targetKey = wikiLink.dataset.noteKey;
      const targetHeading = wikiLink.dataset.noteHeading;
      if (targetKey) {
        onNavigateNote(targetKey, targetHeading);
      }
      return;
    }

    // 3. In-app HTML preview link navigation
    const htmlLink = target.closest<HTMLAnchorElement>("a[data-html-key]");
    if (htmlLink) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const targetHtmlKey = htmlLink.dataset.htmlKey;
      if (targetHtmlKey && onOpenHtmlPreview) {
        e.preventDefault();
        onOpenHtmlPreview(targetHtmlKey);
      }
      return;
    }

    // 4. Image click-to-zoom lightbox
    const imgEl = target.closest<HTMLImageElement>("img[data-lightbox-src]");
    if (imgEl && imgEl.dataset.lightboxSrc) {
      setLightboxSrc(imgEl.dataset.lightboxSrc);
    }
  };

  const isWaitingForNewNote = Boolean(
    activeNoteKey && !error && (!note || !parsed || note.key !== activeNoteKey)
  );
  const showLoadingPage = !error && ((loading && (!note || !parsed)) || isWaitingForNewNote);

  if (showLoadingPage) {
    const targetFolders = activeNoteKey ? activeNoteKey.split("/").slice(0, -1) : [];
    const targetTitle = activeNoteKey ? getFileDisplayName(activeNoteKey) : null;

    return (
      <section
        className="note-container note-loading-page"
        role="status"
        aria-live="polite"
        aria-busy="true"
        aria-label={targetTitle ? `正在加载笔记：${targetTitle}` : "正在加载笔记"}
      >
        {targetFolders.length > 0 && (
          <div className="breadcrumb" aria-label="笔记路径">
            {targetFolders.map((folder, idx) => (
              <span key={`${folder}-${idx}`}>
                {idx > 0 && <span className="breadcrumb-sep"> / </span>}
                {folder}
              </span>
            ))}
          </div>
        )}

        <header className="note-header note-loading-header">
          {targetTitle ? (
            <h1 className="note-title">{targetTitle}</h1>
          ) : (
            <div className="skeleton-bar skeleton-title" aria-hidden="true" />
          )}

          <div className="note-loading-indicator">
            <Loader2 size={15} className="spin" aria-hidden="true" />
            <span>正在从 Cloudflare R2 读取笔记...</span>
          </div>
        </header>

        <div className="note-skeleton" aria-hidden="true">
          <div className="skeleton-card">
            <div className="skeleton-pills">
              <span className="skeleton-bar skeleton-pill" />
              <span className="skeleton-bar skeleton-pill is-wide" />
              <span className="skeleton-bar skeleton-pill" />
            </div>
            <div className="skeleton-meta-grid">
              <span className="skeleton-bar skeleton-meta-item" />
              <span className="skeleton-bar skeleton-meta-item is-short" />
            </div>
          </div>

          <div className="skeleton-paragraph">
            <div className="skeleton-bar skeleton-line is-full" />
            <div className="skeleton-bar skeleton-line is-lg" />
            <div className="skeleton-bar skeleton-line is-md" />
          </div>

          <div className="skeleton-bar skeleton-heading" />

          <div className="skeleton-paragraph">
            <div className="skeleton-bar skeleton-line is-full" />
            <div className="skeleton-bar skeleton-line is-xl" />
            <div className="skeleton-bar skeleton-line is-sm" />
          </div>

          <div className="skeleton-code-block">
            <div className="skeleton-bar skeleton-line is-md" />
            <div className="skeleton-bar skeleton-line is-lg" />
            <div className="skeleton-bar skeleton-line is-sm" />
          </div>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <div className="empty-state">
        <FileWarning size={36} color="var(--danger)" />
        <h2>笔记加载失败</h2>
        <p>{error}</p>
        {onRetry && (
          <button type="button" className="primary-btn empty-state-retry-btn" onClick={onRetry}>
            重新加载
          </button>
        )}
      </div>
    );
  }

  if (!note || !parsed) {
    return (
      <div className="empty-state">
        <BookOpen size={40} color="var(--text-muted)" />
        <h2>欢迎使用你的 R2 知识库</h2>
        <p>从左侧目录树选择一篇笔记开始阅读。将新笔记同步到 R2 存储桶后，点击右上角刷新即可实时查阅。</p>
        {onOpenSidebar && (
          <button type="button" className="primary-btn empty-state-btn" onClick={onOpenSidebar}>
            浏览笔记目录
          </button>
        )}
      </div>
    );
  }

  const pathParts = note.key.split("/");
  const folderParts = pathParts.slice(0, -1);
  const displayTitle = parsed.frontmatter.title || getFileDisplayName(note.key);
  const allTags = Array.from(new Set([...parsed.frontmatter.tags, ...parsed.inlineTags]));
  const hasFrontmatterCard =
    allTags.length > 0 ||
    parsed.frontmatter.aliases.length > 0 ||
    parsed.frontmatter.properties.length > 0;

  return (
    <article className="note-container">
      {folderParts.length > 0 && (
        <div className="breadcrumb" aria-label="笔记路径">
          {folderParts.map((folder, idx) => (
            <span key={`${folder}-${idx}`}>
              {idx > 0 && <span className="breadcrumb-sep"> / </span>}
              {folder}
            </span>
          ))}
        </div>
      )}

      <header className="note-header">
        <h1 className="note-title" data-note-title="true">
          {displayTitle}
        </h1>
        <div className="note-meta-row">
          <span className="note-meta-item">
            <Clock size={13} />
            更新于 {formatDate(note.uploaded)}
          </span>
          {noteReadingSeconds > 0 && (
            <button
              type="button"
              className="note-meta-reading-btn"
              onClick={onOpenHeatmap}
              title="点击查看阅读时长热力图"
            >
              <Flame size={13} />
              累计阅读 {formatDuration(noteReadingSeconds)}
            </button>
          )}
        </div>

        {hasFrontmatterCard && (
          <div className="frontmatter-card">
            {allTags.length > 0 && (
              <div className="frontmatter-tags">
                {allTags.map((tag) => (
                  <span key={tag} className="obs-tag">
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {(parsed.frontmatter.aliases.length > 0 || parsed.frontmatter.properties.length > 0) && (
              <div className={`frontmatter-props ${allTags.length === 0 ? "no-top" : ""}`}>
                {parsed.frontmatter.aliases.length > 0 && (
                  <div className="prop-item">
                    <span className="prop-key">别名:</span>
                    <span className="prop-val">{parsed.frontmatter.aliases.join(", ")}</span>
                  </div>
                )}
                {parsed.frontmatter.properties.map((prop) => (
                  <div key={prop.key} className="prop-item">
                    <span className="prop-key">{prop.key}:</span>
                    <span className="prop-val" title={prop.value}>
                      {prop.value}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </header>

      <div
        className="markdown-body"
        onClick={handleContentClick}
        dangerouslySetInnerHTML={{ __html: parsed.html }}
      />

      {(prevNote || nextNote) && (
        <nav className="note-pager" aria-label="上下篇导航">
          {prevNote ? (
            <button
              type="button"
              className="pager-btn"
              onClick={() => onNavigateNote(prevNote.key)}
            >
              <span className="pager-dir">← 上一篇</span>
              <span className="pager-name">{prevNote.name}</span>
            </button>
          ) : (
            <div />
          )}

          {nextNote ? (
            <button
              type="button"
              className="pager-btn is-next"
              onClick={() => onNavigateNote(nextNote.key)}
            >
              <span className="pager-dir">下一篇 →</span>
              <span className="pager-name">{nextNote.name}</span>
            </button>
          ) : (
            <div />
          )}
        </nav>
      )}

      {lightboxSrc && (
        <div
          className="lightbox"
          role="dialog"
          aria-label="图片预览"
          onClick={() => setLightboxSrc(null)}
        >
          <img src={lightboxSrc} alt="放大预览" />
        </div>
      )}
    </article>
  );
}
