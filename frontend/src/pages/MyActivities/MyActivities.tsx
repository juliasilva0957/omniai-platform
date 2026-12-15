import { CalendarDays, ClipboardList } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { formatDate, useWorkspace } from "../../layouts/workspace";
import { activitiesService } from "../../services/activities.service";
import type { MyActivity } from "../../types/activity.types";
import ItemDetails from "../Dashboard/components/ItemDetails";
import "./MyActivities.css";

const statusLabels = {
    PENDENTE: "Pendente", EM_ANDAMENTO: "Em andamento", CONCLUIDA: "Concluída"
};
const filters = [
    ["", "Todas"], ["PENDENTE", "Pendentes"], ["EM_ANDAMENTO", "Em andamento"],
    ["CONCLUIDA", "Concluídas"], ["atrasadas", "Atrasadas"], ["prazos", "Próximos 7 dias"]
];

function matches(item: MyActivity, filter: string, now: number) {
    if (filter === "atrasadas") return item.isOverdue;
    if (filter === "prazos") {
        if (!item.dueAt || item.myStatus === "CONCLUIDA" || item.isOverdue) return false;
        const due = Date.parse(item.dueAt);
        return due >= now && due <= now + 7 * 86400000;
    }
    return !filter || item.myStatus === filter;
}

export function ActivityList({ preview = false, filter = "" }) {
    const { data: { activities, fetchedAt }, busy, run } = useWorkspace();
    if (!activities) return <p>Atividades indisponíveis.</p>;
    const items = preview ? activities.slice(0, 4) :
        activities.filter(item => matches(item, filter, fetchedAt));
    if (!items.length) return <p className="work-empty">
        {filter ? "Nenhuma atividade com esse filtro." : "Nenhuma atividade atribuída a você."}
    </p>;

    return <div className="work-list">
        {items.map(item => {
            const done = item.myStatus === "CONCLUIDA";
            const start = item.myStatus === "PENDENTE";
            return <article key={item.id} className="work-card work-task">
                <ClipboardList size={19} aria-hidden />
                <div className="work-body">
                    <ItemDetails title={item.title} load={() => activitiesService.getMyActivityById(item.id)}>
                        {detail => <>
                            <small>Atribuída por {detail.creatorName} em {formatDate(detail.assignedAt)}</small>
                            <p>{detail.description || "Sem descrição."}</p>
                        </>}
                    </ItemDetails>
                    <p>{item.category || "Sem categoria"} · Prioridade {item.priority.toLowerCase()}</p>
                    <span className="task-date">
                        <CalendarDays size={14} /> {formatDate(item.dueAt)}
                    </span>
                    {item.isOverdue && !done && <strong className="task-late">Prazo vencido</strong>}
                </div>
                <span className={"task-status " + item.myStatus}>{statusLabels[item.myStatus]}</span>
                {done ? <span className="task-done">Atividade concluída</span> :
                    <button className={"work-action" + (start ? "" : " finish")} disabled={busy}
                        onClick={() => void run(() => activitiesService.updateMyStatus(item.id, {
                            status: start ? "EM_ANDAMENTO" : "CONCLUIDA"
                        }), start ? "Atividade iniciada." : "Atividade concluída.")}>
                        {start ? "Iniciar atividade" : "Concluir atividade"}
                    </button>}
            </article>;
        })}
    </div>;
}

export default function MyActivities() {
    const [params, setParams] = useSearchParams();
    const filter = filters.find(([key]) => key === params.get("filtro"))?.[0] ?? "";
    return <main>
        <h1>Minhas atividades</h1>
        <p>Consulte seus prazos e selecione uma atividade para ver os detalhes.</p>
        <div className="work-filters">
            {filters.map(([key, label]) => <button key={key} aria-pressed={filter === key}
                onClick={() => setParams(key ? { filtro: key } : {})}>{label}</button>)}
        </div>
        <ActivityList filter={filter} />
    </main>;
}
