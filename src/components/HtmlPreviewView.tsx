import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, FileWarning, Loader2, RotateCw } from "lucide-react";
import { buildAssetUrl } from "../api/client";
import { HTML_IFRAME_SANDBOX, isHtmlExtension } from "../lib/obsidian";
import type { VaultFileEntry } from "../types";

export interface HtmlPreviewViewProps {
  htmlKey: string;
  fileEntry: VaultFileEntry | null;
  vaultLoaded: boolean;
  sourceNoteKey: string | null;
  reloadSeq: number;
  onBack: () => void;
  onReload: () => void;
  onRefreshVault?: () => void;
}

function getNoteDisplayName(key: string): string {
  const filename = key.split("/").pop() || key;
  return filename.replace(/\.md$/i, "");
}

function getFilePathParts(key: string): { folders: string[]; fileName: string } {
  const parts = key.split("/").filter(Boolean);
  if (parts.length <= 1) {
    return { folders: [], fileName: parts[0] || key };
  }
  return {
    folders: parts.slice(0, -1),
    fileName: parts[parts.length - 1],
  };
}

export function HtmlPreviewView({
  htmlKey,
  fileEntry,
  vaultLoaded,
  sourceNoteKey,
  reloadSeq,
  onBack,
  onReload,
  onRefreshVault,
}: HtmlPreviewViewProps) {
  const backLabel = sourceNoteKey ? "返回笔记" : "返回首页";
  const backTitle = sourceNoteKey
    ? `返回「${getNoteDisplayName(sourceNoteKey)}」`
    : "返回知识库首页";

  const isValidHtml = Boolean(fileEntry && isHtmlExtension(fileEntry.ext));
  const iframeKey = isValidHtml && fileEntry ? `${fileEntry.key}:${fileEntry.etag}:${reloadSeq}` : "";
  const [iframeLoaded, setIframeLoaded] = useState(false);

  useEffect(() => {
    setIframeLoaded(false);
  }, [iframeKey]);

  if (!vaultLoaded) {
    return (
      <section
        className="html-preview-state"
        role="status"
        aria-live="polite"
        aria-busy="true"
        aria-label="正在加载 HTML 预览"
      >
        <div className="empty-state">
          <Loader2 size={32} className="spin" color="var(--accent)" aria-hidden="true" />
          <h2>正在加载 HTML 预览...</h2>
          <p>{htmlKey}</p>
        </div>
      </section>
    );
  }

  if (!fileEntry || !isValidHtml) {
    return (
      <section className="html-preview-state" aria-label="HTML 文件未找到">
        <div className="empty-state">
          <FileWarning size={36} color="var(--danger)" aria-hidden="true" />
          <h2>未找到该 HTML 文件</h2>
          <p>
            仓库中不存在可预览的 HTML 文件 <code>{htmlKey}</code>，可能已被移动或尚未同步到 R2。
          </p>
          <div className="html-preview-state-actions">
            <button type="button" className="primary-btn" onClick={onBack}>
              <ArrowLeft size={15} aria-hidden="true" />
              <span>{backLabel}</span>
            </button>
            {onRefreshVault && (
              <button type="button" className="secondary-btn" onClick={onRefreshVault}>
                <RotateCw size={15} aria-hidden="true" />
                <span>刷新目录</span>
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  const assetUrl = buildAssetUrl(fileEntry.key);
  const iframeSrc = `${assetUrl}&v=${encodeURIComponent(fileEntry.etag)}${reloadSeq > 0 ? `&r=${reloadSeq}` : ""}`;
  const { folders, fileName } = getFilePathParts(fileEntry.key);

  return (
    <section className="html-preview-view" aria-label={`HTML 预览：${fileName}`}>
      <div className="html-preview-toolbar">
        <div className="html-preview-toolbar-left">
          <button
            type="button"
            className="html-preview-back-btn"
            onClick={onBack}
            title={backTitle}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>{backLabel}</span>
          </button>

          <span className="html-preview-divider" aria-hidden="true" />

          <div className="html-preview-file-meta" title={fileEntry.key}>
            <span className="html-preview-badge">HTML 预览</span>
            {folders.length > 0 && (
              <span className="html-preview-folder">{folders.join(" / ")} /</span>
            )}
            <span className="html-preview-filename">{fileName}</span>
          </div>
        </div>

        <div className="html-preview-toolbar-right">
          <button
            type="button"
            className="html-preview-action-btn"
            onClick={onReload}
            title="重新加载 HTML 页面"
            aria-label="重新加载 HTML 页面"
          >
            <RotateCw size={14} aria-hidden="true" />
            <span className="html-preview-action-label">重新加载</span>
          </button>

          <a
            href={assetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="html-preview-action-btn is-accent"
            title="在浏览器新标签页中打开"
          >
            <ExternalLink size={14} aria-hidden="true" />
            <span className="html-preview-action-label">新标签页打开</span>
          </a>
        </div>
      </div>

      <div className="html-preview-stage">
        {!iframeLoaded && (
          <div className="html-preview-loading" role="status" aria-live="polite">
            <Loader2 size={18} className="spin" aria-hidden="true" />
            <span>正在渲染 HTML 页面...</span>
          </div>
        )}
        <iframe
          key={iframeKey}
          src={iframeSrc}
          title={fileName}
          className="html-preview-iframe"
          sandbox={HTML_IFRAME_SANDBOX}
          referrerPolicy="no-referrer"
          onLoad={() => setIframeLoaded(true)}
        />
      </div>
    </section>
  );
}
