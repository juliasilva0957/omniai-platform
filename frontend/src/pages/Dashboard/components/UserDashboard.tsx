import { useChat } from "../../Messages/chat";
import { CalendarDays, CircleCheck, CirclePlay, Clock, Megaphone, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../../contexts/AuthContext";
import { useWorkspace } from "../../../layouts/workspace";
import { ActivityList } from "../../MyActivities/MyActivities";
import { AnnouncementList } from "../../MyAnnouncements/MyAnnouncements";

export default function UserDashboard() {
    const { user } = useAuth();
    const { data: { summary, unread } } = useWorkspace();
    const { chats } = useChat();
    const metrics = [
        { label: "Avisos não lidos", value: unread, icon: Megaphone, color: "pink", path: "my-announcements?filtro=nao-lidos" },
        { label: "Pendentes", value: summary?.pending, icon: Clock, color: "amber", path: "my-activities?filtro=PENDENTE" },
        { label: "Em andamento", value: summary?.inProgress, icon: CirclePlay, color: "purple", path: "my-activities?filtro=EM_ANDAMENTO" },
        { label: "Concluídas", value: summary?.completed, icon: CircleCheck, color: "green", path: "my-activities?filtro=CONCLUIDA" },
        { label: "Atrasadas", value: summary?.overdue, icon: TriangleAlert, color: "red", path: "my-activities?filtro=atrasadas" },
        { label: "Próximos prazos", value: summary?.upcoming, icon: CalendarDays, color: "pink", path: "my-activities?filtro=prazos" }
    ];

    return (
        <>
            <h1>Olá, {user?.name.trim().split(/\s+/)[0]}!</h1>
            <p>Acompanhe suas tarefas e os comunicados da empresa.</p>
            <nav className="work-metrics" aria-label="Indicadores individuais">
                {metrics.map(({ label, value, icon: Icon, color, path }) => (
                    <Link key={label} to={"/dashboard/" + path} className={"work-metric " + color}>
                        <Icon size={19} aria-hidden />
                        <span>{label}</span>
                        <strong>{value ?? "—"}</strong>
                    </Link>
                ))}
            </nav>
            {chats?.some(c=>c.latest && !c.archived) && <section>
                <div className="work-heading"><h2>Mensagens recentes</h2><Link to="/dashboard/messages">Ver todas →</Link></div>
                {chats.filter(c=>c.latest && !c.archived).slice(0,3).map(c=><Link className="msg-preview" key={c.id} to={"/dashboard/messages?id="+c.id}>
                    <strong>{c.title}</strong> {c.latest?.text}
                </Link>)}
            </section>}
            <section>
                <div className="work-heading">
                    <h2>Avisos recentes</h2>
                    <Link to="/dashboard/my-announcements">Ver todos →</Link>
                </div>
                <AnnouncementList preview />
            </section>
            <section>
                <div className="work-heading">
                    <h2>Minhas atividades</h2>
                    <Link to="/dashboard/my-activities">Ver todas →</Link>
                </div>
                <ActivityList preview />
            </section>
        </>
    );
}
