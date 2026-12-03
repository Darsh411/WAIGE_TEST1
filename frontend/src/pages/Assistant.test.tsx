import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ConversationDetail, ConversationSummary } from '../types/assistant'

/**
 * Regression: typing a message and then switching conversations left the draft
 * sitting in the input, so it looked like it belonged to the thread just opened.
 * Switching threads, starting a new chat, and deleting the open thread all
 * change which conversation the box is attached to, so all three must clear it.
 */

const summary = (id: string, title: string): ConversationSummary => ({
  conversationId: id,
  title,
  turnCount: 2,
  createdAt: '2026-07-30T10:00:00.000Z',
  updatedAt: '2026-07-30T10:00:00.000Z',
})

const THREADS = [summary('11111111-1111-4111-8111-111111111111', 'Show my leave balance')]

const detail = (id: string): ConversationDetail => ({
  ...summary(id, 'Show my leave balance'),
  turns: [
    { id: 't1', role: 'user', text: 'Show my leave balance', at: '2026-07-30T10:00:00.000Z' },
    { id: 't2', role: 'assistant', text: 'You have 36 casual leaves.', at: '2026-07-30T10:00:01.000Z' },
  ],
})

const listConversations = vi.fn(async () => ({ enabled: true, conversations: THREADS }))
const getConversation = vi.fn(async (id: string) => detail(id) as ConversationDetail | null)
const deleteConversation = vi.fn(async () => true)

vi.mock('../services/assistant.service', () => ({
  listConversations: () => listConversations(),
  getConversation: (id: string) => getConversation(id),
  deleteConversation: () => deleteConversation(),
  streamAssistant: vi.fn(async () => undefined),
}))

const Assistant = (await import('./Assistant')).default

const renderPage = () =>
  render(
    <MemoryRouter>
      <Assistant />
    </MemoryRouter>,
  )

const input = () => screen.getByPlaceholderText('Ask anything…') as HTMLTextAreaElement
const type = (text: string) => fireEvent.change(input(), { target: { value: text } })
/** The rail entry, waited for so the conversation list has resolved. */
const threadButton = () => screen.findByTitle('Show my leave balance')

beforeAll(() => {
  // jsdom implements no scrolling; the auto-scroll-to-bottom effect calls this.
  Element.prototype.scrollTo = vi.fn()
})

beforeEach(() => {
  vi.clearAllMocks()
  listConversations.mockResolvedValue({ enabled: true, conversations: THREADS })
  getConversation.mockImplementation(async (id: string) => detail(id))
})

describe('the draft belongs to the thread it was typed in', () => {
  it('clears the input when another conversation is opened', async () => {
    renderPage()
    type('teee')
    expect(input().value).toBe('teee')

    fireEvent.click(await threadButton())

    await waitFor(() => expect(input().value).toBe(''))
  })

  it('clears the input on New chat', async () => {
    renderPage()
    await threadButton() // let the rail render
    type('half-written question')

    fireEvent.click(screen.getByRole('button', { name: /new chat/i }))

    expect(input().value).toBe('')
  })

  it('keeps the draft when the thread fails to load', async () => {
    // A thread deleted elsewhere 404s; the user stays put, so their text should
    // survive rather than vanish for a switch that never happened.
    getConversation.mockResolvedValueOnce(null)
    renderPage()
    type('do not lose me')

    fireEvent.click(await threadButton())

    await waitFor(() => expect(getConversation).toHaveBeenCalled())
    expect(input().value).toBe('do not lose me')
  })

  it('loads the opened thread’s messages', async () => {
    renderPage()
    fireEvent.click(await threadButton())

    expect(await screen.findByText('You have 36 casual leaves.')).toBeInTheDocument()
  })
})

describe('back button', () => {
  const renderFrom = (state?: { from: string }) =>
    render(
      <MemoryRouter initialEntries={[{ pathname: '/assistant', state }]}>
        <Routes>
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/expense/claim-request" element={<p>expense page</p>} />
          <Route path="/dashboard" element={<p>home page</p>} />
        </Routes>
      </MemoryRouter>,
    )

  it('returns to the page the chat was opened from', async () => {
    renderFrom({ from: '/expense/claim-request' })
    fireEvent.click(screen.getByRole('button', { name: 'Back to previous page' }))
    expect(await screen.findByText('expense page')).toBeInTheDocument()
  })

  it('falls back to home when there is nowhere to return to', async () => {
    renderFrom()
    fireEvent.click(screen.getByRole('button', { name: 'Back to previous page' }))
    expect(await screen.findByText('home page')).toBeInTheDocument()
  })
})
