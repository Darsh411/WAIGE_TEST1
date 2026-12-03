// Vitest global setup. Runs once before each test file.
//
// - Registers jest-dom matchers (toBeInTheDocument, etc.) for component tests.
// - Clears localStorage and all mocks between tests so token/session state never
//   leaks across cases.

import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})
