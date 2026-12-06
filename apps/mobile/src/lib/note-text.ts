const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Converts a saved rich-text note body into readable plain text. */
export function noteText(html: string) {
  return (html || '')
    .replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6]|blockquote|pre|tr)\s*>/gi, '\n')
    .replace(/<li(?:\s[^>]*)?>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
      if (!name.startsWith('#')) return entities[name.toLowerCase()] ?? entity;
      const hex = name[1].toLowerCase() === 'x';
      const code = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Escapes typed text into the paragraph HTML the web notes board stores. */
export function noteHtml(text: string) {
  const paragraphs = text.trim().split(/\r?\n\s*\r?\n/);
  return paragraphs
    .map(block => `<p>${block.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/\r?\n/g, '<br>')}</p>`)
    .join('');
}

/** True when the body uses formatting the plain-text mobile editor would simplify. */
export function hasRichFormatting(html: string) {
  return /<(?!\/?(?:p|br)\b)[a-z]/i.test(html || '');
}
