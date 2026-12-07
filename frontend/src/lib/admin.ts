import { auth } from "@/lib/firebase";

const API_URL = import.meta.env.VITE_API_URL;

export type UserRole = "staff" | "manager" | "admin";

export interface AdminUser {
  uid: string;
  email: string | null;
  name: string;
  role: UserRole | null;
  email_verified: boolean;
  disabled: boolean;
  created_at: number | null;
  last_login: number | null;
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Authentication required");
  }

  const token = await user.getIdToken();

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => null);

    throw new Error(
      error?.detail || "Request failed"
    );
  }

  return response.json();
}

export async function getUsers() {
  return request<{ users: AdminUser[] }>("/admin/users");
}

export async function assignRole(
  uid: string,
  role: "staff" | "manager"
) {
  return request<{ message: string; user: AdminUser }>(
    `/admin/users/${uid}/role`,
    {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }
  );
}

export async function updateUserStatus(
  uid: string,
  disabled: boolean
) {
  return request<{ message: string; user: AdminUser }>(
    `/admin/users/${uid}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ disabled }),
    }
  );
}