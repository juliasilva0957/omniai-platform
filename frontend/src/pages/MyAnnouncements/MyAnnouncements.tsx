import { CheckCheck, Megaphone } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { formatDate, useWorkspace } from "../../layouts/workspace";
import { announcementsService } from "../../services/announcements.service";
import ItemDetails from "../Dashboard/components/ItemDetails";
import "./MyAnnouncements.css";

export function AnnouncementList({ preview = false, unreadOnly = false }) {
    const { data: { announcements }, busy, run } = useWorkspace();
    if (!announcements) return <p>Avisos indisponíveis.</p>;
    const items = preview ? announcements.slice(0, 2) :
        announcements.filter(item => !unreadOnly || !item.isRead);
    if (!items.length) return <p className="work-empty">
        {unreadOnly ? "Você leu todos os avisos." : "Nenhum aviso recebido."}
    </p>;

    return <div className="work-list">
        {items.map(item => (
            <article key={item.id} className="work-card work-notice">
                <Megaphone size={19} aria-hidden />
                <div className="work-body">
                    <ItemDetails title={item.title} load={() => announcementsService.getMyAnnouncementById(item.id)}>
                        {detail => <>
                            <small>{detail.creatorName} · {formatDate(detail.publishedAt ?? detail.createdAt)}</small>
                            <p>{detail.content}</p>
                        </>}
                    </ItemDetails>
                    <p className="notice-preview">{item.content}</p>
                </div>
                {!item.isRead ? <>
                    <span className="notice-dot" aria-label="Não lido" role="img" />
                    <button className="work-action" disabled={busy}
                        onClick={() => void run(() => announcementsService.markAsRead(item.id), "Aviso marcado como lido.")}>
                        Marcar como lido
                    </button>
                </> : <span className="notice-read"><CheckCheck size={15} /> Lido</span>}
            </article>
        ))}
    </div>;
}

export default function MyAnnouncements() {
    const [params, setParams] = useSearchParams();
    const unreadOnly = params.get("filtro") === "nao-lidos";
    return <main>
        <h1>Meus avisos</h1>
        <p>Selecione o título para ler o comunicado completo.</p>
        <div className="work-filters">
            <button aria-pressed={!unreadOnly} onClick={() => setParams({})}>Todos</button>
            <button aria-pressed={unreadOnly} onClick={() => setParams({ filtro: "nao-lidos" })}>Não lidos</button>
        </div>
        <AnnouncementList unreadOnly={unreadOnly} />
    </main>;
}
