import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import Sidebar from './Sidebar'

/**
 * The rail is minimised by default and expands while the cursor is over it.
 * The «/» button pins it open so it stays put while the user is actually
 * clicking through the nav — hover must never collapse a pinned rail, and
 * unpinning must not strand it open once the cursor leaves.
 */

/** Drives real navigations so route-dependent behaviour actually runs. */
function Harness() {
  const navigate = useNavigate()
  return (
    <>
      <button onClick={() => navigate('/assistant')}>go-assistant</button>
      <button onClick={() => navigate('/dashboard')}>go-dashboard</button>
      <Sidebar />
    </>
  )
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Harness />
    </MemoryRouter>,
  )

/**
 * The rail opens on hover and on nothing else — there is no pin control.
 * `expanded` drives the wrap's width, and the rail occupies real layout space,
 * so the page content is pushed across whenever it opens. `collapsed` is the
 * inverse, kept because DashboardLayout.css keys its content width off it.
 */
const wrap = () => document.querySelector('.sidebar-wrap')!
const isExpanded = () => wrap().classList.contains('expanded')
const isCollapsed = () => wrap().classList.contains('collapsed')
const rail = () => document.querySelector('.sidebar')!
const go = (where: 'assistant' | 'dashboard') =>
  fireEvent.click(screen.getByText(`go-${where}`))
const hover = () => fireEvent.mouseEnter(rail())
const unhover = () => fireEvent.mouseLeave(rail())

describe('hover-to-expand nav rail', () => {
  it('starts minimised', () => {
    renderAt('/dashboard')
    expect(isExpanded()).toBe(false)
  })

  it('expands while the cursor is over it and collapses when it leaves', () => {
    renderAt('/dashboard')

    hover()
    expect(isExpanded()).toBe(true)

    unhover()
    expect(isExpanded()).toBe(false)
  })

  /* `expanded` and `collapsed` must always disagree: the content column sizes
     against `collapsed`, so if both were ever set (or neither) the rail and
     the page beside it would size against different states. */
  it('is always exactly one of expanded or collapsed', () => {
    renderAt('/dashboard')
    expect(isExpanded()).toBe(!isCollapsed())

    hover()
    expect(isExpanded()).toBe(!isCollapsed())

    unhover()
    expect(isExpanded()).toBe(!isCollapsed())
  })

  /* Pinning holds the rail open so the menu can be worked through without
     keeping the cursor on it. */
  describe('pin control', () => {
    const pin = () => screen.getByRole('button', { name: /navigation/i })

    it('holds the rail open after the cursor leaves', () => {
      renderAt('/dashboard')

      fireEvent.click(pin())
      expect(isExpanded()).toBe(true)

      // Hover away: pinned, so it stays.
      hover()
      unhover()
      expect(isExpanded()).toBe(true)
    })

    it('returns to hover-only when unpinned', () => {
      renderAt('/dashboard')

      fireEvent.click(pin())
      fireEvent.click(pin())

      expect(isExpanded()).toBe(false)
      hover()
      expect(isExpanded()).toBe(true)
      unhover()
      expect(isExpanded()).toBe(false)
    })

    it('reports its state to assistive tech', () => {
      renderAt('/dashboard')

      expect(pin()).toHaveAttribute('aria-pressed', 'false')
      fireEvent.click(pin())
      expect(pin()).toHaveAttribute('aria-pressed', 'true')
    })

    it('remembers the choice across mounts', () => {
      const first = renderAt('/dashboard')
      fireEvent.click(pin())
      first.unmount()

      // A fresh mount reads the stored choice, so the rail comes back pinned.
      renderAt('/dashboard')
      expect(isExpanded()).toBe(true)
    })
  })

  /* The assistant behaves like every other page: the rail opens in flow, so
     the chat shifts across with it instead of being covered. */
  it('pushes the assistant across like any other page', () => {
    renderAt('/assistant')
    expect(wrap().classList.contains('overlay')).toBe(false)
    expect(isExpanded()).toBe(false)

    hover()
    expect(isExpanded()).toBe(true)
  })

  it('keeps the same rail behaviour after leaving the assistant', () => {
    renderAt('/assistant')
    go('dashboard')

    expect(wrap().classList.contains('overlay')).toBe(false)
    hover()
    expect(isExpanded()).toBe(true)
  })
})
