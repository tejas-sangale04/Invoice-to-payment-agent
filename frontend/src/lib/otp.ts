const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

interface SendOTPResponse {
  message: string
  challenge_id: string
}

interface ResetPasswordResponse {
  message: string
}

async function post<T>(endpoint: string, body: object): Promise<T> {
  const response = await fetch(`${API_URL}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  const data = await response.json()

  if (!response.ok) {
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail
        : data.error?.message || 'Something went wrong. Please try again.'
    )
  }

  return data as T
}

export function sendOTP(email: string) {
  return post<SendOTPResponse>('/otp/send', {
    email,
    purpose: 'forgot-password',
  })
}

export function resetPassword(
  email: string,
  challengeId: string,
  otp: string,
  newPassword: string
) {
  return post<ResetPasswordResponse>('/otp/reset-password', {
    email,
    challenge_id: challengeId,
    otp,
    new_password: newPassword,
  })
}