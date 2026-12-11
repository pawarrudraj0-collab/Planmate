import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Bell, CheckCheck, Flag } from 'lucide-react';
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
      type === 'plan_updated' ||
      type === 'plan_flagged'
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
        className="relative flex h-11 w-11 items-center justify-center rounded-[6px] border-2 border-[#111111] bg-[#FFFFFF] text-[#111111] shadow-[2px_2px_0px_#111111] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5 md:h-9 md:w-9"
      >
        <Bell className="h-4 w-4" strokeWidth={2} />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#111111] bg-[#D9452B] px-1 font-mono text-[10px] font-bold text-[#FFFFFF]">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Notifications drawer"
          className="fixed left-3 right-3 top-[4.5rem] z-50 overflow-hidden rounded-[8px] border-2 border-[#111111] bg-[#FFFFFF] shadow-[6px_6px_0px_#111111] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between border-b-2 border-[#111111] bg-[#FFE58F] px-4 py-3">
            <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-[#111111]">
              Notifications
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="inline-flex min-h-[32px] items-center gap-1 text-xs font-bold text-[#153E35] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" strokeWidth={2.25} />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[72dvh] divide-y-2 divide-[#111111] overflow-y-auto overscroll-contain sm:max-h-80">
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
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111111]">
                      {item.type === 'plan_flagged' && (
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded-[3px] border border-[#111111] bg-[#FFE58F]">
                          <Flag className="h-2.5 w-2.5 text-[#D9452B]" strokeWidth={2.5} />
                        </span>
                      )}
                      {item.title}
                    </span>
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
