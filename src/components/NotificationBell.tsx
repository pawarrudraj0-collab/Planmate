import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
  syncUpcomingPlanReminders,
} from '../services/notificationsService';
import type { Notification } from '../types/planmate';

function extractPlanIdFromLink(link: string | null): string | null {
  if (!link) return null;
  const match = link.match(/\/plans\/([^/?#]+)/);
  return match?.[1] ?? null;
}

function appendNotifParam(url: string, notifId: string): string {
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}notif=${encodeURIComponent(notifId)}`;
}

function resolveNotificationTarget(item: Notification): string | null {
  const planId = item.plan_id ?? extractPlanIdFromLink(item.link);
  const type = item.type;

  if (type === 'join_request') {
    if (planId) {
      return `/dashboard?tab=inbox&plan=${encodeURIComponent(planId)}&focus=request&notif=${encodeURIComponent(item.id)}`;
    }
    return `/dashboard?tab=inbox&notif=${encodeURIComponent(item.id)}`;
  }

  if (planId) {
    if (type === 'request_approved' || type === 'confirmed' || type === 'payment_confirmed') {
      return `/plans/${planId}?focus=status&notif=${encodeURIComponent(item.id)}`;
    }
    if (type === 'approved_pending_payment') {
      return `/plans/${planId}?focus=payment&notif=${encodeURIComponent(item.id)}`;
    }
    if (
      type === 'request_pending' ||
      type === 'request_declined' ||
      type === 'plan_cancelled' ||
      type === 'plan_updated'
    ) {
      return `/plans/${planId}?focus=status&notif=${encodeURIComponent(item.id)}`;
    }
    if (type === 'host_new_attendee') {
      return `/plans/${planId}?focus=attendees&notif=${encodeURIComponent(item.id)}`;
    }
    if (
      type === 'discussion' ||
      type === 'announcement' ||
      type === 'plan_message' ||
      type === 'host_announcement'
    ) {
      return `/plans/${planId}?focus=discussion&notif=${encodeURIComponent(item.id)}`;
    }
    return `/plans/${planId}?focus=status&notif=${encodeURIComponent(item.id)}`;
  }

  if (item.link) {
    return appendNotifParam(item.link, item.id);
  }

  return null;
}

export function NotificationBell() {
  const navigate = useNavigate();
  const { user, isConfigured } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const shouldShow = Boolean(user || !isConfigured);
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!shouldShow) return;
    let active = true;

    syncUpcomingPlanReminders(userId).then(() => {
      fetchNotifications(userId).then((res) => {
        if (active) setItems(res);
      });
    });

    const unsubscribe = subscribeToNotifications(userId, (latest) => {
      if (active) setItems(latest);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [shouldShow, userId]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  if (!shouldShow) return null;

  const unreadCount = items.filter((item) => !item.is_read).length;

  const handleItemClick = async (item: Notification) => {
    if (!item.is_read) {
      await markNotificationRead(item.id);
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
    }
    setOpen(false);
    const targetUrl = resolveNotificationTarget(item);
    if (targetUrl) {
      navigate(targetUrl);
    }
  };

  const handleMarkAll = async () => {
    await markAllNotificationsRead(userId);
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-ink-muted transition-colors hover:border-ink/30 hover:text-ink"
      >
        <Bell className="h-4 w-4" strokeWidth={1.75} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] font-semibold text-white">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Notifications drawer"
          className="absolute right-0 z-50 mt-2 w-80 sm:w-96 overflow-hidden rounded-2xl border border-border bg-card shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-border bg-surface/60 px-4 py-3">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
              Notifications
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-border overflow-y-auto">
            {items.length === 0 ? (
              <p className="p-6 text-center text-xs text-ink-muted">
                No notifications yet.
              </p>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className={`group block w-full px-4 py-3 text-left transition-colors hover:bg-[#FFE58F]/60 ${
                    item.is_read ? 'opacity-80' : 'bg-[#FFE58F]/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#111111]">{item.title}</span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {!item.is_read && (
                        <span className="h-2 w-2 rounded-full bg-[#D9452B]" />
                      )}
                      <ArrowRight
                        className="h-3.5 w-3.5 text-[#111111] transition-transform duration-150 group-hover:translate-x-0.5"
                        strokeWidth={2.25}
                      />
                    </div>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#3F3B37]">{item.body}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
