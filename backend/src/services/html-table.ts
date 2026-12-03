import type { TableColumn, TableSpec } from '../types/index.js';

/**
 * Best-effort HTML-table extraction. Several PayAzzure endpoints (payslip,
 * attendance, slab details) return a single field holding a full HTML document
 * rather than structured rows. This turns that HTML into a clean TableSpec so
 * it renders as a table instead of dumping raw <html> markup into a cell.
 */

const decodeEntities = (s: string): string =>
  s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"');

/** Strip tags from a cell's inner HTML and collapse whitespace. */
const cellText = (inner: string): string =>
  decodeEntities(inner.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

/** True if the string looks like it contains HTML markup. */
export const looksLikeHtml = (value: unknown): value is string =>
  typeof value === 'string' && /<(table|html|tr|td|th|div|body)[\s>]/i.test(value);

/** Extract every table row (flattening nested tables) as arrays of cell text. */
export const extractRowsFromHtml = (html: string): string[][] => {
  const rows: string[][] = [];
  const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let tr: RegExpExecArray | null;
  while ((tr = trRe.exec(html))) {
    const cells: string[] = [];
    const cellRe = /<(td|th)[^>]*>([\s\S]*?)<\/\1>/gi;
    let cell: RegExpExecArray | null;
    while ((cell = cellRe.exec(tr[1]))) cells.push(cellText(cell[2]));
    if (cells.some((c) => c !== '')) rows.push(cells);
  }
  return rows;
};

/**
 * Convert an HTML document into a TableSpec. Uses the first row as the header
 * when it looks like labels; pads ragged rows to a uniform width. Returns null
 * when there isn't a usable 2D grid (caller should then fall back to text).
 */
export const htmlToTableSpec = (
  html: string,
  title: string,
  limit = 80,
): TableSpec | null => {
  const raw = extractRowsFromHtml(html).filter((r) => r.length > 0);
  if (raw.length < 2) return null;

  const width = Math.max(...raw.map((r) => r.length));
  if (width < 2) return null;

  const pad = (r: string[]): string[] => {
    const a = [...r];
    while (a.length < width) a.push('');
    return a;
  };
  const normalized = raw.map(pad);

  const header = normalized[0];
  const headerLooksReal = header.filter((h) => h.trim() !== '').length >= Math.ceil(width / 2);

  // An unlabelled column stays unlabelled — a synthesized "Column 3" reads as
  // though the document said that, which it didn't.
  const columns: TableColumn[] = Array.from({ length: width }, (_, i) => ({
    key: `c${i}`,
    label: headerLooksReal && header[i]?.trim() ? header[i] : '',
  }));

  const body = (headerLooksReal ? normalized.slice(1) : normalized).slice(0, limit);
  const rows = body.map((r) => {
    const o: Record<string, string | number> = {};
    r.forEach((v, i) => {
      o[`c${i}`] = v;
    });
    return o;
  });

  if (rows.length === 0) return null;
  return { type: 'table', title, columns, rows };
};

/** Find the first HTML-document value among a source's rows, if any. */
export const findHtmlDocument = (rows: Array<Record<string, unknown>>): string | undefined => {
  for (const row of rows) {
    for (const value of Object.values(row)) {
      if (looksLikeHtml(value)) return value;
    }
  }
  return undefined;
};
