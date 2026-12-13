import { describe, expect, it } from "vitest";
import { sanitizeWidgetLogoSvg } from "@modules/storage/widget-logo-svg";

describe("widget SVG logo sanitization", () => {
  it("keeps drawing geometry, gradients, and safe inline colors", () => {
    const result = sanitizeWidgetLogoSvg(
      '<?xml version="1.0" encoding="UTF-8"?><svg viewBox="0 0 24 24"><defs><linearGradient id="brand"><stop offset="0" stop-color="#f80"/></linearGradient></defs><path d="M1 1L5 5" fill="url(#brand)" style="stroke:#222;stroke-width:2"/></svg>',
    );
    expect(result).toContain('fill="url(#brand)"');
    expect(result).toContain('stroke="#222"');
    expect(result).toContain('stroke-width="2"');
    expect(result).toContain('<linearGradient');
  });

  it("preserves simple exported SVG class colors without serving CSS", () => {
    const result = sanitizeWidgetLogoSvg(
      '<svg><defs><style type="text/css">.brand{fill:#e34a2b;stroke:#222}</style></defs><path class="brand" d="M1 1L5 5"/></svg>',
    );
    expect(result).toContain('fill="#e34a2b"');
    expect(result).toContain('stroke="#222"');
    expect(result).not.toContain('<style');
  });

  it("removes scripts, event handlers, external images, and unsupported elements", () => {
    const result = sanitizeWidgetLogoSvg(
      '<svg><script>alert(1)</script><image href="https://example.com/x.png"/><path d="M1 1L5 5" onload="alert(1)"/></svg>',
    );
    expect(result).toContain('<path d="M1 1L5 5"');
    expect(result).not.toMatch(/script|onload|image|example\.com/);
  });

  it("rejects declarations and external paint references", () => {
    expect(() => sanitizeWidgetLogoSvg('<!DOCTYPE svg><svg><path d="M1 1"/></svg>')).toThrow();
    expect(() => sanitizeWidgetLogoSvg('<svg><path d="M1 1" fill="url(https://example.com/x)"/></svg>')).toThrow();
  });
});
