import type Anthropic from '@anthropic-ai/sdk';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { anthropic } from './client.js';
import { buildSystemPrompt } from './system-prompt.js';
import { executeTool, stepLabel, toolDefinitions, type ToolExec } from './tools.js';
import * as api from '../connectors/payazzure-api.js';
import {
  allowedNumbersFromData,
  findUnknownNumbers,
  screenUserMessage,
} from '../services/guardrails.js';
import {
  applyCachedContext,
  cacheContext,
  getData,
  putData,
} from '../services/session-memory.js';
import { loadHistory, persistTurn } from '../services/conversation-store.js';
import { finishAudit, recordTool, startAudit } from '../services/audit.js';
import type { Artifact, DataRow, EmployeeContext, EventSink } from '../types/index.js';

const log = logger.child({ component: 'orchestrator' });

interface RunParams {
  ctx: EmployeeContext;
  /**
   * PUBLIC conversation id — echoed to the browser and stored in the DB.
   * Never use it as a memory key on its own; it is client-supplied.
   */
  conversationId: string;
  /**
   * INTERNAL cache key, `employeeId::conversationId`, for cached employee
   * context and tool rows. Must never reach the client — it would expose
   * another employee's addressable cache key. Holds no transcript: history is
   * read from the database, so it cannot be forged or go stale.
   */
  sessionKey: string;
  message: string;
  sink: EventSink;
}

/**
 * Run one chat turn: guardrail → agentic tool loop (streaming) → fabrication
 * check → done. Emits SSE events through `sink`. Never throws to the caller;
 * failures are delivered as `error` events.
 */
export const runChatTurn = async (params: RunParams): Promise<void> => {
  const { ctx, conversationId, sessionKey, message, sink } = params;
  const audit = startAudit({
    employeeId: ctx.employeeId,
    conversationId,
    query: message,
  });

  // 1) Input guardrail — hard block before we ever call Claude.
  const verdict = screenUserMessage(message);
  if (!verdict.allowed) {
    sink({ type: 'error', message: verdict.message ?? 'Request declined.', refusal: true });
    finishAudit(audit, 'BLOCKED', verdict.category);
    return;
  }

  // 2) Best-effort context hydration (defaults for month/FY). Tools also
  //    hydrate lazily, so a failure here is non-fatal.
  applyCachedContext(sessionKey, ctx);
  try {
    await api.ensureContext(ctx);
    cacheContext(sessionKey, ctx);
  } catch (err) {
    log.warn({ err: (err as Error).message }, 'context hydration failed (continuing)');
  }

  // Accumulate the real rows fetched this turn for the fabrication check, and
  // the artifacts so the turn can be stored and replayed on resume.
  const fetchedRows: DataRow[][] = [];
  const turnArtifacts: Artifact[] = [];
  const exec: ToolExec = {
    ctx,
    emitArtifact: (artifact) => {
      turnArtifacts.push(artifact);
      sink({ type: 'artifact', artifact });
    },
    cache: (sourceId, data) => {
      putData(sessionKey, sourceId, data);
      fetchedRows.push(data.rows);
    },
    read: (sourceId) => getData(sessionKey, sourceId),
  };

  // History comes from the database and nowhere else. The request body carries
  // no transcript, so a caller cannot fabricate an assistant turn and inject it
  // into the model's context. Bounded and fail-open: an unreachable database
  // costs this turn its memory, not its answer.
  const priorTurns = await loadHistory(ctx.employeeId, conversationId);

  const messages: Anthropic.MessageParam[] = [
    ...priorTurns.map((t) => ({ role: t.role, content: t.content })),
    { role: 'user' as const, content: message },
  ];

  let answerText = '';

  try {
    for (let iteration = 0; iteration < env.CLAUDE_MAX_TOOL_ITERATIONS; iteration++) {
      const stream = anthropic.messages.stream({
        model: env.CLAUDE_MODEL,
        max_tokens: env.CLAUDE_MAX_TOKENS,
        system: buildSystemPrompt(ctx),
        tools: toolDefinitions,
        messages,
      });

      // Stream assistant text to the client as it arrives.
      stream.on('text', (delta) => {
        answerText += delta;
        sink({ type: 'token', text: delta });
      });

      const msg = await stream.finalMessage();
      messages.push({ role: 'assistant', content: msg.content });

      if (msg.stop_reason === 'refusal') {
        sink({
          type: 'error',
          message: "I'm sorry, I can't help with that request.",
          refusal: true,
        });
        finishAudit(audit, 'REFUSED', 'model_refusal');
        return;
      }

      const toolUses = msg.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use',
      );
      if (toolUses.length === 0) break; // end_turn / max_tokens — answer complete.

      const toolResults: Anthropic.ToolResultBlockParam[] = [];
      for (const call of toolUses) {
        recordTool(audit, call.name);
        sink({ type: 'step', label: stepLabel(call.name, call.input as Record<string, unknown>) });
        const result = await executeTool(call.name, call.input, exec);
        toolResults.push({
          type: 'tool_result',
          tool_use_id: call.id,
          content: result.content,
          ...(result.isError ? { is_error: true } : {}),
        });
      }
      messages.push({ role: 'user', content: toolResults });
    }

    // Persist anything the tools resolved this turn (notably the verified
    // manager flag) so the next turn doesn't re-derive it.
    cacheContext(sessionKey, ctx);

    // 3) Fabrication guard: numbers in the answer must trace to fetched data.
    const allowed = allowedNumbersFromData(fetchedRows.flat());
    const unknown = findUnknownNumbers(answerText, allowed);
    if (unknown.length > 0) {
      log.warn({ unknown, employeeId: ctx.employeeId }, 'answer contains numbers not found in tool data');
    }

    sink({ type: 'done', conversationId, auditId: audit.auditId });
    finishAudit(audit, 'COMPLETED', unknown.length > 0 ? 'numeric_drift_flagged' : undefined);

    // Everything below runs AFTER the client has its answer. Only completed
    // turns are kept — a blocked, refused or failed turn must not become a
    // resumable thread.
    if (answerText.trim()) {
      // Synchronous enqueue, never awaited: a slow or dead database costs the
      // user nothing because the response is already delivered.
      persistTurn({
        employeeId: ctx.employeeId,
        conversationId,
        userText: message,
        assistantText: answerText,
        artifacts: turnArtifacts,
      });
    }
  } catch (err) {
    const e = err as Error & { status?: number };
    log.error({ err: e.message, status: e.status }, 'chat turn failed');
    sink({
      type: 'error',
      message:
        e.status === 429
          ? 'The assistant is busy right now — please try again in a moment.'
          : 'Sorry, something went wrong answering that. Please try again.',
    });
    finishAudit(audit, 'FAILED', e.status ? `http_${e.status}` : 'exception');
  }
};
