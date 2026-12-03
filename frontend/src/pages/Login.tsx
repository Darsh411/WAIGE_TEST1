import { useEffect, useLayoutEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext,
} from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { clearSessionExpired, wasSessionExpired } from '../services/sessionExpiry'
import BrandLogo from '../components/BrandLogo'
import './Login.css'

const identitySchema = z.object({
  accessCode: z
    .string()
    .trim()
    .min(1, 'Access code is required')
    .max(32, 'Access code is too long'),
  userId: z
    .string()
    .trim()
    .min(1, 'User ID is required')
    .max(32, 'User ID is too long'),
})

const passwordSchema = z.object({
  password: z
    .string()
    .min(1, 'Password is required')
    .max(128, 'Password is too long'),
})

type IdentityValues = z.infer<typeof identitySchema>
type PasswordValues = z.infer<typeof passwordSchema>

type LoginContext = {
  identity: IdentityValues | null
  setIdentity: (values: IdentityValues) => void
}

/**
 * Everything the top bar writes onto <body>: the two skins, the text-size
 * step, and light mode. Plus the `font` and `accent` data attributes.
 *
 * Signing out clears the token, not the appearance choice, so a user who had
 * picked Chaos, or light mode, or a larger text size came back to a login
 * screen wearing all of it — while a first-time visitor saw the default. Same
 * component, two very different pages.
 */
const APPEARANCE_CLASSES = ['ui-chaos', 'ui-waige', 'fs-lg', 'fs-xl', 'light']
const APPEARANCE_ATTRS = ['font', 'accent'] as const

const LoginShell = () => {
  const [identity, setIdentity] = useState<IdentityValues | null>(null)
  const location = useLocation()
  const navigate = useNavigate()

  /* Login always presents in the default look — the one a first-time visitor
     gets — no matter what the last signed-in user had chosen. Everything is
     put back exactly as it was on unmount, so signing in again restores the
     user's own theme. */
  useLayoutEffect(() => {
    const body = document.body

    const classes = APPEARANCE_CLASSES.filter((c) => body.classList.contains(c))
    const attrs = APPEARANCE_ATTRS.map((a) => [a, body.dataset[a]] as const)

    body.classList.remove(...classes)
    for (const [name] of attrs) delete body.dataset[name]

    return () => {
      body.classList.add(...classes)
      for (const [name, value] of attrs) {
        if (value !== undefined) body.dataset[name] = value
      }
    }
  }, [])

  useLayoutEffect(() => {
    if (location.hash) {
      navigate(location.pathname + location.search, { replace: true })
    }
  }, [location.hash, location.pathname, location.search, navigate])

  // Feedback: logging out sometimes landed on the password step (which looks
  // like a different page — no access-code field, no welcome copy). Whenever
  // this shell mounts without a stored identity, bounce back to the identity
  // step so the fresh-login and post-logout paths are visually identical.
  useLayoutEffect(() => {
    if (!identity && location.pathname === '/login/password') {
      navigate('/login', { replace: true })
    }
    // Intentionally only on mount / path change; identity resets are handled
    // inline (setIdentity + navigate) rather than through this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  return (
    <div className="login">
      <div className="login-glow" aria-hidden="true">
        <span className="login-blob a" />
        <span className="login-blob b" />
      </div>

      <main className="login-card">
        <header className="login-brand">
          <BrandLogo />
        </header>

        <Outlet context={{ identity, setIdentity } satisfies LoginContext} />

        <footer className="login-foot">
          &copy; {new Date().getFullYear()} PayAzzure
        </footer>
      </main>
    </div>
  )
}

const IdentityStep = () => {
  const navigate = useNavigate()
  const { identity, setIdentity } = useOutletContext<LoginContext>()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<IdentityValues>({
    resolver: zodResolver(identitySchema),
    defaultValues: identity ?? { accessCode: '', userId: '' },
  })

  // Set when a timed-out session sent the user here; shown once.
  const [sessionExpired] = useState(wasSessionExpired)
  useEffect(clearSessionExpired, [])

  const onContinue = handleSubmit((values) => {
    setIdentity(values)
    navigate('/login/password')
  })

  return (
    <>
      <div className="login-head">
        <h1 className="login-title">Welcome back.</h1>
        <p className="login-sub">Sign in to your workspace.</p>
        {sessionExpired && (
          <p className="login-field-error" role="status">
            Your session has expired — sign in again.
          </p>
        )}
      </div>

      <form className="login-form" onSubmit={onContinue} noValidate>
        <label className="login-field">
          <span className="login-label">Access Code</span>
          <input
            className="login-input"
            type="text"
            autoComplete="organization"
            spellCheck={false}
            autoFocus
            aria-invalid={!!errors.accessCode}
            {...register('accessCode')}
          />
          {errors.accessCode && (
            <span className="login-field-error" role="alert">
              {errors.accessCode.message}
            </span>
          )}
        </label>

        <label className="login-field">
          <span className="login-label">User ID</span>
          <input
            className="login-input"
            type="text"
            autoComplete="username"
            spellCheck={false}
            aria-invalid={!!errors.userId}
            {...register('userId')}
          />
          {errors.userId && (
            <span className="login-field-error" role="alert">
              {errors.userId.message}
            </span>
          )}
        </label>

        <button type="submit" className="login-submit" disabled={isSubmitting}>
          Continue
        </button>
      </form>
    </>
  )
}

const PasswordStep = () => {
  const navigate = useNavigate()
  const { login } = useAuth()
  const { identity } = useOutletContext<LoginContext>()
  const [showPassword, setShowPassword] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '' },
  })

  if (!identity) {
    return <Navigate to="/login" replace />
  }

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null)
    try {
      await login({
        access_code: identity.accessCode,
        username: identity.userId,
        password: values.password,
      })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      const status = isAxiosError(err) ? err.response?.status : undefined
      setSubmitError(
        status === 401
          ? 'Invalid access code, user ID, or password.'
          : 'Unable to sign in. Please try again.'
      )
    }
  })

  return (
    <>
      <div className="login-head">
        <h1 className="login-title">Enter password</h1>
      </div>

      <form className="login-form" onSubmit={onSubmit} noValidate>
        <label className="login-field">
          <span className="login-label">Password</span>
          <div className="login-pw">
            <input
              className="login-input"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              autoFocus
              aria-invalid={!!errors.password}
              {...register('password')}
            />
            <button
              type="button"
              className="login-pw-toggle"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          {errors.password && (
            <span className="login-field-error" role="alert">
              {errors.password.message}
            </span>
          )}
        </label>

        {submitError && (
          <span className="login-field-error" role="alert">
            {submitError}
          </span>
        )}

        <button type="submit" className="login-submit" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </button>

        <button
          type="button"
          className="login-forgot"
          onClick={() => navigate('/forgot-password')}
        >
          Forgot password?
        </button>
      </form>
    </>
  )
}

export { LoginShell, IdentityStep, PasswordStep }
export default LoginShell
