import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import AppIcon from './AppIcon'
import './RouteOverlay.css'

/**
 * Full-screen popup that lays a module's page on top of the current content
 * area, leaving the sidebar visible and clickable underneath.
 *
 * The children slot receives whichever page component the caller wants to
 * open (e.g. <LeaveRequest />). The page's own layout stays untouched — the
 * overlay just gives it a container to render into and a close control.
 *
 * Positioning is fixed but offset from the left by the sidebar's current
 * width via the `--sidebar-width` custom property that DashboardLayout /
 * Sidebar keep in sync. That way the overlay always stops at the sidebar,
 * whether the sidebar is expanded or collapsed.
 */

export interface RouteOverlayProps {
  /** Heading shown in the overlay's top bar. */
  title: string
  /** Called when the user clicks the close button or presses Escape. */
  onClose: () => void
  /** The page/component to render inside the overlay. */
  children: ReactNode
}

export default function RouteOverlay({ title, onClose, children }: RouteOverlayProps) {
  // Escape closes. Prevent body scroll while open so the underlying page
  // doesn't move behind the overlay.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [onClose])

  // Measure the live topbar height and expose it as a CSS var so the overlay
  // starts exactly below the bar in any theme (Zen padding vs Chaos padding
  // differ). Falls back to the CSS default of 62px if no .topbar is on page.
  useEffect(() => {
    const measure = () => {
      const topbar = document.querySelector('.topbar')
      if (!topbar) return
      const h = topbar.getBoundingClientRect().height
      if (h > 0) {
        document.documentElement.style.setProperty('--route-overlay-top', `${Math.round(h)}px`)
      }
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  return createPortal(
    <div className="route-overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div className="route-overlay-head">
        <span className="route-overlay-title">{title}</span>
        <button
          type="button"
          className="route-overlay-close"
          onClick={onClose}
          aria-label="Close"
          title="Close"
        >
          <AppIcon name="x" size={16} />
        </button>
      </div>
      <div className="route-overlay-body">{children}</div>
    </div>,
    document.body,
  )
}
