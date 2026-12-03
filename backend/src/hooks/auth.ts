import type { FastifyReply, FastifyRequest } from 'fastify';
import type { EmployeeContext } from '../types/index.js';

declare module 'fastify' {
  interface FastifyRequest {
    employee?: EmployeeContext;
  }
}

/** Decode a JWT payload (no signature verification — the data API verifies). */
const decodeJwtPayload = (token: string): Record<string, unknown> | null => {
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
};

const EMPLOYEE_CLAIMS = [
  'char_employeeid',
  'employee_id',
  'employeeid',
  'empid',
  'sub',
  'username',
  'preferred_username',
  'uid',
];

// EMPMAID — undocumented in the v2.0 manual but required by profile, growth,
// tasks, off-days and salary-variance. Global Variables is the primary source
// (see ensureContext); this is the fallback when it omits the field.
const EMPLOYEE_MAIN_ID_CLAIMS = [
  'num_employeemainid',
  'employee_main_id',
  'employeemainid',
  'empmaid',
  'main_id',
];

const firstClaim = (
  claims: Record<string, unknown>,
  keys: string[],
): string | undefined => {
  for (const key of keys) {
    const v = claims[key];
    if (v !== undefined && v !== null && String(v).trim()) return String(v).trim();
  }
  return undefined;
};

const extractEmployeeId = (claims: Record<string, unknown>): string | undefined =>
  firstClaim(claims, EMPLOYEE_CLAIMS);

/**
 * Fastify preHandler: require a Bearer JWT, derive the employee context, and
 * attach it to the request. The raw token is forwarded to the data API on each
 * tool call; the API enforces employee-scoped authorization.
 */
export const requireAuth = async (
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> => {
  const header = request.headers.authorization ?? '';
  if (!header.toLowerCase().startsWith('bearer ')) {
    await reply.code(401).send({ error: 'Missing bearer token' });
    return;
  }

  const token = header.slice(7).trim();
  const claims = decodeJwtPayload(token);
  const employeeId = claims ? extractEmployeeId(claims) : undefined;
  if (!employeeId) {
    await reply.code(401).send({ error: 'Invalid or unrecognized token' });
    return;
  }

  request.employee = {
    token,
    employeeId,
    employeeMainId: firstClaim(claims as Record<string, unknown>, EMPLOYEE_MAIN_ID_CLAIMS),
  };
};
