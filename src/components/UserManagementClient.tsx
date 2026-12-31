'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Edit2,
  Eye,
  EyeOff,
  MoreVertical,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PaginationControls } from '@/components/PaginationControls';
import { createClient } from '@/lib/supabase/client';
import { Profile, ROLE_LABELS, SERVICE_TYPES, UserRole } from '@/types/database';

interface UserManagementClientProps {
  mode: 'admin' | 'coordinator';
  currentUserId?: string;
}

export function UserManagementClient({ mode, currentUserId }: UserManagementClientProps) {
  const isAdmin = mode === 'admin';
  const pageSize = isAdmin ? 15 : 10;

  const [users, setUsers] = useState<Profile[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Three-dot menu state
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{
    top?: number;
    bottom?: number;
    right: number;
  } | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [formUsername, setFormUsername] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formRole, setFormRole] = useState<UserRole>(isAdmin ? 'squaddie' : 'faculty');
  const [formDno, setFormDno] = useState('');
  const [formDepartment, setFormDepartment] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formSkills, setFormSkills] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null);
  const [deleteUnfinishedCount, setDeleteUnfinishedCount] = useState<number>(0);
  const [deleting, setDeleting] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });
      if (search.trim()) params.set('search', search.trim());
      if (isAdmin && roleFilter !== 'all') params.set('role', roleFilter);

      const res = await fetch(`/api/users?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load users.');
        return;
      }
      setError(null);
      setUsers(data.users ?? []);
      setTotal(data.total ?? 0);
    } catch {
      setError('Network error while loading users.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, page, pageSize, roleFilter, search]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadUsers();
    }, 0);
    const supabase = createClient();
    const channel = supabase
      .channel(`users-management-live-${mode}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        void loadUsers();
      })
      .subscribe();
    return () => {
      clearTimeout(t);
      supabase.removeChannel(channel);
    };
  }, [loadUsers, mode]);

  // Close three-dot menu on outside click or Escape
  useEffect(() => {
    if (!openMenuId) return;

    function handlePointerDown(e: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenuId(null);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId]);

  function openCreateModal() {
    setEditingUser(null);
    setFormUsername('');
    setFormPassword('');
    setShowPassword(false);
    setFormRole(isAdmin ? 'squaddie' : 'faculty');
    setFormDno('');
    setFormDepartment('');
    setFormPhone('');
    setFormSkills([]);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(u: Profile) {
    setOpenMenuId(null);
    setEditingUser(u);
    setFormUsername(u.username);
    setFormPassword('');
    setShowPassword(false);
    setFormRole(u.role);
    setFormDno(u.dno ?? '');
    setFormDepartment(u.department ?? '');
    setFormPhone(u.phone ?? '');
    setFormSkills(u.skills ?? []);
    setFormError(null);
    setModalOpen(true);
  }

  async function openDeleteConfirm(u: Profile) {
    setOpenMenuId(null);
    setDeleteUnfinishedCount(0);
    try {
      const res = await fetch(`/api/users/${u.id}`);
      if (res.ok) {
        const data = await res.json();
        setDeleteUnfinishedCount(data.unfinishedTaskCount ?? 0);
      }
    } catch {
      // Proceed with 0 if check fails
    }
    setDeleteTarget(u);
  }

  function toggleSkill(skill: string) {
    setFormSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const activeRole = editingUser ? editingUser.role : isAdmin ? formRole : 'faculty';
    const trimmedPhone = formPhone.trim();
    if (activeRole === 'squaddie' && !/^[6-9]\d{9}$/.test(trimmedPhone)) {
      setFormError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setSaving(true);

    try {
      if (editingUser) {
        const payload: Record<string, unknown> = {
          username: formUsername.trim(),
          dno: formDno.trim(),
          department: formDepartment.trim(),
        };
        if (formPassword) payload.password = formPassword;
        if (editingUser.role === 'squaddie') {
          payload.phone = trimmedPhone;
          payload.skills = formSkills;
        }

        const res = await fetch(`/api/users/${editingUser.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormError(data.error || 'Failed to update user.');
          return;
        }
      } else {
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: formUsername.trim(),
            password: formPassword,
            role: isAdmin ? formRole : 'faculty',
            dno: formRole === 'squaddie' ? formDno.trim() : undefined,
            department: formDepartment.trim(),
            phone: formRole === 'squaddie' ? trimmedPhone : undefined,
            skills: formRole === 'squaddie' ? formSkills : [],
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormError(data.error || 'Failed to create user.');
          return;
        }
      }

      setModalOpen(false);
      await loadUsers();
    } catch {
      setFormError('Network error while saving user.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/users/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to delete user.');
        setDeleteTarget(null);
        return;
      }
      setDeleteTarget(null);
      if (users.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        await loadUsers();
      }
    } finally {
      setDeleting(false);
    }
  }

  const deleteDescription = deleteTarget
    ? deleteUnfinishedCount > 0
      ? `Warning: "${deleteTarget.username}" has ${deleteUnfinishedCount} pending or unfinished ${isAdmin ? 'task' : 'request'}${deleteUnfinishedCount === 1 ? '' : 's'}. Deleting this account will cancel them, free the slot, notify the other person, remove the account from the list, and end any open session. Past task, payroll, and report records will remain.`
      : `Are you sure you want to delete "${deleteTarget.username}"? The account will be removed from the list, can no longer log in, and any open session will end. Past task, payroll, and report records will remain.`
    : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isAdmin ? 'Users Management' : 'Faculty Management'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isAdmin
              ? 'Create, edit, reset credentials, and remove Squaddie, Faculty, and Co-Ordinator accounts.'
              : 'Create, view, edit, and remove Faculty accounts.'}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#007FFF] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#005BB5]"
        >
          <Plus className="h-4 w-4" />
          <span>{isAdmin ? 'Create User' : 'Create Faculty'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by username, DNO, or department..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-[#007FFF] focus:outline-none focus:ring-2 focus:ring-[#007FFF]/20"
          />
        </div>

        {isAdmin && (
          <select
            value={roleFilter}
            onChange={(e) => {
              setPage(1);
              setRoleFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#007FFF] focus:outline-none"
          >
            <option value="all">All Categories</option>
            <option value="squaddie">Squaddie</option>
            <option value="faculty">Faculty</option>
            <option value="coordinator">Co-Ordinator</option>
          </select>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Category</th>
                {isAdmin && <th className="px-4 py-3">DNO</th>}
                <th className="px-4 py-3">Department</th>
                {isAdmin && <th className="px-4 py-3">Contact</th>}
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 4} className="px-4 py-10 text-center text-slate-500">
                    Loading accounts...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 4} className="px-4 py-10 text-center text-slate-500">
                    No matching accounts found.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = currentUserId === u.id;

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-medium text-slate-900">{u.username}</td>
                      <td className="px-4 py-3 text-slate-700">{ROLE_LABELS[u.role]}</td>
                      {isAdmin && (
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {u.dno || '—'}
                        </td>
                      )}
                      <td className="px-4 py-3 text-slate-600">{u.department || '—'}</td>
                      {isAdmin && (
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {u.role === 'squaddie' ? u.phone || '' : ''}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right">
                        <div
                          ref={openMenuId === u.id ? menuContainerRef : null}
                          className="relative inline-block text-left"
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              if (openMenuId === u.id) {
                                setOpenMenuId(null);
                                setMenuPos(null);
                                return;
                              }
                              const rect = e.currentTarget.getBoundingClientRect();
                              const spaceBelow = window.innerHeight - rect.bottom;
                              const openUp = spaceBelow < 110;
                              setMenuPos({
                                ...(openUp
                                  ? { bottom: window.innerHeight - rect.top + 4 }
                                  : { top: rect.bottom + 4 }),
                                right: Math.max(8, window.innerWidth - rect.right),
                              });
                              setOpenMenuId(u.id);
                            }}
                            aria-label={`Actions for ${u.username}`}
                            aria-expanded={openMenuId === u.id}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>

                          {openMenuId === u.id && menuPos && (
                            <div
                              style={{
                                position: 'fixed',
                                top: menuPos.top,
                                bottom: menuPos.bottom,
                                right: menuPos.right,
                              }}
                              className="z-50 w-36 rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
                              role="menu"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => openEditModal(u)}
                                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Edit2 className="h-3.5 w-3.5 text-slate-500" />
                                <span>Edit</span>
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => void openDeleteConfirm(u)}
                                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-rose-700 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationControls
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={setPage}
          itemLabel="accounts"
        />
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingUser ? `Edit ${editingUser.username}` : 'Create Account'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                  {formError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={formUsername}
                  onChange={(e) => setFormUsername(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007FFF] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {editingUser ? 'Reset Password (optional)' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required={!editingUser}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder={
                      editingUser ? 'Leave blank to keep current' : 'Minimum 4 characters'
                    }
                    className="w-full rounded-lg border border-slate-300 py-2 pr-10 pl-3 text-sm focus:border-[#007FFF] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {isAdmin && !editingUser && (
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Category
                  </label>
                  <select
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#007FFF] focus:outline-none"
                  >
                    <option value="squaddie">Squaddie</option>
                    <option value="faculty">Faculty</option>
                    <option value="coordinator">Co-Ordinator</option>
                  </select>
                </div>
              )}

              {formRole === 'squaddie' && (
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    DNO
                  </label>
                  <input
                    type="text"
                    required
                    value={formDno}
                    onChange={(e) => setFormDno(e.target.value)}
                    placeholder="e.g., 23UCS110"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007FFF] focus:outline-none"
                  />
                </div>
              )}

              {(formRole === 'squaddie' || formRole === 'faculty') && (
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Department
                  </label>
                  <input
                    type="text"
                    required
                    value={formDepartment}
                    onChange={(e) => setFormDepartment(e.target.value)}
                    placeholder="e.g., Computer Science"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007FFF] focus:outline-none"
                  />
                </div>
              )}

              {formRole === 'squaddie' && (
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Contact Number
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit Indian mobile number"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007FFF] focus:outline-none"
                  />
                </div>
              )}

              {formRole === 'squaddie' && (
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Skills
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {SERVICE_TYPES.map((skill) => {
                      const active = formSkills.includes(skill);
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => toggleSkill(skill)}
                          className={`rounded-lg border px-3 py-1.5 text-left text-xs font-medium ${
                            active
                              ? 'border-[#007FFF] bg-[#007FFF]/10 text-[#004799]'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {skill}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#007FFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#005BB5] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingUser ? 'Save Changes' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete User "${deleteTarget?.username ?? ''}"`}
        description={deleteDescription}
        confirmLabel="Delete Account"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
