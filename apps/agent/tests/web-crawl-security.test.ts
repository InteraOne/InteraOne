import { afterEach, describe, expect, it, vi } from "vitest";
import { WebCrawlTool } from "../src/modules/agents/tools/web-crawl.tool";

afterEach(() => vi.unstubAllGlobals());

describe("web crawl boundaries", () => {
  it("rejects local destinations and URLs absent from the visitor message", async () => {
    const tool = new WebCrawlTool();
    expect(await tool.execute({ url: "http://127.0.0.1/admin" }, { visitorMessage: "http://127.0.0.1/admin" }))
      .toMatchObject({ status: "error" });
    expect(await tool.execute({ url: "https://8.8.8.8/" }, { visitorMessage: "Show me the website" }))
      .toMatchObject({ status: "error" });
  });

  it("rejects a redirect to a private address", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, {
      status: 302,
      headers: { location: "http://127.0.0.1/secrets" },
    })));
    const result = await new WebCrawlTool().execute(
      { url: "https://8.8.8.8/" },
      { visitorMessage: "Please check https://8.8.8.8/" },
    );
    expect(result).toMatchObject({ status: "error" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
