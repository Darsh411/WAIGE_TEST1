import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useNavigate } from 'react-router-dom'
import BrandLogo from '../components/BrandLogo'
import './Login.css'

const resetSchema = z.object({
  userName: z
    .string()
    .trim()
    .min(1, 'User name is required')
    .max(64, 'User name is too long'),
  email: z
    .string()
    .trim()
    .min(1, 'Email is required')
    .email('Enter a valid email address'),
})

type ResetValues = z.infer<typeof resetSchema>

const ForgotPassword = () => {
  const navigate = useNavigate()
  const [sentTo, setSentTo] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { userName: '', email: '' },
  })

  const onSubmit = handleSubmit((values) => {
    console.log('forgot-password', values)
    setSentTo(values.email)
  })

  const goToSignIn = () => navigate('/login', { replace: true })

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

        {sentTo ? (
          <>
            <div className="login-head">
              <h1 className="login-title">Check your inbox.</h1>
              <p className="login-sub">
                If an account matches, we&apos;ve sent reset instructions to{' '}
                <strong>{sentTo}</strong>.
              </p>
            </div>
            <button
              type="button"
              className="login-submit"
              onClick={goToSignIn}
            >
              Back to sign in
            </button>
          </>
        ) : (
          <>
            <div className="login-head">
              <h1 className="login-title">Reset password</h1>
              <p className="login-sub">
                Enter your user name and email. We&apos;ll send a reset link if
                they match an account.
              </p>
            </div>

            <form className="login-form" onSubmit={onSubmit} noValidate>
              <label className="login-field">
                <span className="login-label">User Name</span>
                <input
                  className="login-input"
                  type="text"
                  autoComplete="username"
                  spellCheck={false}
                  autoFocus
                  aria-invalid={!!errors.userName}
                  {...register('userName')}
                />
                {errors.userName && (
                  <span className="login-field-error" role="alert">
                    {errors.userName.message}
                  </span>
                )}
              </label>

              <label className="login-field">
                <span className="login-label">Email</span>
                <input
                  className="login-input"
                  type="email"
                  autoComplete="email"
                  spellCheck={false}
                  aria-invalid={!!errors.email}
                  {...register('email')}
                />
                {errors.email && (
                  <span className="login-field-error" role="alert">
                    {errors.email.message}
                  </span>
                )}
              </label>

              <button
                type="submit"
                className="login-submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Sending…' : 'Send reset link'}
              </button>

              <button
                type="button"
                className="login-back"
                onClick={goToSignIn}
              >
                ← Back to sign in
              </button>
            </form>
          </>
        )}

        <footer className="login-foot">
          &copy; {new Date().getFullYear()} PayAzzure
        </footer>
      </main>
    </div>
  )
}

export default ForgotPassword
