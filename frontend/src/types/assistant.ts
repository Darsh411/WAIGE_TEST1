// Contracts for the AI assistant SSE stream (mirrors backend types).

export type ChartKind = 'bar' | 'line' | 'pie' | 'area'

export interface ChartSeries {
  key: string
  label: string
  color?: string
  stackId?: string
}

export interface ChartSpec {
  type: 'chart'
  kind: ChartKind
  title: string
  /** `null` marks a point the API had no value for; it renders as a gap. */
  data: Array<Record<string, string | number | null>>
  xKey: string
  series: ChartSeries[]
  note?: string
}

export interface TableColumn {
  key: string
  label: string
  align?: 'left' | 'right' | 'center'
  /** Explicit column width in px. Falls back to a shared default when omitted. */
  width?: number
}

export interface TableSpec {
  type: 'table'
  title: string
  columns: TableColumn[]
  rows: Array<Record<string, string | number>>
}

export type Artifact = ChartSpec | TableSpec

/**
 * What a stored turn carries. Identical to `Artifact`: the backend stores
 * artifacts in full, so there is no "too large to store" placeholder variant.
 */
export type StoredArtifact = Artifact

/* ─── Persisted conversations ─── */

export interface StoredTurn {
  id: string
  role: 'user' | 'assistant'
  text: string
  /** ISO timestamp. */
  at: string
  artifacts?: StoredArtifact[]
}

export interface ConversationSummary {
  conversationId: string
  title: string
  turnCount: number
  createdAt: string
  updatedAt: string
}

export interface ConversationDetail extends ConversationSummary {
  turns: StoredTurn[]
}

/** `enabled: false` means history is switched off server-side — the UI hides
 *  the history rail entirely rather than showing a broken one. */
export interface ConversationList {
  enabled: boolean
  conversations: ConversationSummary[]
}

export interface StepEvent {
  type: 'step'
  label: string
}
export interface TokenEvent {
  type: 'token'
  text: string
}
export interface ArtifactEvent {
  type: 'artifact'
  artifact: Artifact
}
export interface DoneEvent {
  type: 'done'
  conversationId: string
  auditId: string
}
export interface ErrorEvent {
  type: 'error'
  message: string
  refusal?: boolean
}

export type ChatEvent =
  | StepEvent
  | TokenEvent
  | ArtifactEvent
  | DoneEvent
  | ErrorEvent

