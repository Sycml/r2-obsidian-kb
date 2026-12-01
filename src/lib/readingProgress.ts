import type { TocItem } from "../types";

export const DEFAULT_HEADER_HEIGHT = 54;
export const TITLE_REVEAL_OFFSET = 8;
export const HEADING_ACTIVATION_OFFSET = 32;

export interface HeadingPosition {
  item: TocItem;
  top: number;
}

export interface NoteReadingProgressState {
  showHeaderTitle: boolean;
  progress: number;
  activeHeading: TocItem | null;
}

export const INITIAL_READING_PROGRESS: NoteReadingProgressState = {
  showHeaderTitle: false,
  progress: 0,
  activeHeading: null,
};

/**
 * Computes normalized vertical reading progress in [0, 1], quantized to 0.001
 * to avoid sub-pixel churn while keeping progress bar animations smooth.
 */
export function computeScrollProgress(
  scrollY: number,
  scrollHeight: number,
  viewportHeight: number
): number {
  const maxScroll = scrollHeight - viewportHeight;
  if (!Number.isFinite(maxScroll) || maxScroll <= 0) {
    return 0;
  }
  const raw = Math.min(1, Math.max(0, scrollY / maxScroll));
  return Math.round(raw * 1000) / 1000;
}

/**
 * Determines whether the sticky header should reveal the note's reading title.
 * Reveals once the main H1 note title has scrolled behind the header bar.
 */
export function shouldShowHeaderTitle(
  titleBottom: number | null,
  headerHeight: number,
  scrollY: number,
  isScrollable: boolean
): boolean {
  if (!isScrollable) {
    return false;
  }
  const safeHeaderHeight = headerHeight > 0 ? headerHeight : DEFAULT_HEADER_HEIGHT;
  if (titleBottom !== null && Number.isFinite(titleBottom)) {
    return titleBottom <= safeHeaderHeight + TITLE_REVEAL_OFFSET;
  }
  return scrollY > safeHeaderHeight + 36;
}

/**
 * Picks the active section heading corresponding to the user's current reading position.
 * Returns the last heading whose viewport top has crossed the activation threshold,
 * or null if the user is still reading above the first heading.
 */
export function findActiveHeading(
  positions: HeadingPosition[],
  activationOffset: number
): TocItem | null {
  let active: TocItem | null = null;
  for (const pos of positions) {
    if (pos.top <= activationOffset) {
      active = pos.item;
    }
  }
  return active;
}

/**
 * Filters out an active section heading if its text duplicates the main note title,
 * preventing redundant "Title > Title" display in the header bar.
 */
export function getDistinctSectionHeading(
  noteTitle: string,
  activeHeading: TocItem | null
): TocItem | null {
  if (!activeHeading) return null;
  const normalizedNote = noteTitle.trim();
  const normalizedHeading = activeHeading.text.trim();
  if (!normalizedHeading) return null;
  if (normalizedNote && normalizedHeading === normalizedNote) {
    return null;
  }
  return activeHeading;
}
