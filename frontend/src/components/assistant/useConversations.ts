import { useCallback, useEffect, useState } from 'react'
import {
  deleteConversation as apiDelete,
  listConversations,
} from '../../services/assistant.service'
import type { ConversationSummary } from '../../types/assistant'

// Owns the thread list for the Assistant page. The service never throws, so
// there is no error path that can break the chat — a failed load simply leaves
// the rail empty and `enabled` false, which hides it.

export interface UseConversations {
  threads: ConversationSummary[]
  /** False when history is off server-side, or the list could not be loaded. */
  enabled: boolean
  loading: boolean
  refresh: () => Promise<void>
  remove: (id: string) => Promise<boolean>
  /** Drop a thread from the list locally, e.g. when the server 404s on load. */
  forget: (id: string) => void
}

export function useConversations(): UseConversations {
  const [threads, setThreads] = useState<ConversationSummary[]>([])
  const [enabled, setEnabled] = useState(false)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    const { enabled: on, conversations } = await listConversations()
    setEnabled(on)
    setThreads(conversations)
    setLoading(false)
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const forget = useCallback((id: string) => {
    setThreads((current) => current.filter((t) => t.conversationId !== id))
  }, [])

  const remove = useCallback(
    async (id: string) => {
      // Optimistic: the rail should feel instant. Restore on failure so the
      // user never silently loses a thread that is still on the server.
      let removed: ConversationSummary | undefined
      setThreads((current) => {
        removed = current.find((t) => t.conversationId === id)
        return current.filter((t) => t.conversationId !== id)
      })

      const ok = await apiDelete(id)
      if (!ok && removed) {
        setThreads((current) =>
          [...current, removed!].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        )
      }
      return ok
    },
    [],
  )

  return { threads, enabled, loading, refresh, remove, forget }
}
