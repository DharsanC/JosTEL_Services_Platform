'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Bell,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  FileBarChart2,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Profile, ROLE_LABELS } from '@/types/database';

export type NavIconName =
  | 'dashboard'
  | 'users'
  | 'activities'
  | 'attendance'
  | 'reports'
  | 'profile'
  | 'tasks'
  | 'requests'
  | 'notifications'
  | 'booking'
  | 'payroll'
  | 'absences';

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconName;
  disabled?: boolean;
  badge?: number;
}

const ICONS: Record<NavIconName, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  users: Users,
  activities: Activity,
  attendance: CalendarCheck,
  reports: FileBarChart2,
  profile: UserCog,
  tasks: ClipboardList,
  requests: Inbox,
  notifications: Bell,
  booking: BookOpen,
  payroll: Wallet,
  absences: UserCheck,
};

interface AppShellProps {
  profile: Profile;
  navItems: NavItem[];
  children: React.ReactNode;
}

export function AppShell({ profile, navItems, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Track live online presence + server-verified heartbeat for Admin Dashboard counts
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel('jostel-online-users', {
      config: { presence: { key: profile.id } },
    });

    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({
          user_id: profile.id,
          username: profile.username,
          role: profile.role,
          online_at: new Date().toISOString(),
        });
      }
    });

    const sendHeartbeat = () => {
      void fetch('/api/auth/heartbeat', { method: 'POST' }).catch(() => {});
    };
    sendHeartbeat();
    const heartbeatTimer = setInterval(sendHeartbeat, 30000);

    return () => {
      clearInterval(heartbeatTimer);
      supabase.removeChannel(channel);
    };
  }, [profile.id, profile.role, profile.username]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.push('/login');
      router.refresh();
    }
  }

  function renderNavLinks(onNavigate?: () => void) {
    return (
      <nav className="flex-1 space-y-1 px-3 py-4">
        {navItems.map((item) => {
          const Icon = ICONS[item.icon];
          const isActive =
            pathname === item.href ||
            (item.href !== `/${profile.role}` && pathname.startsWith(`${item.href}/`));

          if (item.disabled) {
            return (
              <div
                key={item.href}
                title="Check in first to unlock this section"
                className="flex cursor-not-allowed items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-slate-400 opacity-60"
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                  Locked
                </span>
              </div>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#007FFF] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                    isActive
                      ? 'bg-[#F28500] text-slate-950'
                      : 'bg-[#007FFF]/10 text-[#004799]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#007FFF] text-sm font-bold text-white shadow-xs">
            JT
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-slate-900">JosTEL</div>
            <div className="text-[11px] font-medium text-[#005BB5]">
              {ROLE_LABELS[profile.role]} Portal
            </div>
          </div>
        </div>

        {renderNavLinks()}

        <div className="border-t border-slate-200 p-4">
          <div className="mb-3 rounded-lg bg-slate-50 p-3">
            <div className="truncate text-sm font-semibold text-slate-900">
              {profile.username}
            </div>
            <div className="truncate text-xs text-slate-500">
              {profile.department || ROLE_LABELS[profile.role]}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />
            <span>{loggingOut ? 'Signing out...' : 'Sign Out'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#007FFF] text-xs font-bold text-white">
                  JT
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">JosTEL</div>
                  <div className="text-[11px] font-medium text-[#005BB5]">
                    {ROLE_LABELS[profile.role]}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(() => setMobileOpen(false))}
            <div className="border-t border-slate-200 p-4">
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-4 w-4" />
                <span>{loggingOut ? 'Signing out...' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs lg:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-bold text-slate-900">JosTEL</span>
            <span className="rounded-full bg-[#007FFF]/10 px-2 py-0.5 text-xs font-semibold text-[#004799]">
              {ROLE_LABELS[profile.role]}
            </span>
          </div>
          <span className="truncate text-xs font-medium text-slate-600">
            {profile.username}
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
