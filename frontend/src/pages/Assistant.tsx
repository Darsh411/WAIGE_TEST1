import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { getConversation, streamAssistant } from '../services/assistant.service'
import { HOME_PATH } from '../routes/backNavigation'
import type { Artifact, StoredArtifact } from '../types/assistant'
import AppIcon from '../components/AppIcon'
import ArtifactView from '../components/assistant/ArtifactView'
import ThreadList from '../components/assistant/ThreadList'
import { useConversations } from '../components/assistant/useConversations'
import './Assistant.css'

/** Survives a page reload so the active thread reopens instead of orphaning. */
const ACTIVE_KEY = 'payazzure.assistant.conversationId'

type Role = 'user' | 'agent'

interface Message {
  id: number
  role: Role
  text: string
  /** Agentic "steps" shown while the agent works (tool calls). */
  steps: string[]
  /** Charts/tables returned with the answer. */
  artifacts: Artifact[]
  streaming?: boolean
}

const SUGGESTIONS = [
  { title: 'Show my leave balance', hint: 'Earned, casual & sick leave remaining' },
  { title: 'Show my payslip for last month', hint: 'Earnings, deductions & net pay' },
  { title: 'My net salary trend for the last 3 months', hint: 'A quick chart of your take-home' },
  { title: 'Summarize my attendance this month', hint: 'Days logged & summary' },
]

let msgId = 0

/** Stored artifacts render as-is — nothing is dropped or placeheld. */
const renderable = (artifacts?: StoredArtifact[]): Artifact[] => artifacts ?? []

/** Where the chat was opened from — set by the floating launcher. */
interface AssistantLocationState {
  from?: string
}

export default function Assistant() {
  const navigate = useNavigate()
  const location = useLocation()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadingThread, setLoadingThread] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  // State so the rail can highlight the active thread; the ref mirror keeps the
  // SSE callbacks from closing over a stale value.
  const [activeId, setActiveId] = useState<string | undefined>(undefined)
  const conversationId = useRef<string | undefined>(undefined)
  const abortRef = useRef<AbortController | null>(null)

  const { threads, enabled, loading, refresh, remove, forget } = useConversations()

  const started = messages.length > 0

  const setConversation = useCallback((id?: string) => {
    conversationId.current = id
    setActiveId(id)
    try {
      if (id) sessionStorage.setItem(ACTIVE_KEY, id)
      else sessionStorage.removeItem(ACTIVE_KEY)
    } catch {
      // Private browsing / storage disabled — the thread just won't survive a reload.
    }
  }, [])

  const openThread = useCallback(
    async (id: string) => {
      setLoadingThread(true)
      setDrawerOpen(false)
      const detail = await getConversation(id)
      setLoadingThread(false)
      if (!detail) {
        // Deleted elsewhere, or never ours. Drop it from the rail rather than
        // leaving a dead entry the user can keep clicking.
        forget(id)
        return
      }
      setMessages(
        detail.turns.map((turn) => ({
          id: msgId++,
          role: turn.role === 'user' ? ('user' as const) : ('agent' as const),
          text: turn.text,
          steps: [],
          artifacts: renderable(turn.artifacts),
        })),
      )
      // A half-typed message belonged to the thread being left behind. Cleared
      // here rather than at the top of the function so a failed load leaves the
      // user where they were, draft intact.
      setInput('')
      setConversation(detail.conversationId)
    },
    [forget, setConversation],
  )

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  // Focus the composer on arrival, and again when it moves between the
  // landing group and the bottom bar (that remounts the textarea), so typing
  // carries on.
  useEffect(() => {
    inputRef.current?.focus()
  }, [started])

  useEffect(() => () => abortRef.current?.abort(), [])

  // Resume the thread the user was last in, but only once it is confirmed to
  // still exist on the server.
  const restored = useRef(false)
  useEffect(() => {
    if (restored.current || loading || !enabled) return
    restored.current = true
    let stored: string | null = null
    try {
      stored = sessionStorage.getItem(ACTIVE_KEY)
    } catch {
      stored = null
    }
    if (stored && threads.some((t) => t.conversationId === stored)) void openThread(stored)
  }, [loading, enabled, threads, openThread])

  /** Leave the chat for the page it was opened from. The launcher records that
   *  page; without it (search, deep link) step back through history, and fall
   *  back to home when there is nothing in this app to step back to. */
  function close() {
    const from = (location.state as AssistantLocationState | null)?.from
    if (from) navigate(from)
    else if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
    else navigate(HOME_PATH)
  }

  function newChat() {
    if (busy) return
    abortRef.current?.abort()
    setMessages([])
    setInput('')
    setConversation(undefined)
    setDrawerOpen(false)
    inputRef.current?.focus()
  }

  async function deleteThread(id: string) {
    await remove(id)
    // Deleting the thread you are reading should clear it, not leave an
    // orphaned transcript pointing at a row that no longer exists.
    if (conversationId.current === id) {
      setMessages([])
      setInput('')
      setConversation(undefined)
    }
  }

  function send(text: string) {
    const trimmed = text.trim()
    if (!trimmed || busy) return

    // No transcript is sent: the server reads it from storage by conversation
    // id, so what the model sees is the full stored thread rather than whatever
    // this tab happens to be holding.
    const userMsg: Message = { id: msgId++, role: 'user', text: trimmed, steps: [], artifacts: [] }
    const agentId = msgId++
    const agentMsg: Message = { id: agentId, role: 'agent', text: '', steps: [], artifacts: [], streaming: true }

    setMessages((m) => [...m, userMsg, agentMsg])
    setInput('')
    setBusy(true)

    const patch = (fn: (msg: Message) => Message) =>
      setMessages((m) => m.map((msg) => (msg.id === agentId ? fn(msg) : msg)))

    const controller = new AbortController()
    abortRef.current = controller

    void streamAssistant(
      { message: trimmed, conversationId: conversationId.current, signal: controller.signal },
      {
        onStep: (label) => patch((msg) => ({ ...msg, steps: [...msg.steps, label] })),
        onToken: (t) => patch((msg) => ({ ...msg, text: msg.text + t })),
        onArtifact: (ev) => patch((msg) => ({ ...msg, artifacts: [...msg.artifacts, ev.artifact] })),
        onDone: (ev) => {
          setConversation(ev.conversationId)
          patch((msg) => ({ ...msg, streaming: false }))
          setBusy(false)
          // Surfaces a brand-new thread in the rail, and moves an existing one
          // back to the top with its updated timestamp.
          void refresh()
        },
        onError: (message) => {
          patch((msg) => ({ ...msg, text: msg.text || message, streaming: false }))
          setBusy(false)
        },
      },
    ).catch(() => {
      patch((msg) => ({ ...msg, text: msg.text || 'Something went wrong. Please try again.', streaming: false }))
      setBusy(false)
    })
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send(input)
    }
  }

  // The empty landing screen is laid out like ChatGPT: the composer sits in the
  // centred group under the heading, and docks to the bottom once a
  // conversation starts.
  const showLanding = !started && !loadingThread
  const composer = (
    <div className="assistant-input-wrap">
      <div className="assistant-input-row">
        {enabled && threads.length > 0 && (
          <button
            type="button"
            className="assistant-history-toggle"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open chat history"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M4 6h16M4 12h16M4 18h10"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
        <textarea
          ref={inputRef}
          className="assistant-input"
          placeholder="Ask anything…"
          value={input}
          rows={1}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <button
          className="assistant-send"
          onClick={() => send(input)}
          disabled={!input.trim() || busy}
          aria-label="Send message"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M4 12l16-8-6 16-2.5-6.5L4 12Z" fill="currentColor" />
          </svg>
        </button>
      </div>
    </div>
  )

  return (
    <div className="assistant wide-page">
      <div className="assistant-body">
        {/* Hidden entirely when history is off server-side or there is nothing
            saved yet, so a first-time user sees exactly the original layout. */}
        {enabled && (threads.length > 0 || loading) && (
          <ThreadList
            threads={threads}
            loading={loading}
            activeId={activeId}
            busy={busy}
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            onSelect={(id) => void openThread(id)}
            onDelete={(id) => void deleteThread(id)}
            onNewChat={newChat}
          />
        )}

        <div className="assistant-shell">
        {/* Same ← back button as every other page (.page-back-btn); returns to
            the page the chat was opened from. */}
        <button
          type="button"
          className="assistant-back"
          onClick={close}
          aria-label="Back to previous page"
          title="Back"
        >
          <AppIcon name="arrow-left" size={18} />
        </button>
        <div className="assistant-scroll" ref={scrollRef}>
          {loadingThread ? (
            <div className="assistant-thread-loading" role="status" aria-live="polite">
              <span className="data-state-spinner" aria-hidden="true" />
              <span>Loading chat…</span>
            </div>
          ) : !started ? (
            <div className="assistant-hero">
              <span className="assistant-hero-avatar">
                <span className="assistant-hero-dot" />
              </span>
              <h2 className="assistant-hero-title">How can I help you today?</h2>
              <p className="assistant-hero-sub">
                Ask about your leaves, payslips, expenses or attendance — or pick a starting point below.
              </p>
              {composer}
              <div className="assistant-cards">
                {SUGGESTIONS.map((s) => (
                  <button key={s.title} className="assistant-card" onClick={() => send(s.title)}>
                    <span className="assistant-card-title">{s.title}</span>
                    <span className="assistant-card-hint">{s.hint}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="assistant-thread">
              {messages.map((m) => (
                <div key={m.id} className={`assistant-msg assistant-msg-${m.role}`}>
                  {m.role === 'agent' && (
                    <span className="assistant-msg-avatar">
                      <span className="assistant-msg-avatar-dot" />
                    </span>
                  )}
                  <div className="assistant-msg-body">
                    {m.role === 'agent' && m.steps.length > 0 && (
                      <div className="assistant-steps">
                        {m.steps.map((s, i) => (
                          <div key={i} className="assistant-step">
                            <span className="assistant-step-tick" />
                            {s}
                          </div>
                        ))}
                      </div>
                    )}
                    {m.text && <div className="assistant-bubble">{renderText(m.text)}</div>}
                    {m.artifacts.map((a, i) => (
                      <ArtifactView key={i} artifact={a} />
                    ))}
                    {/* Live loader: visible the whole time the answer is streaming. */}
                    {m.role === 'agent' && m.streaming && (
                      <div
                        className="assistant-loading"
                        role="status"
                        aria-label="Assistant is working"
                      >
                        <span className="assistant-typing">
                          <i />
                          <i />
                          <i />
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {!showLanding && composer}
        </div>
      </div>
    </div>
  )
}

/** True for markdown table rows ("| a | b |") and separators ("|---|---|"). */
function isMarkdownTableLine(line: string): boolean {
  const t = line.trim()
  if (!t.startsWith('|')) return false
  // separator row like |---|:--:|
  if (/^\|?[\s:|-]+\|?$/.test(t) && t.includes('-')) return true
  // data row with at least one pipe-delimited cell
  return (t.match(/\|/g)?.length ?? 0) >= 2
}

/** Minimal markdown: **bold** + line breaks. Stray markdown tables are dropped
 *  (tabular detail is shown as a rendered artifact, not raw pipes). */
function renderText(text: string) {
  return text
    .split('\n')
    .filter((line) => !isMarkdownTableLine(line))
    .map((line, li) => (
      <div key={li} className="assistant-line">
        {line.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
          p.startsWith('**') && p.endsWith('**') ? (
            <strong key={i}>{p.slice(2, -2)}</strong>
          ) : (
            <span key={i}>{p}</span>
          ),
        )}
      </div>
    ))
}
