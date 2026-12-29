'use client';

import { useEffect, useState } from 'react';
import { AppShell, NavItem } from '@/components/AppShell';
import { createClient } from '@/lib/supabase/client';
import { Profile } from '@/types/database';

export function FacultyShell({
  profile,
  initialUnread,
  children,
}: {
  profile: Profile;
  initialUnread: number;
  children: React.ReactNode;
}) {
  const [unreadCount, setUnreadCount] = useState(initialUnread);

  useEffect(() => {
    const supabase = createClient();

    async function refreshUnread() {
      const { count } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', profile.id)
        .eq('is_read', false);
      if (typeof count === 'number') {
        setUnreadCount(count);
      }
    }

    const channel = supabase
      .channel(`faculty-notif-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${profile.id}`,
        },
        () => {
          void refreshUnread();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile.id]);

  const navItems: NavItem[] = [
    { label: 'Booking System', href: '/faculty', icon: 'booking' },
    { label: 'My Requests', href: '/faculty/requests', icon: 'requests' },
    {
      label: 'Notifications',
      href: '/faculty/notifications',
      icon: 'notifications',
      badge: unreadCount,
    },
    { label: 'Profile', href: '/faculty/profile', icon: 'profile' },
  ];

  return (
    <AppShell profile={profile} navItems={navItems}>
      {children}
    </AppShell>
  );
}
