import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { notificationsService } from "../services/notifications.service";

export default function NotificationBell() {
    const [count, setCount] = useState<number>();
    const { pathname } = useLocation();
    useEffect(() => {
        let controller: AbortController;
        const update = () => {
            controller?.abort();
            controller = new AbortController();
            const { signal } = controller;
            notificationsService.getUnreadCount(signal)
                .then(result => { if (!signal.aborted) setCount(result.totalUnread); })
                .catch(() => { if (!signal.aborted) setCount(undefined); });
        };
        update();
        window.addEventListener("messages:sync", update);
        window.addEventListener("focus", update);
        return () => {
            controller.abort();
            window.removeEventListener("messages:sync", update);
            window.removeEventListener("focus", update);
        };
    }, [pathname]);
    return (
        <Link className="admin-notification-bell" to="/dashboard/notifications"
            aria-label={count == null ? "Notificações" : "Notificações não lidas " + count}>
            <Bell size={19} aria-hidden /> {count ?? "—"}
        </Link>
    );
}
