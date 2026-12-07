/**
 * Minimal, safe markdown for assistant replies. Produces a token tree (never
 * HTML) so web and React Native render it with their own elements. Tolerant of
 * half-streamed text: unclosed markers simply render as plain text.
 */
export type Inline =
  | { type: "text"; text: string }
  | { type: "bold"; children: Inline[] }
  | { type: "italic"; children: Inline[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: Inline[] };

export type Block =
  | { type: "paragraph"; children: Inline[] }
  | { type: "heading"; level: 1 | 2 | 3; children: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "code"; text: string; lang?: string }
  | { type: "quote"; children: Inline[] };

const SAFE_LINK = /^(https?:\/\/|\/(?!\/))/i;

export function isSafeHref(href: string): boolean {
  return SAFE_LINK.test(href.trim());
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let buffer = "";
  const flush = () => { if (buffer) { out.push({ type: "text", text: buffer }); buffer = ""; } };
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    if (rest.startsWith("`")) {
      const end = text.indexOf("`", i + 1);
      if (end > i + 1) { flush(); out.push({ type: "code", text: text.slice(i + 1, end) }); i = end + 1; continue; }
    }
    if (rest.startsWith("**") || rest.startsWith("__")) {
      const marker = rest.slice(0, 2);
      const end = text.indexOf(marker, i + 2);
      if (end > i + 2) { flush(); out.push({ type: "bold", children: parseInline(text.slice(i + 2, end)) }); i = end + 2; continue; }
    }
    if ((rest.startsWith("*") || rest.startsWith("_")) && !/^[*_]\s/.test(rest)) {
      const marker = rest[0];
      const end = text.indexOf(marker, i + 1);
      const prev = text[i - 1];
      if (end > i + 1 && (!prev || /[\s(\["']/.test(prev)) && text[end - 1] !== " ") {
        flush(); out.push({ type: "italic", children: parseInline(text.slice(i + 1, end)) }); i = end + 1; continue;
      }
    }
    if (rest.startsWith("[")) {
      const m = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(rest);
      if (m) {
        flush();
        if (isSafeHref(m[2])) out.push({ type: "link", href: m[2], children: parseInline(m[1]) });
        else out.push({ type: "text", text: m[1] });
        i += m[0].length;
        continue;
      }
    }
    buffer += text[i];
    i++;
  }
  flush();
  return out;
}

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushPara = () => {
    if (para.length) { blocks.push({ type: "paragraph", children: parseInline(para.join(" ")) }); para = []; }
  };
  const flushList = () => {
    if (list) { blocks.push({ type: "list", ordered: list.ordered, items: list.items.map(parseInline) }); list = null; }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/<br\s*\/?>/gi, " ");
    // Tables don't fit a phone-width chat: turn each row into a list item ("**First cell** — rest").
    if (/^\s*\|.*\|\s*$/.test(line)) {
      flushPara(); flushList();
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        const cells = lines[i].trim().slice(1, -1).split("|").map((c) => c.replace(/<br\s*\/?>/gi, "; ").replace(/^[\s•]+|[\s;]+$/g, "").replace(/\s*;\s*•?\s*/g, "; "));
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c) || !c)) rows.push(cells);
        i++;
      }
      i--;
      const body = rows.length > 1 ? rows.slice(1) : rows;
      const items = body.map((cells) => {
        const [first, ...rest] = cells.filter(Boolean);
        return rest.length ? `**${first.replace(/\*\*/g, "")}** — ${rest.join(" · ")}` : first ?? "";
      }).filter(Boolean);
      if (items.length) blocks.push({ type: "list", ordered: false, items: items.map(parseInline) });
      continue;
    }
    const fence = /^\s*```(\w+)?\s*$/.exec(line);
    if (fence) {
      flushPara(); flushList();
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) { body.push(lines[i]); i++; }
      blocks.push({ type: "code", text: body.join("\n"), lang: fence[1] });
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flushPara(); flushList();
      blocks.push({ type: "heading", level: heading[1].length as 1 | 2 | 3, children: parseInline(heading[2]) });
      continue;
    }
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      flushPara();
      const ordered = Boolean(numbered);
      const listState = list as { ordered: boolean; items: string[] } | null;
      if (!listState || listState.ordered !== ordered) { flushList(); list = { ordered, items: [] }; }
      (list as unknown as { items: string[] }).items.push((bullet ?? numbered)![1]);
      continue;
    }
    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      flushPara(); flushList();
      blocks.push({ type: "quote", children: parseInline(quote[1]) });
      continue;
    }
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if (list) {
      // Continuation of the previous list item.
      const items = (list as { items: string[] }).items;
      if (/^\s{2,}/.test(line) && items.length) { items[items.length - 1] += ` ${line.trim()}`; continue; }
      flushList();
    }
    para.push(line.trim());
  }
  flushPara();
  flushList();
  return blocks;
}

/** Plain text (for previews, titles and screen readers). */
export function inlineText(nodes: Inline[]): string {
  return nodes.map((n) => (n.type === "text" || n.type === "code" ? n.text : inlineText(n.children))).join("");
}
