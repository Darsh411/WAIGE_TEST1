import { randomUUID } from 'node:crypto';
import { logger } from '../config/logger.js';

/**
 * Structured audit trail (v1 = logs only, no DB). Records the lifecycle of
 * every chat turn WITHOUT persisting any payroll payloads — only metadata:
 * who asked, the query, which tools ran, and the terminal status.
 */

export type AuditStatus =
  | 'STARTED'
  | 'BLOCKED'
  | 'COMPLETED'
  | 'REFUSED'
  | 'FAILED';

export interface AuditRecord {
  auditId: string;
  employeeId: string;
  conversationId: string;
  query: string;
  toolsUsed: string[];
  status: AuditStatus;
  reasonCode?: string;
  startedAt: string;
}

const auditLog = logger.child({ component: 'audit' });

/** Begin an audit record for a chat turn. */
export const startAudit = (params: {
  employeeId: string;
  conversationId: string;
  query: string;
}): AuditRecord => {
  const record: AuditRecord = {
    auditId: randomUUID(),
    employeeId: params.employeeId,
    conversationId: params.conversationId,
    query: params.query.slice(0, 500),
    toolsUsed: [],
    status: 'STARTED',
    startedAt: new Date().toISOString(),
  };
  auditLog.info({ audit: record }, 'chat.turn.started');
  return record;
};

export const recordTool = (record: AuditRecord, toolName: string): void => {
  record.toolsUsed.push(toolName);
};

/** Finalize an audit record with its terminal status. */
export const finishAudit = (
  record: AuditRecord,
  status: AuditStatus,
  reasonCode?: string,
): void => {
  record.status = status;
  if (reasonCode) record.reasonCode = reasonCode;
  auditLog.info(
    { audit: { ...record, durationMs: Date.now() - Date.parse(record.startedAt) } },
    'chat.turn.finished',
  );
};
