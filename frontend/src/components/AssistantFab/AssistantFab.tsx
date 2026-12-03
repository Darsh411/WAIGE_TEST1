import { useLocation, useNavigate } from 'react-router-dom'
import { useAppConfig } from '../../context/app-config-context'
import AppIcon from '../AppIcon'
import './AssistantFab.css'

/** Floating launcher — opens the full Assistant page. */
export default function AssistantFab() {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { prefs } = useAppConfig()

  // Hide on the assistant page itself — you're already there.
  if (pathname === '/assistant') return null

  // `chat_bot = 'F'` in the home page configuration disables the assistant.
  if (!prefs.chatBot) return null

  return (
    <div className="assistant-fab-wrap">
      <span className="assistant-fab-label">Ask me anything <AppIcon name="sparkles" size={12} /></span>
      <button
        className="assistant-fab"
        // The chat's close button returns here.
        onClick={() => navigate('/assistant', { state: { from: pathname + search } })}
        aria-label="Open assistant"
        title="Ask the assistant"
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path
            d="M12 3C7.03 3 3 6.58 3 11c0 2.02.86 3.86 2.28 5.27-.1 1.2-.5 2.4-1.2 3.4-.2.28.02.66.36.6 1.62-.28 3-1 3.98-1.78A10.6 10.6 0 0 0 12 19c4.97 0 9-3.58 9-8s-4.03-8-9-8Z"
            fill="currentColor"
          />
          <circle cx="8.5" cy="11" r="1.2" fill="var(--ink)" />
          <circle cx="12" cy="11" r="1.2" fill="var(--ink)" />
          <circle cx="15.5" cy="11" r="1.2" fill="var(--ink)" />
        </svg>
      </button>
    </div>
  )
}
