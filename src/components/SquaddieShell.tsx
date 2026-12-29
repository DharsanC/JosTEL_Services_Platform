'use client';

import { useEffect, useState } from 'react';
import { AppShell, NavItem } from '@/components/AppShell';
import { createClient } from '@/lib/supabase/client';
import { getTodayISTDateString } from '@/lib/time';
import { Profile } from '@/types/database';

export function SquaddieShell({
  profile,
  initialCheckedIn,
  initialUnread,
  children,
}: {
  profile: Profile;
  initialCheckedIn: boolean;
  initialUnread: number;
  children: React.ReactNode;
}) {
  const [isCheckedIn, setIsCheckedIn] = useState(initialCheckedIn);
  const [unreadCount, setUnreadCount] = useState(initialUnread);

  useEffect(() => {
    const supabase = createClient();
    const today = getTodayISTDateString();

    async function refreshState() {
      const [{ data: att }, { count }] = await Promise.all([
        supabase
          .from('attendance_logs')
          .select('check_in_at, check_out_at')
          .eq('squaddie_id', profile.id)
          .eq('attendance_date', today)
          .maybeSingle(),
        supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('recipient_id', profile.id)
          .eq('is_read', false),
      ]);

      setIsCheckedIn(Boolean(att?.check_in_at && !att?.check_out_at));
      if (typeof count === 'number') setUnreadCount(count);
    }

    const channel = supabase
      .channel(`squaddie-shell-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'attendance_logs',
          filter: `squaddie_id=eq.${profile.id}`,
        },
        () => {
          void refreshState();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${profile.id}`,
        },
        () => {
          void refreshState();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile.id]);

  const navItems: NavItem[] = [
    { label: 'Dashboard', href: '/squaddie', icon: 'dashboard' },
    {
      label: 'My Assigned Tasks',
      href: '/squaddie/tasks',
      icon: 'tasks',
      disabled: !isCheckedIn,
    },
    {
      label: 'Faculty Requests',
      href: '/squaddie/requests',
      icon: 'requests',
      disabled: !isCheckedIn,
    },
    {
      label: 'Notification Center',
      href: '/squaddie/notifications',
      icon: 'notifications',
      disabled: !isCheckedIn,
      badge: isCheckedIn ? unreadCount : 0,
    },
    { label: 'Profile', href: '/squaddie/profile', icon: 'profile' },
  ];

  return (
    <AppShell profile={profile} navItems={navItems}>
      {children}
    </AppShell>
  );
}
