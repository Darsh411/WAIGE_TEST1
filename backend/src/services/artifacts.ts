import type {
  ChartKind,
  ChartSeries,
  ChartSpec,
  DataRow,
  TableColumn,
  TableSpec,
} from '../types/index.js';

/**
 * Deterministic chart/table builders. Every number in an artifact comes from
 * the real API rows passed in here — the model only chooses WHICH fields to
 * visualize (via the render_chart/render_table tools), never the values.
 *
 * Output is recharts-native (the frontend already renders recharts in
 * src/pages/Analytics.tsx).
 */

const PALETTE = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#64748b'];

/**
 * Parse a value to a number, or null when there is nothing there to parse.
 * Callers that are accumulating a total treat null as 0; callers that are
 * emitting a cell or a data point keep it null, so "no data" renders as a blank
 * or a gap rather than a fabricated zero.
 */
const parseNumber = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  // Handles plain, comma-grouped, and scientific-notation strings (e.g. "1.5E+5").
  const match = String(value ?? '').match(/-?\d[\d,]*(?:\.\d+)?(?:[eE][+-]?\d+)?/);
  if (!match) return null;
  const n = Number(match[0].replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};

/** Numeric value for accumulation, where an absent term contributes nothing. */
const coerceNumber = (value: unknown): number => parseNumber(value) ?? 0;

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Case-/spacing-insensitive field resolver against a sample row. */
const resolveField = (rows: DataRow[], field: string): string | undefined => {
  if (rows.length === 0) return undefined;
  const keys = Object.keys(rows[0]);
  if (keys.includes(field)) return field;
  const target = norm(field);
  return keys.find((k) => norm(k) === target);
};

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

/** Sort key for "May 2025" / "May~2025" / "05/2025" style month labels. */
const monthSortKey = (label: string): number => {
  const s = String(label);
  const named = s.match(/([a-z]{3})[a-z]*[\s~,-]*?(\d{4})/i);
  if (named) {
    const m = MONTHS[named[1].toLowerCase()];
    if (m) return Number(named[2]) * 100 + m;
  }
  const numeric = s.match(/\b(0?[1-9]|1[0-2])[\/\-](\d{4})\b/);
  if (numeric) return Number(numeric[2]) * 100 + Number(numeric[1]);
  return Number.MAX_SAFE_INTEGER;
};

export interface DirectChartInput {
  rows: DataRow[];
  kind: ChartKind;
  title: string;
  /** Category / x-axis field (or pie label field). */
  xField: string;
  /** One series per numeric field to plot. */
  valueFields: Array<{ field: string; label?: string; stackId?: string }>;
  note?: string;
}

/** Build a chart from already-wide rows (one row per category). */
export const buildChartDirect = (input: DirectChartInput): ChartSpec => {
  const { rows, kind, title, valueFields, note } = input;
  const xKey = resolveField(rows, input.xField) ?? input.xField;

  const series: ChartSeries[] = valueFields.map((vf, i) => {
    const resolved = resolveField(rows, vf.field) ?? vf.field;
    return {
      key: resolved,
      label: vf.label ?? vf.field,
      color: PALETTE[i % PALETTE.length],
      ...(vf.stackId ? { stackId: vf.stackId } : {}),
    };
  });

  const data = rows.map((row) => {
    const out: Record<string, string | number | null> = { [xKey]: String(row[xKey] ?? '') };
    // null (not 0) where the row has no value, so the chart shows a gap rather
    // than inventing a data point at zero.
    for (const s of series) out[s.key] = parseNumber(row[s.key]);
    return out;
  });

  return { type: 'chart', kind, title, data, xKey, series, ...(note ? { note } : {}) };
};

export interface PivotChartInput {
  rows: DataRow[];
  kind: ChartKind;
  title: string;
  /** Field that becomes the x-axis category (e.g. "month"). */
  categoryField: string;
  /** Field whose distinct values become series (e.g. "item"). */
  seriesField: string;
  /** Field holding the numeric value (e.g. "amount"). */
  valueField: string;
  /** Restrict to these series values (case-insensitive); default = all. */
  seriesInclude?: string[];
  note?: string;
}

/** Build a chart from long-format rows ({category, series, value}) by pivoting. */
export const buildChartPivot = (input: PivotChartInput): ChartSpec => {
  const catKey = resolveField(input.rows, input.categoryField) ?? input.categoryField;
  const serKey = resolveField(input.rows, input.seriesField) ?? input.seriesField;
  const valKey = resolveField(input.rows, input.valueField) ?? input.valueField;

  const includeSet =
    input.seriesInclude && input.seriesInclude.length > 0
      ? new Set(input.seriesInclude.map(norm))
      : undefined;

  const byCategory = new Map<string, Record<string, string | number>>();
  const seriesNames: string[] = [];

  for (const row of input.rows) {
    const seriesName = String(row[serKey] ?? '').trim();
    if (!seriesName) continue;
    if (includeSet && !includeSet.has(norm(seriesName))) continue;

    const category = String(row[catKey] ?? '').trim();
    if (!category) continue;

    if (!byCategory.has(category)) byCategory.set(category, { [catKey]: category });
    if (!seriesNames.includes(seriesName)) seriesNames.push(seriesName);

    const bucket = byCategory.get(category)!;
    bucket[seriesName] = coerceNumber(bucket[seriesName]) + coerceNumber(row[valKey]);
  }

  const data = Array.from(byCategory.values()).sort(
    (a, b) => monthSortKey(String(a[catKey])) - monthSortKey(String(b[catKey])),
  );

  const series: ChartSeries[] = seriesNames.map((name, i) => ({
    key: name,
    label: name,
    color: PALETTE[i % PALETTE.length],
  }));

  return {
    type: 'chart',
    kind: input.kind,
    title: input.title,
    data,
    xKey: catKey,
    series,
    ...(input.note ? { note: input.note } : {}),
  };
};

/** Type prefixes the payroll API puts on column names (char_, num_, reqdate_, …). */
const FIELD_PREFIX_RE = /^(char|num|int|str|bit|flg|dat|date|req|reqdate|reqnum|reqyear|reqmonthyear|reqyearyear)_/i;

/** Abbreviations the API uses that read badly when merely capitalized. */
const FIELD_WORDS: Record<string, string> = {
  empid: 'Employee ID',
  empname: 'Employee Name',
  empcode: 'Employee Code',
  emp: 'Employee',
  dob: 'Date of Birth',
  doj: 'Date of Joining',
  desg: 'Designation',
  dept: 'Department',
  ctc: 'CTC',
  ytd: 'YTD',
  id: 'ID',
  no: 'No',
  ifsc: 'IFSC',
  pan: 'PAN',
  uan: 'UAN',
  hra: 'HRA',
  html: '',
};

/**
 * Turn a raw API field name into a readable header: strip the type prefix,
 * split snake/camel case, expand known abbreviations, Title Case the rest.
 * `char_employeename` -> "Employee Name". Falls back to the original when the
 * result would be empty.
 */
export const humanizeField = (field: string): string => {
  const cleaned = field
    .replace(FIELD_PREFIX_RE, '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim();

  const words = cleaned
    .split(/\s+/)
    .map((word) => {
      const known = FIELD_WORDS[word.toLowerCase()];
      if (known !== undefined) return known;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .filter(Boolean);

  return words.join(' ') || field;
};

/**
 * A one-row record wider than this reads far better transposed: 13 columns
 * sharing a chat bubble leaves ~27px of text per column, which wraps headers to
 * one character per line.
 */
const TRANSPOSE_MIN_COLUMNS = 5;

const cellValue = (value: unknown): string | number =>
  typeof value === 'number'
    ? value
    : // Safety net: never let raw HTML markup land in a table cell.
      String(value ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

export interface TableInput {
  rows: DataRow[];
  title: string;
  /** Columns to include; if omitted, use the keys of the first row. */
  columns?: Array<{ field: string; label?: string; align?: TableColumn['align'] }>;
  /** Cap rows to keep payloads sane. */
  limit?: number;
}

/** Build a table from rows, selecting/labelling columns. */
export const buildTable = (input: TableInput): TableSpec => {
  const source = input.rows.slice(0, input.limit ?? 50);
  const colDefs: Array<{ field: string; label?: string; align?: TableColumn['align'] }> =
    input.columns && input.columns.length > 0
      ? input.columns
      : Object.keys(source[0] ?? {}).map((field) => ({ field }));

  const columns: TableColumn[] = colDefs.map((c) => {
    const resolved = resolveField(source, c.field) ?? c.field;
    return {
      key: resolved,
      label: c.label ?? humanizeField(c.field),
      ...(c.align ? { align: c.align } : {}),
    };
  });

  // Single wide record (profile, vehicle info, a one-month summary): flip it to
  // a Field / Value list so each label gets a full line instead of ~27px.
  if (source.length === 1 && columns.length >= TRANSPOSE_MIN_COLUMNS) {
    const record = source[0];
    return {
      type: 'table',
      title: input.title,
      columns: [
        { key: 'field', label: 'Detail' },
        { key: 'value', label: 'Value' },
      ],
      // A field with no value is shown blank, never dropped and never filled
      // with a placeholder — the absence is itself the honest answer.
      rows: columns.map((col) => ({ field: col.label, value: cellValue(record[col.key]) })),
    };
  }

  const rows = source.map((row) => {
    const out: Record<string, string | number> = {};
    for (const col of columns) out[col.key] = cellValue(row[col.key]);
    return out;
  });

  return { type: 'table', title: input.title, columns, rows };
};

export interface PivotTableInput {
  rows: DataRow[];
  title: string;
  /** Field whose distinct values become table rows (e.g. "item"). */
  rowField: string;
  /** Field whose distinct values become columns (e.g. "month"). */
  columnField: string;
  /** Numeric value field placed in each cell (e.g. "amount"). */
  valueField: string;
  /** Header label for the row field's column (default: the field name). */
  rowLabel?: string;
  limit?: number;
}

/**
 * Pivot long-format rows ({rowField, columnField, value}) into a wide table:
 * one row per distinct rowField, one column per distinct columnField. Used for
 * YTD-style data so a pay head isn't repeated once per month.
 */
export const buildTablePivot = (input: PivotTableInput): TableSpec => {
  const rowKey = resolveField(input.rows, input.rowField) ?? input.rowField;
  const colKey = resolveField(input.rows, input.columnField) ?? input.columnField;
  const valKey = resolveField(input.rows, input.valueField) ?? input.valueField;

  const byRow = new Map<string, Record<string, string | number>>();
  const columnNames: string[] = [];

  for (const row of input.rows) {
    const rowName = String(row[rowKey] ?? '').trim();
    const colName = String(row[colKey] ?? '').trim();
    if (!rowName || !colName) continue;

    if (!byRow.has(rowName)) byRow.set(rowName, { [rowKey]: rowName });
    if (!columnNames.includes(colName)) columnNames.push(colName);

    const bucket = byRow.get(rowName)!;
    bucket[colName] = coerceNumber(bucket[colName]) + coerceNumber(row[valKey]);
  }

  const sortedCols = [...columnNames].sort((a, b) => monthSortKey(a) - monthSortKey(b));
  const columns: TableColumn[] = [
    { key: rowKey, label: input.rowLabel ?? humanizeField(input.rowField) },
    ...sortedCols.map((c): TableColumn => ({ key: c, label: c, align: 'right' })),
  ];

  const rows = Array.from(byRow.values())
    .slice(0, input.limit ?? 60)
    .map((r) => {
      const out: Record<string, string | number> = { [rowKey]: String(r[rowKey] ?? '') };
      // Blank, not 0, for a row/column pair the API had no value for.
      for (const c of sortedCols) out[c] = r[c] === undefined ? '' : coerceNumber(r[c]);
      return out;
    });

  return { type: 'table', title: input.title, columns, rows };
};
