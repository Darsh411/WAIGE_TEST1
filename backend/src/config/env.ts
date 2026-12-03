import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

/**
 * Minimal dependency-free .env loader.
 * Reads `.env` (then `.env.local`) from the process cwd and populates
 * process.env for any key not already set. Kept intentionally tiny so we don't
 * pull in dotenv; values from the real environment always win.
 */
const loadDotEnv = (): void => {
  for (const name of ['.env', '.env.local']) {
    const full = path.join(process.cwd(), name);
    if (!fs.existsSync(full)) continue;

    for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed
        .slice(eq + 1)
        .trim()
        .replace(/^['"]|['"]$/g, '');
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
};

loadDotEnv();

/**
 * Boolean env var. Deliberately NOT `z.coerce.boolean()`, which follows JS
 * truthiness and maps the string "false" to `true` — that would silently
 * enable a feature someone explicitly turned off.
 */
const boolFlag = (fallback: boolean) =>
  z
    .enum(['true', 'false', '1', '0'])
    .default(fallback ? 'true' : 'false')
    .transform((v) => v === 'true' || v === '1');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8787),
  LOG_LEVEL: z.string().default('info'),
  CORS_ORIGIN: z.string().default('http://localhost:3000,https://waige.payazzure.com'),

  CLAUDE_API_KEY: z.string().min(1, 'CLAUDE_API_KEY is required'),
  CLAUDE_MODEL: z.string().default('claude-sonnet-4-6'),
  CLAUDE_MAX_TOKENS: z.coerce.number().int().positive().default(4096),
  CLAUDE_MAX_TOOL_ITERATIONS: z.coerce.number().int().positive().default(8),

  DATA_API_BASE_URL: z.string().url().default('https://api.payazzure.com'),
  DATA_API_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),

  SESSION_TTL_SECONDS: z.coerce.number().int().positive().default(1800),

  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_WINDOW: z.string().default('1 minute'),

  /* --- Conversation history (Postgres). All optional: an existing .env with
         none of these set must still boot, with the feature simply off. --- */
  CHAT_HISTORY_ENABLED: boolFlag(false),
  CHAT_PERSIST_ARTIFACTS: boolFlag(true),

  DB_HOST: z.string().optional(),
  DB_PORT: z.coerce.number().int().positive().default(5432),
  DB_NAME: z.string().optional(),
  DB_SCHEMA: z.string().default('uat3'),
  DB_TABLE: z.string().default('tbl_rv_global'),
  DB_USER: z.string().optional(),
  DB_PASSWORD: z.string().optional(),
  DB_SSL: boolFlag(false),

  DB_POOL_MAX: z.coerce.number().int().positive().default(4),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(2000),
  DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(3000),
  /** Ceiling on a user-initiated history read (thread list / thread open). Past
   *  it the request degrades to an empty list or a 404 rather than hanging. */
  CHAT_HISTORY_READ_DEADLINE_MS: z.coerce.number().int().positive().default(1500),

  /**
   * The ONLY retention rule in the system. A new thread beyond this evicts the
   * least-recently-used one. Nothing else is capped: threads keep every turn,
   * and questions, answers and artifacts are stored in full.
   */
  CHAT_MAX_THREADS_PER_EMPLOYEE: z.coerce.number().int().positive().default(10),
});

export type Env = z.infer<typeof envSchema>;

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues
    .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('\n');
  // Fail fast with a readable message rather than a raw ZodError stack.
  throw new Error(`Invalid environment configuration:\n${issues}`);
}

export const env: Env = parsed.data;

/** Origins allowed for CORS, parsed from the comma-separated CORS_ORIGIN. */
export const corsOrigins: string[] = env.CORS_ORIGIN.split(',')
  .map((o) => o.trim())
  .filter(Boolean);
