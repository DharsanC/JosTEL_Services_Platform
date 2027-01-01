'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, KeyRound, Save, User } from 'lucide-react';
import { Profile, ROLE_LABELS, SERVICE_TYPES } from '@/types/database';

interface ProfileFormProps {
  initialProfile: Profile;
}

export function ProfileForm({ initialProfile }: ProfileFormProps) {
  const router = useRouter();
  const isSquaddie = initialProfile.role === 'squaddie';

  const [username, setUsername] = useState(initialProfile.username);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState(initialProfile.full_name ?? '');
  const [phone, setPhone] = useState(initialProfile.phone ?? '');
  const [department, setDepartment] = useState(initialProfile.department ?? '');
  const [bio, setBio] = useState(initialProfile.bio ?? '');
  const [preferredTools, setPreferredTools] = useState(initialProfile.preferred_tools ?? '');
  const [skills, setSkills] = useState<string[]>(initialProfile.skills ?? []);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function toggleSkill(skill: string) {
    setSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmedUsername = username.trim();
    if (trimmedUsername.length < 2) {
      setError('Username must be at least 2 characters.');
      return;
    }

    if (password && password.length < 4) {
      setError('New password must be at least 4 characters.');
      return;
    }

    if (password && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        username: trimmedUsername,
      };
      if (password) {
        payload.password = password;
      }
      if (isSquaddie) {
        payload.full_name = fullName;
        payload.phone = phone;
        payload.department = department;
        payload.bio = bio;
        payload.preferred_tools = preferredTools;
        payload.skills = skills;
      }

      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Failed to update profile.');
        return;
      }

      setPassword('');
      setConfirmPassword('');
      setSuccess('Profile updated successfully.');
      router.refresh();
    } catch {
      setError('Network error while updating profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Profile Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your {ROLE_LABELS[initialProfile.role]} account credentials
          {isSquaddie ? ', department, and service skills.' : '.'}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-6"
      >
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}
        {success && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700">
              <User className="h-4 w-4 text-[#005BB5]" />
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#007FFF] focus:outline-none focus:ring-2 focus:ring-[#007FFF]/20"
            />
            <p className="mt-1 text-xs text-slate-500">
              Unique (case-insensitive). Spaces are allowed.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Role</label>
            <input
              type="text"
              value={ROLE_LABELS[initialProfile.role]}
              disabled
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-600"
            />
          </div>
        </div>

        <div className="border-t border-slate-100 pt-6">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <KeyRound className="h-4 w-4 text-[#005BB5]" />
            Change Password (optional)
          </h2>
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                New Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Leave blank to keep current password"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#007FFF] focus:outline-none focus:ring-2 focus:ring-[#007FFF]/20"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Confirm New Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#007FFF] focus:outline-none focus:ring-2 focus:ring-[#007FFF]/20"
              />
            </div>
          </div>
        </div>

        {isSquaddie && (
          <div className="border-t border-slate-100 pt-6 space-y-6">
            <h2 className="text-sm font-semibold text-slate-900">
              Squaddie Details &amp; Service Skills
            </h2>

            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#007FFF] focus:outline-none focus:ring-2 focus:ring-[#007FFF]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  DNO (Student ID)
                </label>
                <input
                  type="text"
                  value={initialProfile.dno ?? '—'}
                  disabled
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-600"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Department
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g., Computer Science"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#007FFF] focus:outline-none focus:ring-2 focus:ring-[#007FFF]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 ..."
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#007FFF] focus:outline-none focus:ring-2 focus:ring-[#007FFF]/20"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Preferred Tools / Software
              </label>
              <input
                type="text"
                value={preferredTools}
                onChange={(e) => setPreferredTools(e.target.value)}
                placeholder="e.g., Premiere Pro / DaVinci Resolve / Blender"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#007FFF] focus:outline-none focus:ring-2 focus:ring-[#007FFF]/20"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Booking System Skills
              </label>
              <p className="mb-3 text-xs text-slate-500">
                Faculty will see you listed under every service skill selected below when you are checked in.
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {SERVICE_TYPES.map((skill) => {
                  const active = skills.includes(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => toggleSkill(skill)}
                      className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? 'border-[#007FFF] bg-[#007FFF]/10 text-[#004799]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{skill}</span>
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          active ? 'bg-[#007FFF]' : 'bg-slate-300'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Short Bio
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell faculty about your strengths..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#007FFF] focus:outline-none focus:ring-2 focus:ring-[#007FFF]/20"
              />
            </div>
          </div>
        )}

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#007FFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#005BB5] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
