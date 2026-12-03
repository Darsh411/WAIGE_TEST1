import Anthropic from '@anthropic-ai/sdk';
import { env } from '../config/env.js';

/** Singleton Anthropic SDK client (reused across requests). */
export const anthropic = new Anthropic({ apiKey: env.CLAUDE_API_KEY });
