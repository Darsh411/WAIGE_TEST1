import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAppConfig } from '../context/app-config-context'
import { NAV_ITEMS, filterNav, type NavNode } from '../nav/navItems'
import AppIcon from './AppIcon'
import DataState from './DataState'
import './Sidebar.css'

/** Stored alongside the other appearance settings (see TopBar's LS_KEYS). */
const PIN_KEY = 'pa.nav.pinned'

const readPinned = (): boolean => {
  try {
    return localStorage.getItem(PIN_KEY) === 'true'
  } catch {
    return false
  }
}

const containsActive = (node: NavNode, pathname: string): boolean => {
  if (node.kind === 'group') {
    return node.children.some((c) => containsActive(c, pathname))
  }
  return node.path === pathname
}

const collectOpenGroupIds = (
  nodes: NavNode[],
  pathname: string,
  acc: Set<string>
) => {
  nodes.forEach((n) => {
    if (n.kind === 'group' && containsActive(n, pathname)) {
      acc.add(n.id)
      collectOpenGroupIds(n.children, pathname, acc)
    }
  })
}

// Returns the chain of group ids from the root down to (and including) the
// target group, or null if not found. Used so opening a nested group keeps
// its ancestors expanded.
const findGroupPath = (
  nodes: NavNode[],
  id: string,
  trail: string[] = []
): string[] | null => {
  for (const n of nodes) {
    if (n.kind === 'group') {
      const next = [...trail, n.id]
      if (n.id === id) return next
      const found = findGroupPath(n.children, id, next)
      if (found) return found
    }
  }
  return null
}

interface NavLevelProps {
  nodes: NavNode[]
  depth: number
  openGroups: Set<string>
  toggleGroup: (id: string) => void
  pathname: string
  navigate: (path: string) => void
}

function NavLevel({
  nodes,
  depth,
  openGroups,
  toggleGroup,
  pathname,
  navigate,
}: NavLevelProps) {
  return (
    <>
      {nodes.map((node) =>
        node.kind === 'group' ? (
          <div key={node.id} className="nav-group">
            <button
              className={`nav-item nav-parent${containsActive(node, pathname) ? ' active' : ''}`}
              onClick={() => toggleGroup(node.id)}
            >
              <span className="nav-icon"><AppIcon name={node.icon} size={16} /></span>
              <span className="nav-label">{node.label}</span>
              <span
                className={`nav-chev${openGroups.has(node.id) ? ' open' : ''}`}
              >
                &#9654;
              </span>
            </button>
            {openGroups.has(node.id) && (
              // Wrapper exists purely so the submenu can collapse smoothly
              // when the rail minimises: it animates grid-template-rows
              // 1fr -> 0fr, which the inner .nav-children shrinks into.
              <div className="nav-children-wrap">
                <div className={`nav-children nav-children--depth-${depth + 1}`}>
                  <NavLevel
                    nodes={node.children}
                    depth={depth + 1}
                    openGroups={openGroups}
                    toggleGroup={toggleGroup}
                    pathname={pathname}
                    navigate={navigate}
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <button
            key={node.id}
            className={`nav-item nav-child${pathname === node.path ? ' active' : ''}`}
            onClick={() => navigate(node.path)}
            title={node.readOnly ? `${node.label} (view only)` : undefined}
          >
            <span className="nav-icon"><AppIcon name={node.icon} size={16} /></span>
            <span className="nav-label">{node.label}</span>
          </button>
        )
      )}
    </>
  )
}

export default function Sidebar() {
  const location = useLocation()
  const navigate = useNavigate()
  const { menu, screenAccess, menuLoading } = useAppConfig()
  /* The rail opens on hover, or stays open when pinned. Pinning is for working
     through the menu without holding the cursor over it; the choice persists
     so the rail comes back the way it was left. */
  const [hovering, setHovering] = useState(false)
  const [pinned, setPinned] = useState(readPinned)
  const expanded = pinned || hovering

  const togglePin = () =>
    setPinned((prev) => {
      const next = !prev
      try {
        localStorage.setItem(PIN_KEY, String(next))
      } catch {
        /* private browsing — the choice just will not persist */
      }
      return next
    })
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => {
    const initial = new Set<string>()
    collectOpenGroupIds(NAV_ITEMS, location.pathname, initial)
    return initial
  })

  // Only the screens this user's responsibilities allow — GET /employees/menu-list.
  // Until it resolves (or if it fails) the full menu shows.
  const navItems = useMemo(
    () => filterNav(NAV_ITEMS, screenAccess, menu.length > 0),
    [screenAccess, menu.length]
  )

  const toggleGroup = (id: string) =>
    setOpenGroups((prev) => {
      // Closing a group: drop just that group, leave its ancestors open.
      if (prev.has(id)) {
        const next = new Set(prev)
        next.delete(id)
        return next
      }
      // Opening a group: expand it plus all its ancestors, collapsing any
      // other branches at the same levels (accordion behaviour per level).
      return new Set(findGroupPath(navItems, id) ?? [id])
    })

  return (
    // `expanded` sizes the rail and therefore the content beside it. The
    // `collapsed` class is its inverse, kept because the layout rules in
    // DashboardLayout.css key off it to widen the content column.
    <div className={`sidebar-wrap${expanded ? ' expanded' : ' collapsed'}`}>
      <aside
        className="sidebar"
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
      >
        <nav className="sidebar-nav">
          <div className="rail-head">
            <span className="rail-label">Overview</span>
            {/* Only offered once the rail is open: at 60px there is no room
                beside the label, and a control that appears on hover and then
                keeps the rail open is easier to reach than to explain. */}
            <button
              type="button"
              className={`rail-pin${pinned ? ' is-pinned' : ''}`}
              onClick={togglePin}
              aria-pressed={pinned}
              /* aria-label only — no `title`, so no hover tooltip. The label
                 still names the control for assistive tech. */
              aria-label={pinned ? 'Unpin navigation' : 'Pin navigation open'}
            >
              <AppIcon name={pinned ? 'pin-off' : 'pin'} size={14} />
            </button>
          </div>
          {/* Wait for menu-list before drawing the nav — rendering the full menu
              and then removing entries the user may not open reads as a glitch. */}
          {menuLoading ? (
            <DataState
              loading
              error={null}
              compact
              loadingText={expanded ? 'Loading menu…' : ''}
            />
          ) : (
            <NavLevel
              nodes={navItems}
              depth={0}
              openGroups={openGroups}
              toggleGroup={toggleGroup}
              pathname={location.pathname}
              navigate={navigate}
            />
          )}
        </nav>
      </aside>
    </div>
  )
}
