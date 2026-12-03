import { useEffect, useState, type ComponentType, type SVGProps } from 'react'
import { Angry, Frown, Laugh, Meh, Smile } from 'lucide-react'
import './MoodWidget.css'

/**
 * "How are you feeling today?" widget — a row of Lucide face icons beside
 * the greeting.
 *
 * The day is split into three slots (morning/afternoon/evening) so each slot
 * remembers its own answer. The session-scoped pick persists until logout via
 * sessionStorage, and useAuth clears it in `logout()`.
 */

type Tone = 'great' | 'good' | 'okay' | 'meh' | 'bad'
type Mood = {
  tone: Tone
  label: string
  Icon: ComponentType<SVGProps<SVGSVGElement>>
}

/** Angry → Happy, left to right. Tone ids are what storage holds, so they stay
 *  stable even where the visible label differs. */
const MOODS: Mood[] = [
  { tone: 'bad',   label: 'Angry', Icon: Angry },
  { tone: 'meh',   label: 'Sad',   Icon: Frown },
  { tone: 'okay',  label: 'Okay',  Icon: Meh   },
  { tone: 'good',  label: 'Good',  Icon: Smile },
  { tone: 'great', label: 'Happy', Icon: Laugh },
]

type Slot = 'morning' | 'afternoon' | 'evening'

const slotOf = (h: number): Slot =>
  h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'

const todayIso = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const slotKey = (slot: Slot) => `payazzure.mood.${todayIso()}.${slot}`
const sessionKey = 'payazzure.mood.current'

interface StoredMood {
  tone: Tone
  label: string
}

export default function MoodWidget() {
  const [slot, setSlot] = useState<Slot>(() => slotOf(new Date().getHours()))
  const [current, setCurrent] = useState<StoredMood | null>(() => {
    try {
      const raw = sessionStorage.getItem(sessionKey)
      return raw ? (JSON.parse(raw) as StoredMood) : null
    } catch {
      return null
    }
  })

  // Keep the active slot up to date so a mood picked in the morning doesn't
  // silently overwrite the afternoon slot's storage key at 12:00.
  useEffect(() => {
    const tick = () => {
      const next = slotOf(new Date().getHours())
      setSlot((s) => (s === next ? s : next))
    }
    const id = window.setInterval(tick, 60_000)
    return () => window.clearInterval(id)
  }, [])

  // Bumped on every pick so the selected face remounts and its pop animation
  // replays, even when the same mood is clicked again.
  const [pops, setPops] = useState(0)

  const pick = (mood: Mood) => {
    const stored: StoredMood = { tone: mood.tone, label: mood.label }
    setCurrent(stored)
    setPops((n) => n + 1)
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify(stored))
      localStorage.setItem(slotKey(slot), mood.tone)
    } catch {
      // Storage may be blocked; in-memory state still keeps the selection.
    }
  }

  return (
    <div className="mood-widget" role="group" aria-label="How are you feeling today?">
      <span className="mood-widget-prompt">How are you feeling today?</span>
      <div className="mood-widget-row">
        {MOODS.map((m) => {
          const isActive = current?.tone === m.tone
          const Icon = m.Icon
          return (
            <button
              key={m.tone}
              type="button"
              className={`mood-widget-btn mood-widget-btn--${m.tone}${isActive ? ' is-active' : ''}`}
              onClick={() => pick(m)}
              aria-label={m.label}
              aria-pressed={isActive}
              title={m.label}
            >
              <Icon
                key={isActive ? pops : 'idle'}
                width={24}
                height={24}
                strokeWidth={1.8}
                aria-hidden
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}
