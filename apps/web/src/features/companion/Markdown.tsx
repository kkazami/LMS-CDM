"use client";

import Link from "next/link";
import { Fragment, useMemo } from "react";
import { parseMarkdown, type Block, type Inline } from "@lms/companions";

function InlineNodes({ nodes }: { nodes: Inline[] }) {
  return (
    <>
      {nodes.map((n, i) => {
        switch (n.type) {
          case "text": return <Fragment key={i}>{n.text}</Fragment>;
          case "bold": return <strong key={i} className="font-semibold text-slate-900 dark:text-[#F0F2F8]"><InlineNodes nodes={n.children} /></strong>;
          case "italic": return <em key={i}><InlineNodes nodes={n.children} /></em>;
          case "code": return <code key={i} className="rounded-md bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 text-[0.85em] font-mono">{n.text}</code>;
          case "link":
            return n.href.startsWith("/")
              ? <Link key={i} href={n.href} className="font-medium text-[var(--institute-ink,#B84400)] underline underline-offset-2"><InlineNodes nodes={n.children} /></Link>
              : <a key={i} href={n.href} target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--institute-ink,#B84400)] underline underline-offset-2"><InlineNodes nodes={n.children} /></a>;
        }
      })}
    </>
  );
}

function BlockNode({ block }: { block: Block }) {
  switch (block.type) {
    case "paragraph": return <p><InlineNodes nodes={block.children} /></p>;
    case "heading": return <p className="font-semibold text-slate-900 dark:text-[#F0F2F8]"><InlineNodes nodes={block.children} /></p>;
    case "quote": return <p className="border-l-2 border-slate-300 dark:border-white/20 pl-3 text-slate-600 dark:text-[#B7BDCC]"><InlineNodes nodes={block.children} /></p>;
    case "code": return <pre className="overflow-x-auto rounded-xl bg-slate-900 text-slate-100 p-3 text-[13px] leading-relaxed"><code>{block.text}</code></pre>;
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag className={`${block.ordered ? "list-decimal" : "list-disc"} space-y-1 pl-5 marker:text-slate-400`}>
          {block.items.map((item, i) => <li key={i}><InlineNodes nodes={item} /></li>)}
        </Tag>
      );
    }
  }
}

export default function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  return <div className="space-y-2 break-words">{blocks.map((b, i) => <BlockNode key={i} block={b} />)}</div>;
}
