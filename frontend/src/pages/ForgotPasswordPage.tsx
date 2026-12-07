import {
  ArrowLeft,
  Mail,
  ShieldCheck,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  X,
} from 'lucide-react'

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ClipboardEvent,
} from 'react'

import { Link } from 'react-router-dom'

import { BrandMark } from '@/components/BrandMark'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { sendOTP, resetPassword } from '@/lib/otp'

export function ForgotPasswordPage() {
  const [step, setStep] = useState<
    'email' | 'reset' | 'success'
  >('email')

  const [email, setEmail] = useState('')
  const [challengeId, setChallengeId] = useState('')

  const [otp, setOtp] = useState<string[]>(
    Array(6).fill('')
  )

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false)

  const [showPasswordModal, setShowPasswordModal] =
    useState(false)

  const otpRefs = useRef<(HTMLInputElement | null)[]>([])
  const dialogRef = useRef<HTMLDialogElement>(null)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [countdown, setCountdown] = useState(0)

  // Resend OTP countdown
  useEffect(() => {
    if (countdown <= 0) return

    const timer = window.setTimeout(() => {
      setCountdown((previous) => previous - 1)
    }, 1000)

    return () => window.clearTimeout(timer)
  }, [countdown])

  // Open and close password modal
  useEffect(() => {
    const dialog = dialogRef.current

    if (!dialog) return

    if (showPasswordModal && !dialog.open) {
      dialog.showModal()
    } else if (!showPasswordModal && dialog.open) {
      dialog.close()
    }
  }, [showPasswordModal])

  // Focus the first OTP box
  useEffect(() => {
    if (step === 'reset') {
      otpRefs.current[0]?.focus()
    }
  }, [step, challengeId])

  // Send OTP
  async function requestOTP() {
    setError(null)
    setMessage(null)
    setLoading(true)

    try {
      const response = await sendOTP(
        email.trim().toLowerCase()
      )

      setChallengeId(response.challenge_id)
      setOtp(Array(6).fill(''))
      setStep('reset')
      setCountdown(60)
      setMessage(response.message)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to send verification code.'
      )
    } finally {
      setLoading(false)
    }
  }

  async function handleSendOTP(e: FormEvent) {
    e.preventDefault()
    await requestOTP()
  }

  // Handle OTP input
  function handleOtpChange(index: number, value: string) {
    const digits = value.replace(/\D/g, '')

    if (!digits) {
      setOtp((previous) =>
        previous.map((digit, i) =>
          i === index ? '' : digit
        )
      )
      return
    }

    const newOtp = [...otp]

    digits
      .slice(0, 6 - index)
      .split('')
      .forEach((digit, offset) => {
        newOtp[index + offset] = digit
      })

    setOtp(newOtp)
    setError(null)

    const nextIndex = Math.min(
      index + digits.length,
      5
    )

    otpRefs.current[nextIndex]?.focus()
  }

  // Handle OTP backspace
  function handleOtpBackspace(index: number) {
    if (!otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus()
    }
  }

  // Handle OTP paste
  function handleOtpPaste(e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault()

    const pasted = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, 6)

    if (!pasted) return

    const newOtp = Array(6).fill('')

    pasted.split('').forEach((digit, index) => {
      newOtp[index] = digit
    })

    setOtp(newOtp)
    setError(null)

    otpRefs.current[Math.min(pasted.length, 5)]?.focus()
  }

  // Validate OTP format and open password modal
  function handleContinue(e: FormEvent) {
    e.preventDefault()
    setError(null)

    const verificationCode = otp.join('')

    if (!/^\d{6}$/.test(verificationCode)) {
      setError(
        'Please enter a valid six-digit verification code.'
      )
      return
    }

    setShowPasswordModal(true)
  }

  // Close password modal
  function closePasswordModal() {
    if (loading) return

    setShowPasswordModal(false)
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setShowConfirmPassword(false)
    setError(null)
  }

  // Verify OTP and reset password
  async function handleResetPassword(e: FormEvent) {
    e.preventDefault()

    setError(null)

    const verificationCode = otp.join('')

    if (!/^\d{6}$/.test(verificationCode)) {
      setError('Please enter a valid verification code.')
      return
    }

    if (password.length < 6 || password.length > 128) {
      setError(
        'Password must contain 6 to 128 characters.'
      )
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)

    try {
      await resetPassword(
        email.trim().toLowerCase(),
        challengeId,
        verificationCode,
        password
      )

      setShowPasswordModal(false)
      setPassword('')
      setConfirmPassword('')
      setOtp(Array(6).fill(''))
      setChallengeId('')
      setMessage(null)
      setCountdown(0)
      setStep('success')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reset password.'
      )
    } finally {
      setLoading(false)
    }
  }

  // Change email address
  function changeEmail() {
    setStep('email')
    setOtp(Array(6).fill(''))
    setChallengeId('')
    setPassword('')
    setConfirmPassword('')
    setShowPasswordModal(false)
    setShowPassword(false)
    setShowConfirmPassword(false)
    setError(null)
    setMessage(null)
    setCountdown(0)
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-background p-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-background p-8 shadow-sm">

        {/* Branding */}
        <div className="mb-8 flex items-center justify-center gap-3">
          <BrandMark />

          <span className="text-lg font-semibold">
            VeriLedger
          </span>
        </div>

        {/* STEP 1: Enter email */}
        {step === 'email' && (
          <>
            <div className="mb-5 flex size-12 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <Mail className="size-6" />
            </div>

            <h1 className="text-2xl font-semibold">
              Forgot password?
            </h1>

            <p className="mt-2 text-sm text-muted-foreground">
              Enter your registered email address to receive
              a verification code.
            </p>

            <form
              onSubmit={handleSendOTP}
              className="mt-8 grid gap-4"
            >
              <div className="grid gap-2">
                <Label htmlFor="email">
                  Email address
                </Label>

                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  required
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                >
                  {error}
                </p>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="w-full"
              >
                {loading && (
                  <Loader2 className="animate-spin" />
                )}

                {loading
                  ? 'Sending code…'
                  : 'Send verification code'}
              </Button>
            </form>
          </>
        )}

        {/* STEP 2: Enter OTP */}
        {step === 'reset' && (
          <>
            <div className="mb-5 flex size-12 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <ShieldCheck className="size-6" />
            </div>

            <h1 className="text-2xl font-semibold">
              Enter verification code
            </h1>

            <p className="mt-2 text-sm text-muted-foreground">
              Enter the six-digit verification code requested
              for{' '}
              <span className="font-medium text-foreground">
                {email}
              </span>
              .
            </p>

            <button
              type="button"
              onClick={changeEmail}
              disabled={loading}
              className="mt-1 text-sm font-medium text-brand hover:underline"
            >
              Change email address
            </button>

            <form
              onSubmit={handleContinue}
              className="mt-8 grid gap-5"
            >
              {/* Six individual OTP boxes */}
              <div className="grid gap-3">
                <Label id="otp-label">
                  Verification code
                </Label>

                <div
                  role="group"
                  aria-labelledby="otp-label"
                  className="grid grid-cols-6 gap-2"
                >
                  {otp.map((digit, index) => (
                    <Input
                      key={index}
                      ref={(element) => {
                        otpRefs.current[index] = element
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={
                        index === 0
                          ? 'one-time-code'
                          : 'off'
                      }
                      aria-label={`Verification digit ${index + 1}`}
                      maxLength={index === 0 ? 6 : 1}
                      placeholder="0"
                      value={digit}
                      disabled={loading}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) =>
                        handleOtpChange(
                          index,
                          e.target.value
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Backspace') {
                          handleOtpBackspace(index)
                        }

                        if (e.key === 'ArrowLeft' && index > 0) {
                          otpRefs.current[index - 1]?.focus()
                        }

                        if (e.key === 'ArrowRight' && index < 5) {
                          otpRefs.current[index + 1]?.focus()
                        }
                      }}
                      onPaste={handleOtpPaste}
                      className="h-14 w-full rounded-lg px-0 text-center text-xl font-semibold focus-visible:ring-brand"
                    />
                  ))}
                </div>

                <p className="text-xs text-muted-foreground">
                  The verification code expires in 5 minutes.
                </p>
              </div>

              {/* OTP request message */}
              {message && (
                <p
                  role="status"
                  className="rounded-md border border-brand/20 bg-brand/5 px-3 py-2 text-sm text-brand"
                >
                  {message}
                </p>
              )}

              {/* Error message */}
              {error && !showPasswordModal && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                >
                  {error}
                </p>
              )}

              {/* Continue button */}
              <Button
                type="submit"
                disabled={
                  loading || otp.join('').length !== 6
                }
                className="w-full"
              >
                Continue
              </Button>

              {/* Resend OTP */}
              <div className="text-center text-sm text-muted-foreground">
                Didn't receive the code?{' '}

                <button
                  type="button"
                  disabled={countdown > 0 || loading}
                  onClick={requestOTP}
                  className="font-medium text-brand hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading
                    ? 'Sending…'
                    : countdown > 0
                      ? `Resend in ${countdown}s`
                      : 'Resend code'}
                </button>
              </div>
            </form>
          </>
        )}

        {/* STEP 3: Password reset successful */}
        {step === 'success' && (
          <div className="text-center">
            <div className="mx-auto mb-5 flex size-16 items-center justify-center rounded-full bg-green-500/10 text-green-600">
              <CheckCircle2 className="size-8" />
            </div>

            <h1 className="text-2xl font-semibold">
              Password reset successful
            </h1>

            <p className="mt-3 text-sm text-muted-foreground">
              Your password has been updated successfully.
              You can now sign in using your new password.
            </p>

            <Button asChild className="mt-6 w-full">
              <Link to="/login">
                Sign in
              </Link>
            </Button>
          </div>
        )}

        {/* Back to login */}
        {step !== 'success' && (
          <Link
            to="/login"
            className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />

            Back to sign in
          </Link>
        )}
      </div>

      {/* PASSWORD RESET MODAL */}
      <dialog
        ref={dialogRef}
        aria-labelledby="password-modal-title"
        onCancel={(e) => {
          e.preventDefault()
          closePasswordModal()
        }}
        className="fixed inset-0 m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl border bg-background p-6 text-foreground shadow-2xl backdrop:bg-black/50"
      >
        {/* Close modal button */}
        <button
          type="button"
          aria-label="Close dialog"
          onClick={closePasswordModal}
          disabled={loading}
          className="absolute right-4 top-4 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-5" />
        </button>

        {/* Modal icon */}
        <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <ShieldCheck className="size-6" />
        </div>

        {/* Modal heading */}
        <h2
          id="password-modal-title"
          className="text-xl font-semibold"
        >
          Create new password
        </h2>

        <p className="mt-2 text-sm text-muted-foreground">
          Enter and confirm your new password to secure
          your account.
        </p>

        <form
          onSubmit={handleResetPassword}
          className="mt-6 grid gap-4"
        >
          {/* New password */}
          <div className="grid gap-2">
            <Label htmlFor="new-password">
              New password
            </Label>

            <div className="relative">
              <Input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Minimum 6 characters"
                minLength={6}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-10"
                disabled={loading}
                required
              />

              <button
                type="button"
                aria-label={
                  showPassword
                    ? 'Hide password'
                    : 'Show password'
                }
                onClick={() =>
                  setShowPassword((previous) => !previous)
                }
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>

            <p className="text-xs text-muted-foreground">
              Password must contain at least 6 characters.
            </p>
          </div>

          {/* Confirm password */}
          <div className="grid gap-2">
            <Label htmlFor="confirm-password">
              Confirm password
            </Label>

            <div className="relative">
              <Input
                id="confirm-password"
                type={
                  showConfirmPassword
                    ? 'text'
                    : 'password'
                }
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) =>
                  setConfirmPassword(e.target.value)
                }
                className="pr-10"
                disabled={loading}
                required
              />

              <button
                type="button"
                aria-label={
                  showConfirmPassword
                    ? 'Hide confirm password'
                    : 'Show confirm password'
                }
                onClick={() =>
                  setShowConfirmPassword(
                    (previous) => !previous
                  )
                }
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                {showConfirmPassword ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>

            {/* Live password matching */}
            {confirmPassword.length > 0 && (
              <p
                className={`text-xs ${
                  password === confirmPassword
                    ? 'text-green-600'
                    : 'text-destructive'
                }`}
              >
                {password === confirmPassword
                  ? 'Passwords match.'
                  : 'Passwords do not match.'}
              </p>
            )}
          </div>

          {/* Modal error */}
          {error && showPasswordModal && (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}

          {/* Reset password button */}
          <Button
            type="submit"
            disabled={
              loading ||
              password.length < 6 ||
              password !== confirmPassword
            }
            className="mt-2 w-full"
          >
            {loading && (
              <Loader2 className="animate-spin" />
            )}

            {loading
              ? 'Resetting password…'
              : 'Reset password'}
          </Button>

          {/* Cancel button */}
          <Button
            type="button"
            variant="outline"
            onClick={closePasswordModal}
            disabled={loading}
            className="w-full"
          >
            Cancel
          </Button>
        </form>
      </dialog>
    </main>
  )
}