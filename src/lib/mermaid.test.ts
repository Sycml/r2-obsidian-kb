import { describe, expect, it, vi } from "vitest";
import {
  buildMermaidConfig,
  renderMermaidBlocksInContainer,
  renderMermaidDiagram,
} from "./mermaid";

describe("Mermaid diagram renderer", () => {
  it("builds light and dark Mermaid theme configs synced with accent presets", () => {
    const light = buildMermaidConfig({ theme: "light", accent: "emerald" });
    const dark = buildMermaidConfig({ theme: "dark", accent: "ocean" });

    expect(light.securityLevel).toBe("strict");
    expect(light.suppressErrorRendering).toBe(true);
    expect(light.darkMode).toBe(false);
    expect(light.themeVariables?.primaryBorderColor).toBe("#15805b");

    expect(dark.darkMode).toBe(true);
    expect(dark.themeVariables?.background).toBe("#191c22");
    expect(dark.themeVariables?.primaryTextColor).toBe("#e6e8ec");
  });

  it("renders a flowchart diagram to self-contained SVG with Mermaid", async () => {
    const result = await renderMermaidDiagram(
      "flowchart TD\n  A[开始] --> B{检查权限}\n  B -->|通过| C[加载笔记]",
      { theme: "light", accent: "violet" }
    );

    expect(result.svg).toContain("<svg");
    expect(result.svg).toContain("开始");
    expect(result.svg).toContain("加载笔记");
  });

  it("renders Mermaid blocks inside a container, enables zoom, and handles syntax errors gracefully", async () => {
    const container = document.createElement("div");
    container.innerHTML = [
      `<div class="mermaid-block" data-mermaid-block="true" data-mermaid-view="diagram">`,
      `<button type="button" data-mermaid-toggle="true">源码</button>`,
      `<button type="button" data-mermaid-zoom="true" disabled>放大</button>`,
      `<div class="mermaid-stage" data-mermaid-stage="true"><div class="mermaid-loading">loading</div></div>`,
      `<pre class="mermaid-source" data-mermaid-source="true" hidden><code>flowchart LR\nA --> B</code></pre>`,
      `</div>`,
      `<div class="mermaid-block" data-mermaid-block="true" data-mermaid-view="diagram">`,
      `<button type="button" data-mermaid-toggle="true">源码</button>`,
      `<button type="button" data-mermaid-zoom="true" disabled>放大</button>`,
      `<div class="mermaid-stage" data-mermaid-stage="true"><div class="mermaid-loading">loading</div></div>`,
      `<pre class="mermaid-source" data-mermaid-source="true" hidden><code>invalid diagram syntax !!!</code></pre>`,
      `</div>`,
    ].join("");

    const mockRenderer = vi.fn(async (source: string) => {
      if (source.startsWith("flowchart")) {
        return { svg: '<svg data-mock="ok"><text>A to B</text></svg>' };
      }
      throw new Error("Syntax error in text\nsecond line");
    });

    await renderMermaidBlocksInContainer(container, {
      theme: { theme: "light", accent: "violet" },
      isCancelled: () => false,
      renderer: mockRenderer,
    });

    const blocks = container.querySelectorAll<HTMLElement>('[data-mermaid-block="true"]');
    expect(mockRenderer).toHaveBeenCalledTimes(2);

    // First block succeeded
    expect(blocks[0].dataset.mermaidState).toBe("ready");
    expect(blocks[0].querySelector('[data-mermaid-stage="true"]')?.innerHTML).toContain(
      'data-mock="ok"'
    );
    expect(blocks[0].querySelector<HTMLButtonElement>('[data-mermaid-zoom="true"]')?.disabled).toBe(
      false
    );

    // Second block failed gracefully and revealed source
    expect(blocks[1].dataset.mermaidState).toBe("error");
    expect(blocks[1].querySelector(".mermaid-error-title")?.textContent).toBe("流程图渲染失败");
    expect(blocks[1].querySelector(".mermaid-error-detail")?.textContent).toBe(
      "Syntax error in text"
    );
    expect(blocks[1].querySelector<HTMLElement>('[data-mermaid-source="true"]')?.hidden).toBe(
      false
    );
    expect(blocks[1].querySelector<HTMLButtonElement>('[data-mermaid-zoom="true"]')?.disabled).toBe(
      true
    );

    // Re-running with the same theme signature skips already-rendered blocks
    await renderMermaidBlocksInContainer(container, {
      theme: { theme: "light", accent: "violet" },
      isCancelled: () => false,
      renderer: mockRenderer,
    });
    expect(mockRenderer).toHaveBeenCalledTimes(2);

    // Switching theme re-renders blocks with the new theme
    await renderMermaidBlocksInContainer(container, {
      theme: { theme: "dark", accent: "violet" },
      isCancelled: () => false,
      renderer: mockRenderer,
    });
    expect(mockRenderer).toHaveBeenCalledTimes(4);
  });
});
