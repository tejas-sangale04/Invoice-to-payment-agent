import {
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth'

import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  UserPlus,
} from 'lucide-react'

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ClipboardEvent,
} from 'react'

import { Link, Navigate } from 'react-router-dom'

import { useAuth } from '@/auth/AuthProvider'
import { BrandMark } from '@/components/BrandMark'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { auth } from '@/lib/firebase'
import {
  sendSignupOTP,
  verifySignupOTP,
} from '@/lib/otp'

export function SignupPage() {
  const { user, loading: authLoading } = useAuth()

  const [step, setStep] = useState<
    'register' | 'verify' | 'success'
  >('register')

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] =
    useState('')

  const [showPassword, setShowPassword] = useState(false)

  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false)

  const [otp, setOtp] = useState<string[]>(
    Array(6).fill('')
  )

  const [challengeId, setChallengeId] = useState('')
  const [countdown, setCountdown] = useState(0)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const otpRefs = useRef<(HTMLInputElement | null)[]>([])

  // Resume an unfinished email verification
  useEffect(() => {
    if (user && !user.emailVerified) {
      setEmail(user.email ?? '')
      setStep('verify')
    }
  }, [user])

  // Resend countdown
  useEffect(() => {
    if (countdown <= 0) return

    const timer = window.setTimeout(() => {
      setCountdown((previous) => previous - 1)
    }, 1000)

    return () => window.clearTimeout(timer)
  }, [countdown])

  // Focus first OTP box
  useEffect(() => {
    if (step === 'verify' && challengeId) {
      otpRefs.current[0]?.focus()
    }
  }, [step, challengeId])

  // Send signup verification code
  async function requestOTP() {
    const currentUser = auth.currentUser

    if (!currentUser || !currentUser.email) {
      setError('Please create your account first.')
      return
    }

    setLoading(true)
    setError(null)
    setMessage(null)

    try {
      const token = await currentUser.getIdToken()

      const response = await sendSignupOTP(
        currentUser.email,
        token
      )

      setChallengeId(response.challenge_id)
      setOtp(Array(6).fill(''))
      setCountdown(60)
      setMessage('Verification code sent to your email.')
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

  // Create Firebase account
  async function handleSignup(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (!name.trim()) {
      setError('Please enter your full name.')
      return
    }

    if (password.length < 6 || password.length > 128) {
      setError('Password must contain 6 to 128 characters.')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)

    try {
      const credential =
        await createUserWithEmailAndPassword(
          auth,
          email.trim().toLowerCase(),
          password
        )

      setStep('verify')
      setPassword('')
      setConfirmPassword('')

      await updateProfile(credential.user, {
        displayName: name.trim(),
      })

      await requestOTP()

    } catch (err) {
      const code = (err as { code?: string }).code

      if (code === 'auth/email-already-in-use') {
        setError(
          'An account already exists. Please sign in to continue.'
        )
      } else if (code === 'auth/invalid-email') {
        setError('Please enter a valid email address.')
      } else if (code === 'auth/weak-password') {
        setError('Please choose a stronger password.')
      } else if (code === 'auth/operation-not-allowed') {
        setError('Email registration is currently unavailable.')
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to create account.'
        )
      }
    } finally {
      setLoading(false)
    }
  }

  // Handle OTP digits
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

    const nextOtp = [...otp]

    digits
      .slice(0, 6 - index)
      .split('')
      .forEach((digit, offset) => {
        nextOtp[index + offset] = digit
      })

    setOtp(nextOtp)
    setError(null)

    otpRefs.current[
      Math.min(index + digits.length, 5)
    ]?.focus()
  }

  // Handle OTP paste
  function handleOtpPaste(
    e: ClipboardEvent<HTMLInputElement>
  ) {
    e.preventDefault()

    const pasted = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, 6)

    if (!pasted) return

    const nextOtp = Array(6).fill('')

    pasted.split('').forEach((digit, index) => {
      nextOtp[index] = digit
    })

    setOtp(nextOtp)
    setError(null)

    otpRefs.current[
      Math.min(pasted.length, 5)
    ]?.focus()
  }

  // Verify signup OTP
  async function handleVerifyOTP(e: FormEvent) {
    e.preventDefault()
    setError(null)

    const code = otp.join('')

    if (!/^\d{6}$/.test(code)) {
      setError('Please enter a valid six-digit code.')
      return
    }

    if (!challengeId) {
      setError('Please request a verification code first.')
      return
    }

    const currentUser = auth.currentUser

    if (!currentUser) {
      setError('Your session has expired. Please sign in again.')
      return
    }

    setLoading(true)

    try {
      const token = await currentUser.getIdToken()

      await verifySignupOTP(
        challengeId,
        code,
        token
      )

      // Refresh Firebase verification status
      await currentUser.reload()

      // Refresh token to obtain updated claims
      await currentUser.getIdToken(true)

      setOtp(Array(6).fill(''))
      setChallengeId('')
      setCountdown(0)
      setMessage(null)

      // End registration session
      await signOut(auth)

      setStep('success')

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to verify your email.'
      )
    } finally {
      setLoading(false)
    }
  }

  async function cancelRegistration() {
    setLoading(true)

    try {
      await signOut(auth)

      setStep('register')
      setName('')
      setEmail('')
      setPassword('')
      setConfirmPassword('')
      setOtp(Array(6).fill(''))
      setChallengeId('')
      setCountdown(0)
      setError(null)
      setMessage(null)
    } catch {
      setError('Unable to sign out. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (authLoading) {
    return (
      <p className="p-8 text-sm text-muted-foreground">
        Loading…
      </p>
    )
  }

  if (
    user?.emailVerified &&
    step === 'register' &&
    !loading
  ) {
    return <Navigate to="/" replace />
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

        {/* STEP 1: Registration */}
        {step === 'register' && (
          <>
            <div className="mb-5 flex size-12 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <UserPlus className="size-6" />
            </div>

            <h1 className="text-2xl font-semibold">
              Create your account
            </h1>

            <p className="mt-2 text-sm text-muted-foreground">
              Get started with VeriLedger.
            </p>

            <form
              onSubmit={handleSignup}
              className="mt-8 grid gap-4"
            >
              {/* Full name */}
              <div className="grid gap-2">
                <Label htmlFor="name">Full name</Label>

                <Input
                  id="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={loading}
                  maxLength={100}
                  required
                />
              </div>

              {/* Email */}
              <div className="grid gap-2">
                <Label htmlFor="email">Email address</Label>

                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  required
                />
              </div>

              {/* Password */}
              <div className="grid gap-2">
                <Label htmlFor="password">Password</Label>

                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Minimum 6 characters"
                    value={password}
                    onChange={(e) =>
                      setPassword(e.target.value)
                    }
                    className="pr-10"
                    minLength={6}
                    maxLength={128}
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
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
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
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>

                {confirmPassword && (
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

              {error && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                >
                  {error}
                </p>
              )}

              <Button
                type="submit"
                disabled={
                  loading ||
                  password.length < 6 ||
                  password !== confirmPassword
                }
                className="w-full"
              >
                {loading && (
                  <Loader2 className="animate-spin" />
                )}

                {loading
                  ? 'Creating account…'
                  : 'Create account'}
              </Button>
            </form>

            <div className="mt-6 text-center text-sm text-muted-foreground">
              Already have an account?{' '}

              <Link
                to="/login"
                className="font-semibold text-brand hover:underline"
              >
                Sign in
              </Link>
            </div>
          </>
        )}

        {/* STEP 2: Email verification */}
        {step === 'verify' && (
          <>
            <div className="mb-5 flex size-12 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <ShieldCheck className="size-6" />
            </div>

            <h1 className="text-2xl font-semibold">
              Verify your email
            </h1>

            <p className="mt-2 text-sm text-muted-foreground">
              Enter the verification code for{' '}
              <span className="font-medium text-foreground">
                {email}
              </span>
              .
            </p>

            <form
              onSubmit={handleVerifyOTP}
              className="mt-8 grid gap-5"
            >
              <div className="grid gap-3">
                <Label id="signup-otp-label">
                  Verification code
                </Label>

                <div
                  role="group"
                  aria-labelledby="signup-otp-label"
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
                      disabled={loading || !challengeId}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) =>
                        handleOtpChange(
                          index,
                          e.target.value
                        )
                      }
                      onKeyDown={(e) => {
                        if (
                          e.key === 'Backspace' &&
                          !otp[index] &&
                          index > 0
                        ) {
                          otpRefs.current[index - 1]?.focus()
                        }
                      }}
                      onPaste={handleOtpPaste}
                      className="h-14 w-full px-0 text-center text-xl font-semibold"
                    />
                  ))}
                </div>

                <p className="text-xs text-muted-foreground">
                  The verification code expires in 5 minutes.
                </p>
              </div>

              {message && (
                <p
                  role="status"
                  className="rounded-md border border-brand/20 bg-brand/5 p-3 text-sm text-brand"
                >
                  {message}
                </p>
              )}

              {error && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                >
                  {error}
                </p>
              )}

              <Button
                type="submit"
                disabled={
                  loading ||
                  !challengeId ||
                  otp.join('').length !== 6
                }
                className="w-full"
              >
                {loading && (
                  <Loader2 className="animate-spin" />
                )}

                {loading
                  ? 'Please wait…'
                  : 'Verify email'}
              </Button>

              <div className="text-center text-sm text-muted-foreground">
                Didn't receive the code?{' '}

                <button
                  type="button"
                  disabled={countdown > 0 || loading}
                  onClick={requestOTP}
                  className="font-semibold text-brand hover:underline disabled:opacity-50"
                >
                  {countdown > 0
                    ? `Resend in ${countdown}s`
                    : challengeId
                      ? 'Resend code'
                      : 'Send code'}
                </button>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={cancelRegistration}
                className="flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
                Use a different account
              </button>
            </form>
          </>
        )}

        {/* STEP 3: Verification successful */}
        {step === 'success' && (
          <div className="text-center">
            <div className="mx-auto mb-5 flex size-16 items-center justify-center rounded-full bg-green-500/10 text-green-600">
              <CheckCircle2 className="size-8" />
            </div>

            <h1 className="text-2xl font-semibold">
              Email verified successfully
            </h1>

            <p className="mt-3 text-sm text-muted-foreground">
              Your account has been created and your email
              has been verified.
            </p>

            <p className="mt-2 text-sm text-muted-foreground">
              An administrator must authorize your account
              before you can access the workspace.
            </p>

            <Button asChild className="mt-6 w-full">
              <Link to="/login">
                Continue to sign in
              </Link>
            </Button>
          </div>
        )}
      </div>
    </main>
  )
}