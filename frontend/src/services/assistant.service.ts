import { ENDPOINTS } from './endpoints'
import { getToken } from './token'
import { expireSession } from './sessionExpiry'
import type { ChatEvent, ConversationDetail, ConversationList } from '../types/assistant'

// Dedicated base URL for the AI assistant backend, separate from the data API
// (VITE_API_BASE_URL) that the rest of the app uses.
const BASE = import.meta.env.VITE_ASSISTANT_API_URL || 'http://localhost:8787'

export interface StreamHandlers {
  onStep?: (label: string) => void
  onToken?: (text: string) => void
  onArtifact?: (event: Extract<ChatEvent, { type: 'artifact' }>) => void
  onDone?: (event: Extract<ChatEvent, { type: 'done' }>) => void
  onError?: (message: string, refusal?: boolean) => void
}

export interface StreamParams {
  message: string
  /** Echoed back from the server's `done` event; the client never mints one. */
  conversationId?: string
  signal?: AbortSignal
}

const dispatch = (event: ChatEvent, h: StreamHandlers): void => {
  switch (event.type) {
    case 'step':
      h.onStep?.(event.label)
      break
    case 'token':
      h.onToken?.(event.text)
      break
    case 'artifact':
      h.onArtifact?.(event)
      break
    case 'done':
      h.onDone?.(event)
      break
    case 'error':
      h.onError?.(event.message, event.refusal)
      break
  }
}

/** Parse one SSE frame ("event: x\ndata: {...}") into a ChatEvent. */
const parseFrame = (frame: string): ChatEvent | null => {
  const dataLine = frame
    .split('\n')
    .find((l) => l.startsWith('data:'))
  if (!dataLine) return null
  try {
    return JSON.parse(dataLine.slice(5).trim()) as ChatEvent
  } catch {
    return null
  }
}

/**
 * Stream a chat turn from the assistant backend over SSE.
 * Resolves when the stream ends; individual events are delivered via handlers.
 */
export const streamAssistant = async (
  params: StreamParams,
  handlers: StreamHandlers,
): Promise<void> => {
  const token = getToken()
  let response: Response
  try {
    response = await fetch(`${BASE}${ENDPOINTS.assistant.chat}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        message: params.message,
        conversationId: params.conversationId,
      }),
      signal: params.signal,
    })
  } catch {
    handlers.onError?.('Could not reach the assistant. Please check your connection.')
    return
  }

  if (!response.ok || !response.body) {
    if (response.status === 401) {
      handlers.onError?.('Your session has expired. Please sign in again.')
      expireSession()
    } else {
      handlers.onError?.('The assistant is unavailable right now.')
    }
    return
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    let sep: number
    while ((sep = buffer.indexOf('\n\n')) !== -1) {
      const frame = buffer.slice(0, sep)
      buffer = buffer.slice(sep + 2)
      const event = parseFrame(frame)
      if (event) dispatch(event, handlers)
    }
  }
}

/* ─── Stored conversations ─────────────────────────────────────────────
 * Every function below resolves to a safe default instead of throwing. Chat
 * history is an enhancement: if these endpoints are off or unreachable, the
 * assistant must still work exactly as it did before.
 * ─────────────────────────────────────────────────────────────────────── */

const authedFetch = (path: string, init: RequestInit = {}): Promise<Response> => {
  const token = getToken()
  return fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  })
}

/** The 10 most recent threads. `enabled: false` means history is off server-side. */
export const listConversations = async (): Promise<ConversationList> => {
  try {
    const response = await authedFetch(ENDPOINTS.assistant.conversations)
    if (!response.ok) return { enabled: false, conversations: [] }
    const data = (await response.json()) as Partial<ConversationList>
    return {
      enabled: Boolean(data.enabled),
      conversations: Array.isArray(data.conversations) ? data.conversations : [],
    }
  } catch {
    return { enabled: false, conversations: [] }
  }
}

/** One thread with its turns, or null if it is gone or not ours. */
export const getConversation = async (id: string): Promise<ConversationDetail | null> => {
  try {
    const response = await authedFetch(ENDPOINTS.assistant.conversation(id))
    if (!response.ok) return null
    return (await response.json()) as ConversationDetail
  } catch {
    return null
  }
}

export const deleteConversation = async (id: string): Promise<boolean> => {
  try {
    const response = await authedFetch(ENDPOINTS.assistant.conversation(id), {
      method: 'DELETE',
    })
    return response.ok
  } catch {
    return false
  }
}

export const deleteAllConversations = async (): Promise<boolean> => {
  try {
    const response = await authedFetch(ENDPOINTS.assistant.conversations, { method: 'DELETE' })
    return response.ok
  } catch {
    return false
  }
}
