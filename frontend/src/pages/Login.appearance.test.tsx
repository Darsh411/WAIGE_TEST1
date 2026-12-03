import { afterEach, describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { LoginShell } from './Login'

/**
 * Login always presents in the default look.
 *
 * The appearance choice (skin, light mode, text size, font, accent) lives on
 * <body> and is NOT cleared by signing out — so without this the login screen
 * a returning user saw was wearing whatever the last session had picked, while
 * a first-time visitor got the default. Two very different pages from the same
 * component; it was reported as a bug twice.
 *
 * The choice is suspended for as long as the shell is mounted and restored on
 * the way out, so signing back in returns the user's own theme.
 */

const renderLogin = () =>
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginShell />} />
      </Routes>
    </MemoryRouter>
  )

afterEach(() => {
  document.body.className = ''
  delete document.body.dataset.font
  delete document.body.dataset.accent
})

describe('login screen appearance', () => {
  it('strips every appearance class while it is open', () => {
    document.body.classList.add('ui-chaos', 'light', 'fs-xl')

    renderLogin()

    expect(document.body.classList.contains('ui-chaos')).toBe(false)
    expect(document.body.classList.contains('light')).toBe(false)
    expect(document.body.classList.contains('fs-xl')).toBe(false)
  })

  it('strips the font and accent attributes too', () => {
    document.body.dataset.font = 'editorial'
    document.body.dataset.accent = 'ocean'

    renderLogin()

    expect(document.body.dataset.font).toBeUndefined()
    expect(document.body.dataset.accent).toBeUndefined()
  })

  it('restores the exact choice on unmount, so signing in keeps the theme', () => {
    document.body.classList.add('ui-waige', 'fs-lg')
    document.body.dataset.accent = 'saffron'

    const { unmount } = renderLogin()
    unmount()

    expect(document.body.classList.contains('ui-waige')).toBe(true)
    expect(document.body.classList.contains('fs-lg')).toBe(true)
    expect(document.body.dataset.accent).toBe('saffron')
  })

  it('restores nothing that was not set — a fresh visitor stays default', () => {
    const { unmount } = renderLogin()
    unmount()

    expect(document.body.className).toBe('')
    expect(document.body.dataset.font).toBeUndefined()
    expect(document.body.dataset.accent).toBeUndefined()
  })

  it('leaves unrelated body classes alone', () => {
    document.body.classList.add('some-other-flag', 'ui-chaos')

    renderLogin()

    expect(document.body.classList.contains('some-other-flag')).toBe(true)
    expect(document.body.classList.contains('ui-chaos')).toBe(false)
  })
})
