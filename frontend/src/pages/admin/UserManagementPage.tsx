import { useState } from "react";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";

import {
  getUsers,
  assignRole,
  updateUserStatus,
} from "@/lib/admin";

export default function UserManagementPage() {
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-users"],
    queryFn: getUsers,
  });

  const users = data?.users ?? [];

  const roleMutation = useMutation({
    mutationFn: ({
      uid,
      role,
    }: {
      uid: string;
      role: "staff" | "manager";
    }) => assignRole(uid, role),

    onSuccess: () => {
      toast.success("User role updated successfully");

      queryClient.invalidateQueries({
        queryKey: ["admin-users"],
      });
    },

    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({
      uid,
      disabled,
    }: {
      uid: string;
      disabled: boolean;
    }) => updateUserStatus(uid, disabled),

    onSuccess: () => {
      toast.success("Account status updated");

      queryClient.invalidateQueries({
        queryKey: ["admin-users"],
      });
    },

    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const pendingUsers = users.filter(
    (user) =>
      !user.role &&
      user.email_verified &&
      !user.disabled
  );

  const activeUsers = users.filter(
    (user) =>
      user.role &&
      user.email_verified &&
      !user.disabled
  );

  const filteredUsers = users.filter((user) => {
    const matchesSearch =
      `${user.name} ${user.email ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase());

    const matchesFilter =
      filter === "all" ||
      (filter === "pending" &&
        !user.role &&
        user.email_verified &&
        !user.disabled) ||
      (filter === "active" &&
        !!user.role &&
        user.email_verified &&
        !user.disabled) ||
      (filter === "disabled" && user.disabled);

    return matchesSearch && matchesFilter;
  });

  const isUpdating =
    roleMutation.isPending || statusMutation.isPending;

  if (isLoading) {
    return <div className="p-6">Loading users...</div>;
  }

  if (error) {
    return (
      <div className="p-6 text-red-600">
        {error.message}
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">
          User management
        </h1>

        <p className="mt-1 text-sm text-gray-500">
          Manage workspace access and user permissions.
        </p>
      </div>

      {/* Statistics */}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-gray-500">
            Total users
          </p>

          <h2 className="mt-2 text-3xl font-semibold">
            {users.length}
          </h2>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-gray-500">
            Pending authorization
          </p>

          <h2 className="mt-2 text-3xl font-semibold text-amber-600">
            {pendingUsers.length}
          </h2>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-gray-500">
            Active users
          </p>

          <h2 className="mt-2 text-3xl font-semibold text-teal-700">
            {activeUsers.length}
          </h2>
        </div>
      </div>

      {/* Search and filters */}

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          placeholder="Search users..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="rounded-lg border px-4 py-2"
        />

        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="rounded-lg border bg-white px-4 py-2"
        >
          <option value="all">All users</option>
          <option value="pending">Pending</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
      </div>

      {/* Users table */}

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-gray-50">
            <tr>
              <th className="p-4">User</th>
              <th className="p-4">Verification</th>
              <th className="p-4">Role</th>
              <th className="p-4">Status</th>
              <th className="p-4">Actions</th>
            </tr>
          </thead>

          <tbody>
            {filteredUsers.map((user) => (
              <tr key={user.uid} className="border-b">
                <td className="p-4">
                  <p className="font-medium">
                    {user.name || "Unnamed user"}
                  </p>

                  <p className="text-gray-500">
                    {user.email || "No email"}
                  </p>
                </td>

                <td className="p-4">
                  {user.email_verified ? (
                    <span className="text-green-700">
                      Verified
                    </span>
                  ) : (
                    <span className="text-amber-600">
                      Unverified
                    </span>
                  )}
                </td>

                <td className="p-4">
                  {user.role === "admin" ? (
                    <span className="font-medium">
                      Admin
                    </span>
                  ) : (
                    <select
                      value={user.role || ""}
                      disabled={
                        !user.email_verified ||
                        user.disabled ||
                        isUpdating
                      }
                      onChange={(e) => {
                        const role = e.target.value;

                        if (
                          role !== "staff" &&
                          role !== "manager"
                        ) {
                          return;
                        }

                        if (
                          window.confirm(
                            `Assign ${role} role to ${user.email}?`
                          )
                        ) {
                          roleMutation.mutate({
                            uid: user.uid,
                            role,
                          });
                        }
                      }}
                      className="rounded-md border px-3 py-2"
                    >
                      <option value="" disabled>
                        Unassigned
                      </option>

                      <option value="staff">
                        Staff
                      </option>

                      <option value="manager">
                        Manager
                      </option>
                    </select>
                  )}
                </td>

                <td className="p-4">
                  {user.disabled ? (
                    <span className="text-red-600">
                      Disabled
                    </span>
                  ) : !user.email_verified ? (
                    <span className="text-amber-600">
                      Unverified
                    </span>
                  ) : !user.role ? (
                    <span className="text-amber-600">
                      Pending
                    </span>
                  ) : (
                    <span className="text-green-700">
                      Active
                    </span>
                  )}
                </td>

                <td className="p-4">
                  {user.role !== "admin" && (
                    <button
                      disabled={isUpdating}
                      onClick={() => {
                        const action = user.disabled
                          ? "Enable"
                          : "Disable";

                        if (
                          window.confirm(
                            `${action} account ${user.email}?`
                          )
                        ) {
                          statusMutation.mutate({
                            uid: user.uid,
                            disabled: !user.disabled,
                          });
                        }
                      }}
                      className={`rounded-md border px-3 py-2 ${
                        user.disabled
                          ? "text-green-700"
                          : "text-red-600"
                      }`}
                    >
                      {user.disabled
                        ? "Enable"
                        : "Disable"}
                    </button>
                  )}
                </td>
              </tr>
            ))}

            {filteredUsers.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="p-8 text-center text-gray-500"
                >
                  No users found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}