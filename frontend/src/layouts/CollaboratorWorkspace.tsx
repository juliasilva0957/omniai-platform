import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Outlet } from "react-router-dom";
import { Bell, RefreshCw } from "lucide-react";
import { dashboardService } from "../services/dashboard.service";
import { WorkspaceContext, type WorkspaceData } from "./workspace";
import "../pages/Dashboard/components/UserDashboard.css";

export default function CollaboratorWorkspace() {
    const [data, setData] = useState<WorkspaceData>();
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState("");
    const active = useRef(false);
    const locked = useRef(false);

    const refresh = useCallback(async () => {
        if (locked.current || !active.current) return;
        locked.current = true;
        setBusy(true);
        try {
            const result = await dashboardService.getUserDashboard();
            if (active.current) setData(result);
        } finally {
            locked.current = false;
            setBusy(false);
        }
    }, []);

    useEffect(() => {
        active.current = true;
        void refresh();
        const onFocus = () => { void refresh(); };
        window.addEventListener("messages:sync", onFocus);
        window.addEventListener("focus", onFocus);
        return () => {
            active.current = false;
            window.removeEventListener("messages:sync", onFocus);
            window.removeEventListener("focus", onFocus);
        };
    }, [refresh]);

    useEffect(() => {
        if (!feedback) return;
        const timer = window.setTimeout(() => setFeedback(""), 5000);
        return () => window.clearTimeout(timer);
    }, [feedback]);

    async function run(action: () => Promise<unknown>, success: string) {
        if (locked.current) return;
        locked.current = true;
        setBusy(true);
        setFeedback("");
        try {
            await action();
            setFeedback(success);
        } catch {
            setFeedback("Não foi possível confirmar a alteração. Confira os dados e tente novamente.");
        } finally {
            locked.current = false;
            await refresh();
        }
    }

    return (
        <div className="dashboard-content">
            <div className="work">
                <header className="work-bar">
                    <span>Meu espaço de trabalho</span>
                    <Link to="/dashboard/notifications" className="work-bell" title="Notificações não lidas">
                        <Bell size={18} aria-hidden />
                        <span className="work-sr">Notificações não lidas</span>
                        {data?.notifications ?? "—"}
                    </Link>
                    <button onClick={() => void refresh()} disabled={busy}
                        aria-label="Atualizar dados" title="Atualizar dados">
                        <RefreshCw size={16} />
                    </button>
                </header>
                <div role="status" className="work-feedback">{feedback}</div>
                {data && Object.values(data).includes(null) && (
                    <div className="work-error" role="alert">
                        Alguns dados estão indisponíveis.
                        <button disabled={busy} onClick={() => void refresh()}>Tentar novamente</button>
                    </div>
                )}
                {data ? (
                    <WorkspaceContext.Provider value={{ data, busy, run }}>
                        <Outlet />
                    </WorkspaceContext.Provider>
                ) : <p role="status">Carregando seu espaço…</p>}
            </div>
        </div>
    );
}
