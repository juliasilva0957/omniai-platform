import { useEffect, useRef, useState } from "react";
import { AlertCircle, X } from "lucide-react";
import axios from "axios";
import { useAuth } from "../../contexts/AuthContext";
import { announcementsService } from "../../services/announcements.service";
import { activitiesService } from "../../services/activities.service";
import type { NotificationItem } from "../../types/notification.types";
import { formatDate } from "../../layouts/workspace";

interface Detail {
    title: string;
    description: string;
    author: string;
    info: string;
}

async function loadDetail(item: NotificationItem, admin: boolean): Promise<Detail | null> {
    const id = item.entityId;
    if (!id || !Number.isSafeInteger(id) || id < 1) return null;
    if (item.entityType === "AVISO") {
        const notice = await announcementsService.getMyAnnouncementById(id);
        if (notice.status !== "PUBLICADO" || (notice.expiresAt && Date.parse(notice.expiresAt) <= Date.now())) return null;
        return {
            title: notice.title, description: notice.content, author: notice.creatorName,
            info: "Publicado em " + formatDate(notice.publishedAt ?? notice.createdAt)
        };
    }
    if (item.entityType === "ATIVIDADE") {
        const task = admin ? await activitiesService.getById(id) : await activitiesService.getMyActivityById(id);
        if (task.status === "CANCELADA") return null;
        const status = "myStatus" in task ? task.myStatus : task.status;
        const labels = { PENDENTE: "Pendente", EM_ANDAMENTO: "Em andamento", CONCLUIDA: "Concluída" };
        return {
            title: task.title, description: task.description || "Sem descrição.", author: task.creatorName,
            info: labels[status] + " · " + (task.dueAt ? "Prazo em " + formatDate(task.dueAt) : "Sem prazo")
        };
    }
    return null;
}

export default function RelatedItem({ item, close }: { item: NotificationItem; close: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const { user } = useAuth();
    const [detail, setDetail] = useState<Detail | null>();
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const notice = item.entityType === "AVISO";

    useEffect(() => {
        const element = dialog.current!;
        element.showModal();
        return () => element.close();
    }, []);

    useEffect(() => {
        let active = true;
        loadDetail(item, user?.role === "ADMIN").then(result => {
            if (active) setDetail(result);
        }).catch(error => {
            if (!active) return;
            if (axios.isAxiosError(error) && [403, 404, 410].includes(error.response?.status ?? 0)) {
                setDetail(null);
            } else setFailed(true);
        });
        return () => { active = false; };
    }, [item, user?.role, attempt]);

    return <dialog ref={dialog} className="nt-dialog" onCancel={close} aria-labelledby="nt-related-title">
        <header>
            <h2 id="nt-related-title">{notice ? "Aviso" : "Atividade"}</h2>
            <button className="nt-icon" aria-label="Fechar detalhes" onClick={close}><X size={19} /></button>
        </header>
        {failed ? <>
            <p role="alert">Não foi possível carregar os detalhes.</p>
            <button className="btn btn-outline" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>Tentar novamente</button>
        </> : detail === undefined ? <p role="status">Carregando detalhes…</p> :
            detail === null ? <div className="nt-unavailable" role="status">
                <AlertCircle size={22} aria-hidden />
                <p>{notice ? "Este aviso foi arquivado, expirou ou não está mais disponível para você."
                    : "Esta atividade foi cancelada, removida ou não está mais disponível para você."}</p>
            </div> : <>
                <h3>{detail.title}</h3>
                <small>{detail.author} · {detail.info}</small>
                <p className="nt-content">{detail.description}</p>
            </>}
        <footer><button className="btn btn-primary" onClick={close}>Voltar às notificações</button></footer>
    </dialog>;
}
