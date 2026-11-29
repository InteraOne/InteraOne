import { XMLParser, XMLValidator } from "fast-xml-parser";

const elements = new Set([
  "svg", "g", "defs", "path", "rect", "circle", "ellipse", "line", "polyline",
  "polygon", "linearGradient", "radialGradient", "stop", "clipPath",
]);

const attributes = new Set([
  "id", "viewBox", "width", "height", "x", "y", "x1", "x2", "y1", "y2",
  "cx", "cy", "r", "rx", "ry", "d", "points", "transform", "opacity",
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity",
  "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray",
  "stroke-dashoffset", "clip-path", "gradientUnits", "gradientTransform", "offset",
  "stop-color", "stop-opacity", "preserveAspectRatio",
]);

const paintAttributes = new Set(["fill", "stroke", "stop-color", "clip-path"]);
const styleAttributes = new Set([
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity",
  "stroke-linecap", "stroke-linejoin", "opacity", "stop-color", "stop-opacity",
]);
const safeFragment = /^url\(#[A-Za-z_][\w.-]*\)$/;

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function safeDeclarations(source: string): Map<string, string> {
  const declarations = new Map<string, string>();
  for (const declaration of source.split(";")) {
    const splitAt = declaration.indexOf(":");
    if (splitAt < 0) continue;
    const name = declaration.slice(0, splitAt).trim().toLowerCase();
    const value = declaration.slice(splitAt + 1).trim();
    if (!styleAttributes.has(name) || !value || value.length > 128) continue;
    if (/[\x00-\x1f{}]/.test(value)) continue;
    if (paintAttributes.has(name) && /url\s*\(/i.test(value) && !safeFragment.test(value)) continue;
    declarations.set(name, value);
  }
  return declarations;
}

/** Rebuild an SVG from a small drawing-only vocabulary. No scripts, HTML, CSS,
 * external references, event handlers, or embedded images survive. */
export function sanitizeWidgetLogoSvg(source: string): string {
  if (!source || Buffer.byteLength(source, "utf8") > 2 * 1024 * 1024) {
    throw new Error("SVG logo must be 2 MB or smaller");
  }
  const xml = source
    .replace(/^\uFEFF?\s*<\?xml\s+[^<>?]*\?>/i, "")
    .replace(/<!--[^]*?-->/g, "")
    .trim();
  if (/<!|<\?/.test(xml) || XMLValidator.validate(xml) !== true) {
    throw new Error("Invalid SVG logo");
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@",
    parseAttributeValue: false,
    parseTagValue: false,
    processEntities: false,
    trimValues: false,
  });
  const parsed = parser.parse(xml) as Record<string, unknown>;
  if (!parsed || Object.keys(parsed).length !== 1 || !parsed.svg || typeof parsed.svg !== "object") {
    throw new Error("SVG logo needs a single svg root");
  }

  // Many exported logos put plain color rules in class selectors. Resolve only
  // simple class rules into safe presentation attributes; never serve CSS text.
  const classStyles = new Map<string, Map<string, string>>();
  const collectStyles = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      if (key === "style") {
        for (const styleText of Array.isArray(child) ? child : [child]) {
          const css = typeof styleText === "string"
            ? styleText
            : (styleText && typeof styleText === "object"
              ? (styleText as Record<string, unknown>)["#text"]
              : null);
          if (typeof css !== "string") continue;
          for (const match of css.matchAll(/\.([A-Za-z_][\w-]*)\s*\{([^{}]*)\}/g)) {
            classStyles.set(match[1], safeDeclarations(match[2]));
          }
        }
      } else if (!key.startsWith("@")) {
        for (const item of Array.isArray(child) ? child : [child]) collectStyles(item);
      }
    }
  };
  collectStyles(parsed.svg);

  let count = 0;
  const render = (tag: string, node: unknown, depth: number): string => {
    if (depth > 24 || ++count > 2000) {
      throw new Error("SVG logo contains unsupported content");
    }
    // Metadata and unsupported drawing primitives are omitted, including any
    // active elements such as script, image, foreignObject, and animation.
    if (!elements.has(tag)) return "";
    if (node === "") node = {};
    if (!node || typeof node !== "object" || Array.isArray(node)) {
      throw new Error("SVG logo contains unsupported content");
    }
    const record = node as Record<string, unknown>;
    const outputAttributes: string[] = tag === "svg"
      ? ['xmlns="http://www.w3.org/2000/svg"']
      : [];
    const children: string[] = [];
    const inlineStyle = new Map<string, string>();
    const classes = typeof record["@class"] === "string" ? record["@class"].split(/\s+/) : [];
    for (const className of classes) {
      for (const [name, value] of classStyles.get(className) || []) inlineStyle.set(name, value);
    }
    const style = record["@style"];
    if (typeof style === "string") {
      for (const [name, value] of safeDeclarations(style)) inlineStyle.set(name, value);
    }
    const presentAttributes = new Set<string>();
    for (const [key, value] of Object.entries(record)) {
      if (key.startsWith("@")) {
        const name = key.slice(1);
        if (!attributes.has(name)) continue;
        const text = String(value).trim();
        if (!text || text.length > 4096 || /[\x00-\x1f]/.test(text)) {
          throw new Error("SVG logo has an invalid attribute");
        }
        if (name === "id" && !/^[A-Za-z_][\w.-]*$/.test(text)) {
          throw new Error("SVG logo has an invalid identifier");
        }
        if (paintAttributes.has(name) && /url\s*\(/i.test(text) && !safeFragment.test(text)) {
          throw new Error("SVG logo contains an external reference");
        }
        presentAttributes.add(name);
        outputAttributes.push(`${name}="${escapeAttribute(text)}"`);
      } else if (key !== "#text") {
        for (const child of Array.isArray(value) ? value : [value]) {
          children.push(render(key, child, depth + 1));
        }
      }
    }
    for (const [name, text] of inlineStyle) {
      if (presentAttributes.has(name)) continue;
      if (!text || text.length > 128 || /[\x00-\x1f]/.test(text)) continue;
      if (paintAttributes.has(name) && /url\s*\(/i.test(text) && !safeFragment.test(text)) continue;
      outputAttributes.push(`${name}="${escapeAttribute(text)}"`);
    }
    return `<${tag} ${outputAttributes.join(" ")}>${children.join("")}</${tag}>`;
  };

  const sanitized = render("svg", parsed.svg, 0);
  if (!sanitized.includes("<path ") && !sanitized.match(/<(rect|circle|ellipse|line|polyline|polygon) /)) {
    throw new Error("SVG logo has no supported artwork");
  }
  return sanitized;
}
