import type { ReactNode } from 'react'

import {
  Navigate,
  useLocation,
} from 'react-router-dom'

import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import type { Role } from '@/lib/api'
import { hasRole } from '@/lib/roles'

export function RequireAuth({
  children,
  minimum,
}: {
  children: ReactNode
  minimum?: Role
}) {
  const {
    user,
    role,
    loading,
    signOut,
  } = useAuth()

  const location = useLocation()

  if (loading) {
    return <div>Loading authentication...</div>
  }

  // User must be authenticated
  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname }}
      />
    )
  }

  // User must verify their email
  if (!user.emailVerified) {
    return <Navigate to="/signup" replace />
  }

  // User must have an authorized role
  if (
    !role ||
    !['staff', 'manager', 'admin'].includes(role)
  ) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-background p-6">
        <div className="w-full max-w-sm text-center">

          <h1 className="text-2xl font-semibold">
            Account pending authorization
          </h1>

          <p className="mt-3 text-sm text-muted-foreground">
            Your email has been verified successfully.
            Please contact your administrator to obtain
            access to the workspace.
          </p>

          <Button
            className="mt-6 w-full"
            onClick={() => {
              void signOut()
            }}
          >
            Sign out
          </Button>

        </div>
      </main>
    )
  }

  // Check required role
  if (minimum && !hasRole(role, minimum)) {
    return (
      <p className="p-8 text-sm">
        You don't have access to this page.
      </p>
    )
  }

  return <>{children}</>
}