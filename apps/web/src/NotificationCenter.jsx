import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import Icon from "./Icon";

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateFormatter.format(date);
}

function notificationIcon(type) {
  if (type === "rent_due") return "receipt";
  if (type === "bill_due") return "receipt";
  if (type === "payment_request") return "receipt";
  if (type === "renewal_request" || type === "contract_request") return "file";
  return "bell";
}

export default function NotificationCenter() {
  const { apiRequest } = useAuth();
  const navigate = useNavigate();
  const rootRef = useRef(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const result = await apiRequest("/api/notifications");
      setNotifications(Array.isArray(result.notifications) ? result.notifications : []);
      setUnreadCount(Number(result.unreadCount) || 0);
      setError("");
    } catch (loadError) {
      setError(loadError.message || "Không tải được thông báo.");
    } finally {
      setLoading(false);
    }
  }, [apiRequest]);

  useEffect(() => {
    loadNotifications();
    const timer = window.setInterval(() => loadNotifications(true), 60_000);
    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return undefined;
    function closeOnOutsideClick(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  async function openNotification(notification) {
    if (!notification.isRead) {
      setNotifications((current) => current.map((item) => item._id === notification._id ? { ...item, isRead: true } : item));
      setUnreadCount((count) => Math.max(0, count - 1));
      try {
        await apiRequest(`/api/notifications/${notification._id}/read`, { method: "PATCH" });
      } catch (markError) {
        setError(markError.message || "Không thể cập nhật trạng thái thông báo.");
      }
    }
    setOpen(false);
    navigate(notification.href || "/owner/overview");
  }

  async function markAllRead() {
    try {
      await apiRequest("/api/notifications/read-all", { method: "POST" });
      setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
      setError("");
    } catch (markError) {
      setError(markError.message || "Không thể cập nhật trạng thái thông báo.");
    }
  }

  return (
    <div className="notification-center" ref={rootRef}>
      <button
        type="button"
        className={`notification-bell ${open ? "is-open" : ""}`}
        aria-label={unreadCount ? `Thông báo, ${unreadCount} chưa đọc` : "Thông báo"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => { setOpen((current) => !current); if (!open) loadNotifications(true); }}
      >
        <Icon name="bell" size={19} />
        {unreadCount > 0 && <span className="notification-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>}
      </button>

      {open && <section className="notification-popover" role="dialog" aria-label="Thông báo">
        <header className="notification-popover-head">
          <div><strong>Thông báo</strong><span>{unreadCount ? `${unreadCount} mục chưa đọc` : "Cập nhật mới nhất"}</span></div>
          <button type="button" className="notification-mark-all" onClick={markAllRead} disabled={!unreadCount}>Đánh dấu đã đọc</button>
        </header>
        {error && <p className="notification-error" role="status">{error}</p>}
        <div className="notification-list">
          {loading ? <div className="notification-empty"><span className="spinner" /> Đang tải thông báo…</div>
            : notifications.length === 0 ? <div className="notification-empty"><span className="notification-empty-icon"><Icon name="bell" size={18} /></span><strong>Chưa có thông báo</strong><span>Các khoản đến hạn và đề nghị hợp đồng sẽ hiện ở đây.</span></div>
              : notifications.map((notification) => <button
                type="button"
                className={`notification-item ${notification.isRead ? "is-read" : "is-unread"}`}
                key={notification._id}
                onClick={() => openNotification(notification)}
              >
                <span className={`notification-item-icon notification-icon-${notification.type}`}><Icon name={notificationIcon(notification.type)} size={16} /></span>
                <span className="notification-item-copy"><strong>{notification.title}</strong><span>{notification.message}</span><small>{notification.dueDate ? `Hạn ${formatDate(notification.dueDate)}` : `Gửi ${formatDate(notification.eventAt)}`}</small></span>
                {!notification.isRead && <i className="notification-unread-dot" aria-label="Chưa đọc" />}
              </button>)}
        </div>
        <footer className="notification-popover-footer">Tự cập nhật khi bạn đang mở trang chủ trọ</footer>
      </section>}
    </div>
  );
}
