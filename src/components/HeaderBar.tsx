import { useCallback, useRef } from "react";
import {
  ChevronRight,
  ListTree,
  LogOut,
  Menu,
  PanelLeft,
  RefreshCw,
} from "lucide-react";
import { useNoteReadingProgress } from "../hooks/useNoteReadingProgress";
import {
  getDistinctSectionHeading,
  type NoteReadingProgressState,
} from "../lib/readingProgress";
import type { AccentPreference, ThemePreference } from "../lib/theme";
import type { AuthMode, ReadingSyncStatus, TocItem } from "../types";
import { AppearancePopover } from "./AppearancePopover";

const EMPTY_TOC: TocItem[] = [];

function formatProgressWidth(progress: number): string {
  const clamped = Math.min(1, Math.max(0, progress));
  return `${(clamped * 100).toFixed(2)}%`;
}

interface HeaderBarProps {
  siteTitle: string;
  currentNoteTitle: string;
  activeNoteKey?: string | null;
  noteReady?: boolean;
  toc?: TocItem[];
  readingState?: NoteReadingProgressState;
  hasToc: boolean;
  refreshing: boolean;
  authMode: AuthMode;
  themePref: ThemePreference;
  accentPref: AccentPreference;
  accentSyncStatus: ReadingSyncStatus;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onOpenTocSheet: () => void;
  onRefresh: () => void;
  onChangeTheme: (pref: ThemePreference) => void;
  onChangeAccent: (accent: AccentPreference) => void;
  onLogout?: () => void;
  onGoHome: () => void;
  onScrollToTop?: () => void;
  onScrollToHeading?: (headingId: string) => void;
}

export function HeaderBar({
  siteTitle,
  currentNoteTitle,
  activeNoteKey,
  noteReady = false,
  toc,
  readingState,
  hasToc,
  refreshing,
  authMode,
  themePref,
  accentPref,
  accentSyncStatus,
  sidebarOpen,
  onToggleSidebar,
  onOpenTocSheet,
  onRefresh,
  onChangeTheme,
  onChangeAccent,
  onLogout,
  onGoHome,
  onScrollToTop,
  onScrollToHeading,
}: HeaderBarProps) {
  const progressFillRef = useRef<HTMLDivElement | null>(null);
  const latestProgressRef = useRef<number>(0);

  const handleProgressUpdate = useCallback((progress: number) => {
    latestProgressRef.current = progress;
    if (progressFillRef.current) {
      progressFillRef.current.style.width = formatProgressWidth(progress);
    }
  }, []);

  const setProgressFillNode = useCallback(
    (node: HTMLDivElement | null) => {
      progressFillRef.current = node;
      if (node && !readingState) {
        node.style.width = formatProgressWidth(latestProgressRef.current);
      }
    },
    [readingState]
  );

  const trackedReading = useNoteReadingProgress({
    enabled: Boolean(noteReady && currentNoteTitle && !readingState),
    noteKey: activeNoteKey ?? null,
    toc: toc ?? EMPTY_TOC,
    onProgressUpdate: handleProgressUpdate,
  });

  const activeReading = readingState ?? trackedReading;
  const showReadingTitle = Boolean(currentNoteTitle && activeReading.showHeaderTitle);
  const sectionHeading = showReadingTitle
    ? getDistinctSectionHeading(currentNoteTitle, activeReading.activeHeading)
    : null;
  const clampedProgress = Math.min(1, Math.max(0, activeReading.progress));
  const progressPercent = Math.round(clampedProgress * 100);
  const showProgressBar = Boolean(
    currentNoteTitle && (readingState ? clampedProgress > 0 : noteReady && clampedProgress > 0)
  );

  const handleScrollToTop = () => {
    if (onScrollToTop) {
      onScrollToTop();
      return;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleScrollToHeading = (headingId: string) => {
    if (onScrollToHeading) {
      onScrollToHeading(headingId);
      return;
    }
    document.getElementById(headingId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <header className={`header-bar ${showReadingTitle ? "is-reading-title-visible" : ""}`}>
      <div className="header-left">
        <button
          type="button"
          className={`icon-btn ${sidebarOpen ? "is-active" : ""}`}
          onClick={onToggleSidebar}
          title="切换目录导航"
          aria-label="切换目录导航"
        >
          <PanelLeft size={19} className="desktop-only-icon" />
          <Menu size={20} className="mobile-only-icon" />
        </button>

        <button type="button" className="brand-btn" onClick={onGoHome} title={siteTitle}>
          <img
            src="/icon-192.png?v=3"
            alt=""
            className="brand-icon"
            width={26}
            height={26}
          />
          <span className="brand-title">{siteTitle}</span>
        </button>

        {currentNoteTitle && (
          <div
            className={`header-reading-context ${showReadingTitle ? "is-visible" : ""}`}
            aria-hidden={!showReadingTitle}
          >
            <span className="header-reading-divider" aria-hidden="true" />
            <div className="header-reading-titles">
              <button
                type="button"
                className={`header-reading-note-btn ${sectionHeading ? "has-section" : ""}`}
                onClick={handleScrollToTop}
                tabIndex={showReadingTitle ? 0 : -1}
                title={`回到顶部：${currentNoteTitle}`}
              >
                {currentNoteTitle}
              </button>

              {sectionHeading && (
                <>
                  <ChevronRight size={13} className="header-reading-sep" aria-hidden="true" />
                  <button
                    type="button"
                    className="header-reading-section-btn"
                    onClick={() => handleScrollToHeading(sectionHeading.id)}
                    tabIndex={showReadingTitle ? 0 : -1}
                    title={`当前章节：${sectionHeading.text}`}
                  >
                    {sectionHeading.text}
                  </button>
                </>
              )}
            </div>

            {progressPercent > 0 && (
              <span className="header-reading-percent" aria-hidden="true">
                {progressPercent}%
              </span>
            )}
          </div>
        )}
      </div>

      <div className="header-right">
        {hasToc && (
          <button
            type="button"
            className="icon-btn toc-trigger-btn"
            onClick={onOpenTocSheet}
            title="文章大纲"
            aria-label="打开文章大纲"
          >
            <ListTree size={19} />
          </button>
        )}

        <AppearancePopover
          themePref={themePref}
          accentPref={accentPref}
          accentSyncStatus={accentSyncStatus}
          onChangeTheme={onChangeTheme}
          onChangeAccent={onChangeAccent}
        />

        <button
          type="button"
          className="icon-btn"
          onClick={onRefresh}
          disabled={refreshing}
          title="刷新 R2 最新目录与当前笔记"
          aria-label="刷新目录"
        >
          <RefreshCw size={18} className={refreshing ? "spin" : ""} />
        </button>

        {authMode === "password" && onLogout && (
          <button
            type="button"
            className="icon-btn"
            onClick={onLogout}
            title="退出登录"
            aria-label="退出登录"
          >
            <LogOut size={18} />
          </button>
        )}
      </div>

      {showProgressBar && (
        <div
          className="header-progress-track"
          role="progressbar"
          aria-label="笔记阅读进度"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
        >
          <div
            ref={setProgressFillNode}
            className="header-progress-fill"
            style={readingState ? { width: formatProgressWidth(clampedProgress) } : undefined}
          />
        </div>
      )}
    </header>
  );
}
