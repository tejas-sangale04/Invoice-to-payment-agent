const API_URL = (
  import.meta.env.VITE_API_URL ?? ''
).replace(/\/$/, '')

interface SendOTPResponse {
  message: string
  challenge_id: string
}

interface ResetPasswordResponse {
  message: string
}

interface VerifySignupResponse {
  message: string
}

async function post<T>(
  endpoint: string,
  body: object,
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    throw new Error(
      typeof data?.detail === 'string'
        ? data.detail
        : data?.error?.message ||
          'Something went wrong. Please try again.'
    )
  }

  return data as T
}

// Forgot password
export function sendOTP(email: string) {
  return post<SendOTPResponse>('/otp/send', {
    email,
    purpose: 'forgot-password',
  })
}

// Reset password
export function resetPassword(
  email: string,
  challengeId: string,
  otp: string,
  newPassword: string
) {
  return post<ResetPasswordResponse>(
    '/otp/reset-password',
    {
      email,
      challenge_id: challengeId,
      otp,
      new_password: newPassword,
    }
  )
}

// Send signup OTP
export function sendSignupOTP(
  email: string,
  token: string
) {
  return post<SendOTPResponse>(
    '/otp/send',
    {
      email,
      purpose: 'signup',
    },
    token
  )
}

// Verify signup OTP
export function verifySignupOTP(
  challengeId: string,
  otp: string,
  token: string
) {
  return post<VerifySignupResponse>(
    '/otp/verify-signup',
    {
      challenge_id: challengeId,
      otp,
    },
    token
  )
}