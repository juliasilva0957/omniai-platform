
import { useEffect, useRef } from "react";

import {
    Megaphone,
    X,
    Users,
    CheckCircle2,
    Clock
} from "lucide-react";

import type {
    AnnouncementDetails
} from "../../../types/announcement.types";

interface Props {
    announcement: AnnouncementDetails;
    onClose: () => void;
}

function formatDate(value: string | null): string {

    if (!value) return "Não informado";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "Não informado"
        : date.toLocaleString("pt-BR");
}

export default function AnnouncementDetailsModal({
    announcement,
    onClose
}: Props) {

    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {

        const dialog = dialogRef.current;

        dialog?.showModal();

        return () => dialog?.close();

    }, []);

    const { metrics, recipients } = announcement;

    const isDraft = announcement.status === "RASCUNHO";

    return (
        <dialog
            ref={dialogRef}
            className="ann-modal ann-modal-wide"
            onCancel={event => {
                event.preventDefault();
                onClose();
            }}
        >

            <header className="ann-modal-header">

                <div className="ann-modal-icon">
                    <Megaphone size={24} />
                </div>

                <div>
                    <h2>Detalhes do aviso</h2>
                    <p>Informações e acompanhamento de leitura.</p>
                </div>

                <button
                    type="button"
                    className="ann-icon-button"
                    aria-label="Fechar"
                    onClick={onClose}
                >
                    <X size={22} />
                </button>

            </header>

            <div className="ann-details">

                <div className="ann-badges">

                    <span className={
                        `ann-badge ann-status-${announcement.status.toLowerCase()}`
                    }>
                        {announcement.status}
                    </span>

                    <span className={
                        `ann-badge ann-priority-${announcement.priority.toLowerCase()}`
                    }>
                        {announcement.priority}
                    </span>

                </div>

                <h2>{announcement.title}</h2>

                <div className="ann-content">
                    {announcement.content}
                </div>

                <div className="ann-detail-grid">

                    <div>
                        <small>Criado por</small>
                        <strong>{announcement.creatorName}</strong>
                    </div>

                    <div>
                        <small>Abrangência</small>

                        <strong>
                            {announcement.scope === "TODOS"
                                ? "Toda a empresa"
                                : "Usuários específicos"}
                        </strong>
                    </div>

                    <div>
                        <small>Data de criação</small>
                        <strong>
                            {formatDate(announcement.createdAt)}
                        </strong>
                    </div>

                    <div>
                        <small>Publicação</small>
                        <strong>
                            {formatDate(announcement.publishedAt)}
                        </strong>
                    </div>

                    <div>
                        <small>Expiração</small>
                        <strong>
                            {announcement.expiresAt
                                ? formatDate(announcement.expiresAt)
                                : "Sem expiração"}
                        </strong>
                    </div>

                </div>

                {!isDraft && (
                    <>

                        <h3>Indicadores de leitura</h3>

                        <div className="ann-reading-grid">

                            <article>
                                <Users size={21} />
                                <small>Destinatários</small>
                                <strong>{metrics.totalRecipients}</strong>
                            </article>

                            <article>
                                <CheckCircle2 size={21} />
                                <small>Leram</small>
                                <strong>{metrics.totalRead}</strong>
                            </article>

                            <article>
                                <Clock size={21} />
                                <small>Não leram</small>
                                <strong>{metrics.totalUnread}</strong>
                            </article>

                        </div>

                        <div className="ann-progress-section">

                            <div className="ann-progress-header">
                                <strong>Taxa de leitura</strong>
                                <strong>{metrics.readPercentage}%</strong>
                            </div>

                            <div
                                className="ann-progress"
                                role="progressbar"
                                aria-label="Taxa de leitura"
                                aria-valuenow={metrics.readPercentage}
                                aria-valuemin={0}
                                aria-valuemax={100}
                            >
                                <div style={{
                                    width: `${Math.min(
                                        100,
                                        Math.max(0, metrics.readPercentage)
                                    )}%`
                                }} />
                            </div>

                        </div>

                    </>
                )}

                <h3>Destinatários</h3>

                <div className="ann-recipient-list">

                    {recipients.length === 0 && (
                        <p>
                            {isDraft && announcement.scope === "TODOS"
                                ? "Os destinatários serão definidos na publicação."
                                : "Nenhum destinatário registrado."}
                        </p>
                    )}

                    {recipients.map(recipient => (

                        <div
                            className="ann-recipient-option"
                            key={recipient.id}
                        >

                            <div className="ann-avatar">
                                {recipient.userName.charAt(0).toUpperCase()}
                            </div>

                            <div className="ann-recipient-name">
                                <strong>{recipient.userName}</strong>
                                <small>{recipient.userEmail}</small>

                                {recipient.readAt && (
                                    <small>
                                        {formatDate(recipient.readAt)}
                                    </small>
                                )}
                            </div>

                            {!isDraft && (
                                <span className={
                                    `ann-badge ${
                                        recipient.isRead
                                            ? "ann-status-publicado"
                                            : "ann-status-rascunho"
                                    }`
                                }>
                                    {recipient.isRead
                                        ? "Lido"
                                        : "Não lido"}
                                </span>
                            )}

                        </div>

                    ))}

                </div>

            </div>

            <footer className="ann-modal-actions">

                <button
                    type="button"
                    className="ann-button ann-button-primary"
                    onClick={onClose}
                >
                    Fechar
                </button>

            </footer>

        </dialog>
    );
}
