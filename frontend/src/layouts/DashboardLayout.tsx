import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import TopBar from '../components/TopBar'
import Sidebar from '../components/Sidebar'
import AppIcon from '../components/AppIcon'
import AssistantFab from '../components/AssistantFab/AssistantFab'
import { EmployeeProvider } from '../context/EmployeeProvider'
import { AppConfigProvider } from '../context/AppConfigProvider'
import { backTargetFor, showBackFrom, HOME_PATH } from '../routes/backNavigation'
import './DashboardLayout.css'

export default function DashboardLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  // Back control sits at the top of the page area (right of the sidebar).
  // Feedback: 'Back to home' was noise on top-level pages (they are all
  // reachable from the sidebar). Show the control ONLY when the current
  // route has a real parent screen (subpage → module main). On top-level
  // pages the sidebar itself is navigation.
  const backTarget = backTargetFor(location.pathname)
  const showBack = showBackFrom(location.pathname) && backTarget !== HOME_PATH
  const backLabel = 'Back'

  return (
    <EmployeeProvider>
      <AppConfigProvider>
        <div className="app-shell">
          <TopBar />
          <div className="shell-body">
            <Sidebar />
            <main className="main-content">
              {showBack && (
                <button
                  type="button"
                  className="page-back-btn"
                  onClick={() => navigate(backTarget)}
                  aria-label={backLabel}
                  title={backLabel}
                >
                  <AppIcon name="arrow-left" size={18} />
                </button>
              )}
              {/* is-scrolled switches on the fade under the top bar only once
                  the page has moved, so the top of an unscrolled page is never
                  dimmed. Toggled on the element directly — no re-render per
                  scroll event. */}
              <div
                className="content-scroll"
                onScroll={(e) =>
                  e.currentTarget.classList.toggle('is-scrolled', e.currentTarget.scrollTop > 2)
                }
              >
                <div className="content-wrap">
                  <Outlet />
                </div>
              </div>
            </main>
          </div>
        </div>
        <AssistantFab />
      </AppConfigProvider>
    </EmployeeProvider>
  )
}
