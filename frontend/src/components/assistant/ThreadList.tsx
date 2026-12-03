import { useState } from 'react'
import DataState from '../DataState'
import AppIcon from '../AppIcon'
import type { ConversationSummary } from '../../types/assistant'
import './ThreadList.css'

interface ThreadListProps {
  threads: ConversationSummary[]
  loading: boolean
  activeId?: string
  /** True while a turn is streaming — switching threads would drop the answer. */
  busy: boolean
  open: boolean
  onClose: () => void
  onSelect: (id: string) => void
  onDelete: (id: string) => void
  onNewChat: () => void
}

/** "just now" / "2h ago" / "Yesterday" / "12 Jun 2026" */
function timeAgo(iso: string): string {
  const then = new Date(iso).getTime()
  if (!Number.isFinite(then)) return ''
  const mins = Math.floor((Date.now() - then) / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  if (hours < 48) return 'Yesterday'
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export default function ThreadList({
  threads,
  loading,
  activeId,
  busy,
  open,
  onClose,
  onSelect,
  onDelete,
  onNewChat,
}: ThreadListProps) {
  const [confirming, setConfirming] = useState<string | null>(null)

  return (
    <>
      {/* Backdrop only exists in the mobile drawer layout. */}
      <div
        className={`tl-backdrop${open ? ' tl-backdrop-open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <nav
        className={`tl${open ? ' tl-open' : ''}`}
        aria-label="Conversation history"
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
        }}
      >
        <div className="tl-head">
          <span className="tl-title">Chats</span>
          <button type="button" className="tl-close" onClick={onClose} aria-label="Close history">
            <AppIcon name="x" size={14} />
          </button>
        </div>

        <button type="button" className="tl-new" onClick={onNewChat} disabled={busy}>
          <span aria-hidden="true">+</span> New chat
        </button>

        {loading ? (
          <DataState loading error={null} loadingText="Loading chats…" />
        ) : threads.length === 0 ? (
          <DataState loading={false} error={null} isEmpty emptyText="No saved chats yet." />
        ) : (
          <ul className="tl-list">
            {threads.map((thread) => {
              const active = thread.conversationId === activeId
              return (
                <li key={thread.conversationId} className="tl-item-wrap">
                  <button
                    type="button"
                    className={`tl-item${active ? ' tl-item-active' : ''}`}
                    aria-current={active ? 'true' : undefined}
                    disabled={busy}
                    title={busy ? 'Finish the current answer first' : thread.title}
                    onClick={() => onSelect(thread.conversationId)}
                  >
                    <span className="tl-item-title">{thread.title || 'Untitled chat'}</span>
                    <span className="tl-item-meta">{timeAgo(thread.updatedAt)}</span>
                  </button>

                  {confirming === thread.conversationId ? (
                    <span className="tl-confirm">
                      <button
                        type="button"
                        className="tl-confirm-yes"
                        onClick={() => {
                          setConfirming(null)
                          onDelete(thread.conversationId)
                        }}
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        className="tl-confirm-no"
                        onClick={() => setConfirming(null)}
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="tl-del"
                      aria-label={`Delete ${thread.title || 'chat'}`}
                      onClick={() => setConfirming(thread.conversationId)}
                    >
                      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                        <path
                          d="M6 7h12M9 7V5h6v2m-8 0 1 12h8l1-12"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </nav>
    </>
  )
}
