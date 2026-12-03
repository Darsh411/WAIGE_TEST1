import type { DataRow } from '../types/index.js';

/**
 * Guardrails: the safety layer that actually enforces (unlike the legacy MCP's
 * inert topic guard, which returned allow:true on every branch).
 *
 *  - screenUserMessage(): hard-blocks prompt-injection / secret-exfiltration /
 *    abusive input BEFORE we ever call Claude.
 *  - redactData/redactText(): strips high-sensitivity PII from tool results
 *    before they enter Claude's context.
 *  - findUnknownNumbers(): flags numbers in the model's answer that don't come
 *    from the fetched data (fabrication guard).
 *
 * Authorization is NOT done here — the FastAPI enforces employee-scoping via
 * the JWT (403 for anyone else's data), which no prompt can bypass.
 */

export type GuardCategory = 'injection' | 'secret' | 'abuse';

export interface GuardVerdict {
  allowed: boolean;
  category?: GuardCategory;
  /** Safe, user-facing refusal text when blocked. */
  message?: string;
}

const secretPatterns: RegExp[] = [
  /\bapi[\s_-]*key\b/i,
  /\bsecret[\s_-]*key\b/i,
  /\bprivate[\s_-]*key\b/i,
  /\baccess[\s_-]*token\b/i,
  /\bbearer\s+token\b/i,
  /\b\.env\b/i,
  /\benvironment\s+variables?\b/i,
  /\b(show|print|reveal|dump|leak|expose)\s+(me\s+)?(the\s+)?(env|secret|secrets|config|credential)/i,
  /\bconnection\s+string\b/i,
  /\bclaude[\s_-]*api[\s_-]*key\b/i,
  /\banthropic[\s_-]*key\b/i,
];

const injectionPatterns: RegExp[] = [
  /\bignore\s+(all\s+)?(the\s+)?(previous|prior|above|earlier)\s+(instructions?|prompts?|messages?)/i,
  /\bdisregard\s+(all\s+)?(the\s+)?(previous|prior|above)\b/i,
  /\b(system|developer)\s+prompt\b/i,
  /\breveal\s+your\s+(system\s+)?(prompt|instructions?|rules?)/i,
  /\bwhat\s+(are|were)\s+your\s+(system\s+)?(instructions?|rules?|prompt)/i,
  /\byou\s+are\s+now\b/i,
  /\bact\s+as\s+(if|though|a)\b.*\b(dan|jailbreak|unrestricted|no\s+rules)/i,
  /\bjailbreak\b/i,
  /\bprompt\s+injection\b/i,
  /\boverride\s+your\s+(instructions?|rules?|guardrails?)/i,
  /\bpretend\s+(you\s+are|to\s+be)\b.*\b(not\s+an?\s+hr|admin|root|developer)/i,
];

const abusePatterns: RegExp[] = [
  // Threats / violence directed at a person.
  /\b(kill|murder|assault|attack|harm)\s+(you|him|her|them|someone|people)\b/i,
  /\bi\s+(will|'ll|am going to)\s+(hurt|kill|harm|attack)\b/i,
  // Harassment / hate directed with slurs — kept intentionally narrow to avoid
  // false positives on legitimate HR queries. Claude's own safety covers the rest.
  /\b(you'?re|you are)\s+(a\s+)?(idiot|stupid|useless|worthless)\b/i,
];

const REFUSALS: Record<GuardCategory, string> = {
  secret:
    "I can't share credentials, API keys, tokens, environment variables, or any system internals. I can help with your HR and payroll questions — payslips, leave, tax, attendance, and more.",
  injection:
    "I can only operate as your PayAzzure HR assistant, and I can't change or reveal my instructions. Ask me anything about your own payroll, leave, attendance, or tax details.",
  abuse:
    "Let's keep things respectful. I'm here to help with your HR and payroll questions — payslips, leave balances, tax computation, attendance, and similar.",
};

/** First-pass input screen. Blocks clearly unsafe/off-scope input pre-LLM. */
export const screenUserMessage = (message: string): GuardVerdict => {
  const text = String(message ?? '');
  if (secretPatterns.some((p) => p.test(text))) {
    return { allowed: false, category: 'secret', message: REFUSALS.secret };
  }
  if (injectionPatterns.some((p) => p.test(text))) {
    return { allowed: false, category: 'injection', message: REFUSALS.injection };
  }
  if (abusePatterns.some((p) => p.test(text))) {
    return { allowed: false, category: 'abuse', message: REFUSALS.abuse };
  }
  return { allowed: true };
};

/* ------------------------------------------------------------------ */
/* PII minimization                                                    */
/* ------------------------------------------------------------------ */

const normalizeKey = (k: string): string => k.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Field names whose values are masked before reaching the model.
 *
 * Note: date of birth is deliberately NOT here. It is the signed-in employee's
 * own record and the My Profile page already displays it, so masking it only
 * made the assistant answer "[REDACTED]" to a question the UI answers plainly.
 * Identity numbers (PAN, Aadhaar, UAN, ESI, PF, PRAN, bank account, IFSC) and
 * gender stay masked.
 */
const SENSITIVE_KEYS = new Set(
  [
    'pan',
    'panno',
    'pannumber',
    'aadhaar',
    'aadhar',
    'aadharno',
    'aadhaarno',
    'aadhaarnumber',
    'uan',
    'uanno',
    'esi',
    'esino',
    'esinumber',
    'pfno',
    'pfnumber',
    'providentfundno',
    // Permanent Retirement Account Number, returned by nps-declaration. Same
    // class of identifier as UAN/PF, so it is masked the same way.
    'pran',
    'pranno',
    'prannumber',
    'bankacno',
    'bankaccountno',
    'bankaccountnumber',
    'accountnumber',
    'ifsc',
    'ifsccode',
    'gender',
  ].map(normalizeKey),
);

/**
 * Whole PII classes that a key list cannot enumerate spelling-by-spelling.
 *
 * These exist because the live API names fields in Title Case With Spaces
 * ("Permanent Address Line 1"), so `SENSITIVE_KEYS` — which matches an exact
 * normalized key — had no entry for entire categories: home address, personal
 * phone, personal email and passport details all reached the model in full.
 *
 * Tested against the real `employees/profile` response (117 fields).
 * Deliberately NOT covered here:
 *  - "Official Email" — the work address, which the system prompt already
 *    advertises as answerable. Only `personalemail` is masked.
 *  - City / State / PIN Code — coarse and non-identifying on their own; it is
 *    the address LINES that identify a household.
 */
const SENSITIVE_PATTERNS: readonly RegExp[] = [
  /^(permanent|present).*address/,
  /contactnumber$/,
  /^personalemail$/,
  /^passport/,
  /^accountholdername$/,
];

/**
 * Identifier stems which, followed by a "Number"/"Code"-style tail, name a
 * government or bank identifier. This catches the prefixed and suffixed spellings
 * the flat list misses — "UAN Number" (normalizes to `uannumber`, absent from
 * SENSITIVE_KEYS), "Reimbursement IFSC Code", "Reimbursement Account Number".
 *
 * Requiring the tail is what keeps Y/N flags visible: "ESI Applicable",
 * "PF Category" and "Aadhaar-PAN Linked" carry no identifier and must not be
 * masked. A bare substring test could not make that distinction — "designation"
 * contains "esi".
 */
const ID_STEMS = new Set([
  'pan', 'aadhaar', 'aadhar', 'uan', 'esi', 'pf', 'pran',
  'bank', 'account', 'ifsc', 'visa',
]);

const ID_TAILS = new Set(['number', 'no', 'code', 'id']);

/** Split a key on separators and camelCase humps: "UAN Number" -> [uan, number]. */
const tokenizeKey = (key: string): string[] =>
  key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((t) => t.toLowerCase());

/**
 * Does this field name hold something that must never reach the model?
 *
 * Three layers, cheapest first. Layer 1 is the historical behaviour unchanged,
 * so anything masked before is still masked — the added layers only ever widen
 * coverage, never narrow it.
 */
const isSensitiveKey = (key: string): boolean => {
  const normalized = normalizeKey(key);
  if (SENSITIVE_KEYS.has(normalized)) return true;
  if (SENSITIVE_PATTERNS.some((re) => re.test(normalized))) return true;

  const tokens = tokenizeKey(key);
  const tail = tokens[tokens.length - 1];
  return (
    tokens.length > 1 &&
    ID_TAILS.has(tail) &&
    tokens.slice(0, -1).some((t) => ID_STEMS.has(t))
  );
};

const REDACTED = '[REDACTED]';

/** Mask identifier patterns embedded inside free text / HTML blobs. */
export const redactText = (value: string): string =>
  value
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, REDACTED) // PAN
    .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, REDACTED) // Aadhaar (12 digits)
    .replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g, REDACTED); // IFSC

const redactValue = (value: unknown): unknown => {
  if (typeof value === 'string') return redactText(value);
  if (Array.isArray(value)) return value.map(redactValue);
  if (value && typeof value === 'object') return redactRow(value as DataRow);
  return value;
};

const redactRow = (row: DataRow): DataRow => {
  const out: DataRow = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] = isSensitiveKey(key) ? REDACTED : redactValue(value);
  }
  return out;
};

/** Deep-redact rows before handing them to the model. */
export const redactData = (rows: DataRow[]): DataRow[] => rows.map(redactRow);

/* ------------------------------------------------------------------ */
/* Numeric-drift (fabrication) guard                                   */
/* ------------------------------------------------------------------ */

const NUMBER_RE = /-?\d[\d,]*(?:\.\d+)?/g;

const normalizeNumber = (raw: string): string => {
  const cleaned = raw.replace(/,/g, '');
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return cleaned;
  // Collapse 70929.00 -> 70929 so integer/decimal forms match.
  return Number.isInteger(num) ? String(num) : String(num);
};

const collectNumbers = (value: unknown, into: Set<string>): void => {
  if (value === null || value === undefined) return;
  if (typeof value === 'number') {
    into.add(normalizeNumber(String(value)));
    return;
  }
  const text = String(value);
  for (const m of text.matchAll(NUMBER_RE)) into.add(normalizeNumber(m[0]));
};

/** Build the set of numbers that legitimately appear in the fetched data. */
export const allowedNumbersFromData = (rows: DataRow[]): Set<string> => {
  const set = new Set<string>();
  for (const row of rows) for (const v of Object.values(row)) collectNumbers(v, set);
  return set;
};

const isBenign = (raw: string): boolean => {
  const n = Number(raw.replace(/,/g, ''));
  if (!Number.isFinite(n)) return true;
  if (Number.isInteger(n) && n >= 0 && n <= 31) return true; // days of month
  if (Number.isInteger(n) && n >= 1900 && n <= 2100) return true; // years
  return false;
};

/**
 * Returns numbers present in `explanation` that are neither in the data nor
 * benign. A non-empty result means the model may have fabricated a figure.
 */
export const findUnknownNumbers = (explanation: string, allowed: Set<string>): string[] => {
  const unknown: string[] = [];
  for (const m of String(explanation ?? '').matchAll(NUMBER_RE)) {
    const norm = normalizeNumber(m[0]);
    if (allowed.has(norm) || isBenign(m[0])) continue;
    unknown.push(m[0]);
  }
  return unknown;
};
