import { describe, expect, it } from "vitest";
import app from "./index";
import type { Env } from "./types";

interface StoredObject {
  body: string;
  etag: string;
  contentType?: string;
}

function createMockEnv(objects: Record<string, StoredObject>): Env {
  const bucket = {
    async get(key: string, options?: R2GetOptions) {
      const item = objects[key];
      if (!item) return null;

      const bytes = new TextEncoder().encode(item.body);
      const baseMeta = {
        key,
        size: bytes.byteLength,
        etag: item.etag,
        httpEtag: `"${item.etag}"`,
        uploaded: new Date("2026-12-01T00:00:00Z"),
        httpMetadata: item.contentType ? { contentType: item.contentType } : {},
      };

      const onlyIf = options?.onlyIf;
      if (
        onlyIf &&
        !(onlyIf instanceof Headers) &&
        onlyIf.etagDoesNotMatch &&
        onlyIf.etagDoesNotMatch === item.etag
      ) {
        return baseMeta;
      }

      return {
        ...baseMeta,
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(bytes);
            controller.close();
          },
        }),
        async text() {
          return item.body;
        },
      };
    },
  } as unknown as R2Bucket;

  return {
    AUTH_MODE: "none",
    NOTES_BUCKET: bucket,
  } as unknown as Env;
}

describe("worker /api/asset HTML preview headers and sandboxing", () => {
  it("serves HTML attachments with UTF-8 MIME, opaque-origin script sandbox CSP, and no-cache", async () => {
    const env = createMockEnv({
      "附件/demo.html": {
        body: "<!doctype html><html><body><h1>你好</h1><script>console.log(1)</script></body></html>",
        etag: "html-etag-1",
        contentType: "application/octet-stream",
      },
    });

    const res = await app.request(
      "https://example.com/api/asset?key=%E9%99%84%E4%BB%B6%2Fdemo.html",
      { method: "GET" },
      env
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("Cache-Control")).toBe("private, no-cache");
    expect(res.headers.get("ETag")).toBe('"html-etag-1"');

    const csp = res.headers.get("Content-Security-Policy") || "";
    expect(csp).toContain("sandbox");
    expect(csp).toContain("allow-scripts");
    expect(csp).toContain("allow-forms");
    expect(csp).toContain("allow-popups");
    expect(csp).not.toContain("allow-same-origin");
    expect(csp).not.toContain("allow-top-navigation");

    expect(await res.text()).toContain("<h1>你好</h1>");
  });

  it("returns 304 Not Modified when If-None-Match matches HTML asset ETag", async () => {
    const env = createMockEnv({
      "附件/demo.html": {
        body: "<html><body>ok</body></html>",
        etag: "html-etag-2",
        contentType: "text/html",
      },
    });

    const res = await app.request(
      "https://example.com/api/asset?key=%E9%99%84%E4%BB%B6%2Fdemo.html",
      {
        method: "GET",
        headers: {
          "If-None-Match": '"html-etag-2"',
        },
      },
      env
    );

    expect(res.status).toBe(304);
    expect(res.headers.get("ETag")).toBe('"html-etag-2"');
    expect(res.headers.get("Cache-Control")).toBe("private, no-cache");
  });

  it("keeps strict scriptless sandbox CSP for SVG attachments", async () => {
    const env = createMockEnv({
      "附件/arch.svg": {
        body: "<svg xmlns='http://www.w3.org/2000/svg'></svg>",
        etag: "svg-etag-1",
        contentType: "image/svg+xml",
      },
    });

    const res = await app.request(
      "https://example.com/api/asset?key=%E9%99%84%E4%BB%B6%2Farch.svg",
      { method: "GET" },
      env
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/svg+xml");
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=3600");
    expect(res.headers.get("Content-Security-Policy")).toBe("sandbox");
  });
});
