import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initUiMode } from './hooks/useUiMode'

// DIAGNOSTIC (temporary): StrictMode double-invokes every effect in dev, which
// makes each API call fire twice. Bypassed here to confirm that is the cause.
// RESTORE the StrictMode wrapper once verified.
// Apply the stored UI choice before first paint.
initUiMode()

createRoot(document.getElementById('root')!).render(<App />)
