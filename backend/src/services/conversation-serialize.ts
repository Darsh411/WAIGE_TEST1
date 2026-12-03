import { randomUUID } from 'node:crypto';
import { redactText } from './guardrails.js';
import type { Artifact, StoredTurn } from '../types/index.js';

/**
 * Pure functions that turn a live chat turn into a stored turn. No I/O, so this
 * is unit-testable without a database.
 *
 * Nothing here truncates or shrinks. Questions, answers and artifacts are
 * stored in full, and a thread keeps every turn it has ever had — the only
 * retention rule in the system is the per-employee thread cap enforced in
 * conversation-store.
 *
 * What this DOES still do is redact. Tool rows are already redacted before they
 * reach the model, but a user can TYPE their PAN into the chat box, and once we
 * persist, that text lands in a table. Redaction is a privacy control, not a
 * size limit, so it stays.
 */

/**
 * The one length cap, and it is not a policy choice: `title` is
 * `varchar(120)` in the table, so a longer value would make the INSERT fail
 * outright. 120 is the column, 118 leaves room for the ellipsis.
 */
const TITLE_MAX = 118;

const truncate = (text: string, max: number): string =>
  text.length <= max ? text : `${text.slice(0, max)}…`;

/* ------------------------------------------------------------------ */
/* Turns                                                               */
/* ------------------------------------------------------------------ */

export interface BuildTurnsInput {
  userText: string;
  assistantText: string;
  artifacts: Artifact[];
  /** When false, artifacts are dropped entirely (CHAT_PERSIST_ARTIFACTS). */
  persistArtifacts: boolean;
  /** ISO timestamp; injected so tests are deterministic. */
  at: string;
}

/** Build the pair of turns (user + assistant) appended by one exchange. */
export const buildTurns = (input: BuildTurnsInput): StoredTurn[] => {
  const artifacts =
    input.persistArtifacts && input.artifacts.length > 0 ? input.artifacts : undefined;
  return [
    {
      id: randomUUID(),
      role: 'user',
      text: redactText(String(input.userText ?? '')),
      at: input.at,
    },
    {
      id: randomUUID(),
      role: 'assistant',
      text: redactText(String(input.assistantText ?? '')),
      at: input.at,
      ...(artifacts ? { artifacts } : {}),
    },
  ];
};

/** Thread title, derived from the first thing the user asked. */
export const deriveTitle = (userText: string): string => {
  const oneLine = redactText(String(userText ?? '')).replace(/\s+/g, ' ').trim();
  return truncate(oneLine, TITLE_MAX);
};
