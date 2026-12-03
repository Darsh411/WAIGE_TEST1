/**
 * Shared type definitions for the PayAzzure AI assistant backend.
 * These are the contracts between the connector, the AI orchestrator, the
 * guardrails, and the SSE transport to the browser.
 */

/** A single row from any PayAzzure data endpoint (`{ data: [...] }`). */
export type DataRow = Record<string, unknown>;

/**
 * Employee context derived from the JWT + the Global Variables endpoint.
 * Everything the connector needs to fill the "infra" params on data calls,
 * so Claude never has to supply (or invent) branch/company ids.
 */
export interface EmployeeContext {
  /** Raw bearer JWT, forwarded verbatim to the FastAPI data API. */
  readonly token: string;
  /** Employee id decoded from the JWT (used as the session key + audit id). */
  readonly employeeId: string;
  /** Filled lazily from GET /employees/global-variables/{id}. */
  companyCode?: string;
  branchId?: string;
  branchName?: string;
  financialYear?: string;
  currentPayPeriod?: string;
  previousPayPeriod?: string;
  /**
   * Internal EMPMAID, required by salary-variance, profile, growth, tasks,
   * dashboard-banner and off-days. Seeded from a JWT claim at auth time and
   * overwritten by Global Variables when that endpoint supplies it.
   */
  employeeMainId?: string;
  /**
   * Numeric company id, required by the CTC / flex-breakup / declare-tax
   * endpoints (which take `num_companyid` instead of the `char_companycode`
   * string every other endpoint uses). Hydrated from Global Variables.
   */
  numCompanyId?: string;
  /**
   * Whether this employee actually has direct reports, resolved from the
   * reporting hierarchy. Gates the subordinate-leave tool. Never set from
   * anything the user says about themselves — see `resolveIsManager` in ai/tools.ts.
   */
  isManager?: boolean;
}

/* ------------------------------------------------------------------ */
/* Visual artifacts (recharts-native — the frontend already uses recharts) */
/* ------------------------------------------------------------------ */

export type ChartKind = 'bar' | 'line' | 'pie' | 'area';

export interface ChartSeries {
  /** Field name in each data row that holds this series' value. */
  readonly key: string;
  /** Human label shown in legend/tooltip. */
  readonly label: string;
  /** Optional fixed colour; otherwise the frontend assigns from its palette. */
  readonly color?: string;
  /** For bar/area: stack group id (bars/areas with the same id stack). */
  readonly stackId?: string;
}

export interface ChartSpec {
  readonly type: 'chart';
  readonly kind: ChartKind;
  readonly title: string;
  /** Deterministically built from real API rows — never model-authored.
   *  `null` marks a point the API had no value for; it renders as a gap. */
  readonly data: Array<Record<string, string | number | null>>;
  /** Row field used for the category (x) axis, or the pie label. */
  readonly xKey: string;
  readonly series: ChartSeries[];
  /** Optional note rendered under the chart. */
  readonly note?: string;
}

export interface TableColumn {
  readonly key: string;
  readonly label: string;
  readonly align?: 'left' | 'right' | 'center';
}

export interface TableSpec {
  readonly type: 'table';
  readonly title: string;
  readonly columns: TableColumn[];
  readonly rows: Array<Record<string, string | number>>;
}

export type Artifact = ChartSpec | TableSpec;

/**
 * What a stored turn carries. Identical to `Artifact`: artifacts are stored in
 * full, so there is no "too large to store" placeholder variant.
 */
export type StoredArtifact = Artifact;

/* ------------------------------------------------------------------ */
/* Persisted conversations                                             */
/* ------------------------------------------------------------------ */

/** One message as stored in the `turns` jsonb array (schema_version 1). */
export interface StoredTurn {
  readonly id: string;
  readonly role: 'user' | 'assistant';
  readonly text: string;
  /** ISO timestamp. */
  readonly at: string;
  readonly artifacts?: StoredArtifact[];
}

/** Row shape for the thread list — never includes `turns`. */
export interface ConversationSummary {
  readonly conversationId: string;
  readonly title: string;
  readonly turnCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ConversationDetail extends ConversationSummary {
  readonly turns: StoredTurn[];
}

/* ------------------------------------------------------------------ */
/* SSE event protocol (BE -> browser)                                  */
/* ------------------------------------------------------------------ */

/** A short human-readable label for a tool call, shown as a "thinking" step. */
export interface StepEvent {
  readonly type: 'step';
  readonly label: string;
}

/** A streamed chunk of the assistant's answer text. */
export interface TokenEvent {
  readonly type: 'token';
  readonly text: string;
}

/** A chart or table to render inline with the answer. */
export interface ArtifactEvent {
  readonly type: 'artifact';
  readonly artifact: Artifact;
}

/** Terminal success event. */
export interface DoneEvent {
  readonly type: 'done';
  readonly conversationId: string;
  readonly auditId: string;
}

/** Terminal error / refusal event. */
export interface ErrorEvent {
  readonly type: 'error';
  readonly message: string;
  /** true when this is a guardrail/safety refusal rather than a failure. */
  readonly refusal?: boolean;
}

export type ChatEvent =
  | StepEvent
  | TokenEvent
  | ArtifactEvent
  | DoneEvent
  | ErrorEvent;

/** Sink the orchestrator writes events to; the route wires it to the SSE stream. */
export type EventSink = (event: ChatEvent) => void;

/* ------------------------------------------------------------------ */
/* Chat request                                                        */
/* ------------------------------------------------------------------ */

/** One message in the transcript handed to the model, loaded from storage. */
export interface ChatTurn {
  readonly role: 'user' | 'assistant';
  readonly content: string;
}

export interface ChatRequestBody {
  readonly message: string;
  /** Echoed back from a previous `done` event; the client never mints one. */
  readonly conversationId?: string;
}
