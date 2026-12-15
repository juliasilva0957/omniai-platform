
import { useEffect, useRef } from "react";

import {
    ClipboardList,
    X,
    Users,
    Clock,
    PlayCircle,
    CheckCircle2,
    AlertCircle
} from "lucide-react";

import type {
    ActivityDetails
} from "../../../types/activity.types";

interface Props {
    activity: ActivityDetails;
    onClose: () => void;
}

function formatDate(value: string | null): string {

    if (!value) return "Não informado";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "Não informado"
        : date.toLocaleString("pt-BR");
}

export default function ActivityDetailsModal({
    activity,
    onClose
}: Props) {

    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {

        const dialog = dialogRef.current;

        dialog?.showModal();

        return () => dialog?.close();

    }, []);

    const { metrics, responsibles } = activity;

    const progress = Math.min(
        100,
        Math.max(0, metrics.progressPercentage)
    );

    const indicators = [
        {
            title: "Responsáveis",
            value: metrics.totalResponsibles,
            icon: Users
        },
        {
            title: "Pendentes",
            value: metrics.pending,
            icon: Clock
        },
        {
            title: "Em andamento",
            value: metrics.inProgress,
            icon: PlayCircle
        },
        {
            title: "Concluíram",
            value: metrics.completed,
            icon: CheckCircle2
        }
    ];

    return (
        <dialog
            ref={dialogRef}
            className="act-modal act-modal-wide"
            aria-label="Detalhes da atividade"
            onCancel={event => {
                event.preventDefault();
                onClose();
            }}
        >

            <header className="act-modal-header">

                <div className="act-modal-icon">
                    <ClipboardList size={24} />
                </div>

                <div>
                    <h2>Detalhes da atividade</h2>
                    <p>Acompanhe a execução e os responsáveis.</p>
                </div>

                <button
                    type="button"
                    className="act-icon-button"
                    aria-label="Fechar"
                    onClick={onClose}
                >
                    <X size={22} />
                </button>

            </header>

            <div className="act-details">

                <div className="act-badges">

                    <span className={
                        `act-badge act-status-${activity.status.toLowerCase()}`
                    }>
                        {activity.status.replaceAll("_", " ")}
                    </span>

                    <span className={
                        `act-badge act-priority-${activity.priority.toLowerCase()}`
                    }>
                        {activity.priority}
                    </span>

                    {activity.isOverdue && (

                        <span className="act-badge act-overdue">
                            <AlertCircle size={13} />
                            ATRASADA
                        </span>

                    )}

                </div>

                <h2>{activity.title}</h2>

                <div className="act-content">
                    {activity.description || "Sem descrição."}
                </div>

                <div className="act-detail-grid">

                    <div>
                        <small>Criado por</small>
                        <strong>{activity.creatorName}</strong>
                    </div>

                    <div>
                        <small>Categoria</small>
                        <strong>
                            {activity.category || "Sem categoria"}
                        </strong>
                    </div>

                    <div>
                        <small>Data de criação</small>
                        <strong>
                            {formatDate(activity.createdAt)}
                        </strong>
                    </div>

                    <div>
                        <small>Prazo</small>
                        <strong>
                            {activity.dueAt
                                ? formatDate(activity.dueAt)
                                : "Sem prazo definido"}
                        </strong>
                    </div>

                    <div>
                        <small>Início da atividade</small>
                        <strong>
                            {formatDate(activity.startAt)}
                        </strong>
                    </div>

                    <div>
                        <small>Conclusão</small>
                        <strong>
                            {formatDate(activity.completedAt)}
                        </strong>
                    </div>

                </div>

                {activity.status === "CANCELADA" && (

                    <div className="act-info">
                        Esta atividade foi cancelada.
                        Os indicadores representam seu histórico.
                    </div>

                )}

                <h3>Indicadores de execução</h3>

                <div className="act-metrics-grid">

                    {indicators.map(item => {

                        const Icon = item.icon;

                        return (

                            <article key={item.title}>

                                <Icon size={22} />

                                <small>{item.title}</small>

                                <strong>{item.value}</strong>

                            </article>

                        );
                    })}

                </div>

                <div className="act-progress-section">

                    <div className="act-progress-header">

                        <strong>Progresso geral</strong>

                        <strong>{progress}%</strong>

                    </div>

                    <div
                        className="act-progress"
                        role="progressbar"
                        aria-label="Progresso da atividade"
                        aria-valuenow={progress}
                        aria-valuemin={0}
                        aria-valuemax={100}
                    >

                        <div style={{
                            width: `${progress}%`
                        }} />

                    </div>

                    <small>
                        {metrics.completed} de {metrics.totalResponsibles}
                        {" "}responsáveis concluíram.
                    </small>

                </div>

                <h3>Responsáveis pela atividade</h3>

                <div className="act-responsible-list">

                    {responsibles.length === 0 && (
                        <p>Nenhum responsável registrado.</p>
                    )}

                    {responsibles.map(item => (

                        <div
                            key={item.id}
                            className="act-responsible-option"
                        >

                            <div className="act-avatar">
                                {item.userName.charAt(0).toUpperCase()}
                            </div>

                            <div className="act-person-info">

                                <strong>{item.userName}</strong>

                                <small>{item.userEmail}</small>

                                <small>
                                    Atribuição: {formatDate(item.assignedAt)}
                                </small>

                                {item.startedAt && (

                                    <small>
                                        Início: {formatDate(item.startedAt)}
                                    </small>

                                )}

                                {item.completedAt && (

                                    <small>
                                        Conclusão: {formatDate(item.completedAt)}
                                    </small>

                                )}

                            </div>

                            <span className={
                                `act-badge act-status-${item.status.toLowerCase()}`
                            }>
                                {item.status.replaceAll("_", " ")}
                            </span>

                        </div>

                    ))}

                </div>

            </div>

            <footer className="act-modal-actions">

                <button
                    type="button"
                    className="act-button act-button-primary"
                    onClick={onClose}
                >
                    Fechar
                </button>

            </footer>

        </dialog>
    );
}
