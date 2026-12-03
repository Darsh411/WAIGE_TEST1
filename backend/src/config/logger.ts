import { pino } from 'pino';
import { env } from './env.js';

/**
 * Shared pino logger. In development it pretty-prints; in production it emits
 * structured JSON (one line per event) suitable for log shipping.
 */
export const logger = pino({
  level: env.LOG_LEVEL,
  ...(env.NODE_ENV === 'development'
    ? {
        transport: {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname' },
        },
      }
    : {}),
});
