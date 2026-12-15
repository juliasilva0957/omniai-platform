
import {
    useEffect,
    useRef,
    useState
} from "react";

import axios from "axios";

import {
    Send,
    Archive,
    Trash2,
    X,
    LoaderCircle
} from "lucide-react";

import { announcementsService } from "../../../services/announcements.service";

import type {
    Announcement
} from "../../../types/announcement.types";

export type AnnouncementAction =
    | "PUBLISH"
    | "ARCHIVE"
    | "DELETE";

interface Props {
    announcement: Announcement;
    action: AnnouncementAction;
    onClose: () => void;
    onSuccess: (message: string) => void;
}

const configurations = {

    PUBLISH: {
        title: "Publicar aviso",
        description:
            "O comunicado será disponibilizado aos destinatários e serão geradas notificações.",
        button: "Publicar aviso",
        icon: Send
    },

    ARCHIVE: {
        title: "Arquivar aviso",
        description:
            "O comunicado deixará de ficar disponível aos colaboradores. O histórico será preservado.",
        button: "Arquivar aviso",
        icon: Archive
    },

    DELETE: {
        title: "Excluir rascunho",
        description:
            "O rascunho será excluído definitivamente. Esta ação não poderá ser desfeita.",
        button: "Excluir rascunho",
        icon: Trash2
    }
};

export default function AnnouncementActionModal({
    announcement,
    action,
    onClose,
    onSuccess
}: Props) {

    const dialogRef = useRef<HTMLDialogElement>(null);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [confirmation, setConfirmation] = useState("");

    const config = configurations[action];
    const Icon = config.icon;

    useEffect(() => {

        const dialog = dialogRef.current;

        dialog?.showModal();

        return () => dialog?.close();

    }, []);

    async function handleConfirm() {

        if (loading) return;

        if (
            action === "DELETE" &&
            confirmation !== "EXCLUIR"
        ) {
            return;
        }

        setLoading(true);
        setError("");

        try {

            let message = "";

            if (action === "PUBLISH") {

                const result =
                    await announcementsService.publish(
                        announcement.id
                    );

                message =
                    `Aviso publicado para ${result.totalRecipients} destinatário(s).`;

            } else if (action === "ARCHIVE") {

                await announcementsService.archive(
                    announcement.id
                );

                message = "Aviso arquivado com sucesso.";

            } else {

                const result =
                    await announcementsService.delete(
                        announcement.id
                    );

                message = result.message;
            }

            onSuccess(message);

        } catch (err) {

            setError(
                axios.isAxiosError(err)
                    ? err.response?.data?.message ??
                        "Não foi possível realizar a ação."
                    : "Erro inesperado."
            );

        } finally {

            setLoading(false);
        }
    }

    return (
        <dialog
            ref={dialogRef}
            className="ann-modal ann-modal-small"
            onCancel={event => {
                event.preventDefault();
                if (!loading) onClose();
            }}
        >

            <header className="ann-modal-header">

                <div className={
                    `ann-modal-icon ${
                        action === "DELETE"
                            ? "ann-danger-icon"
                            : ""
                    }`
                }>
                    <Icon size={24} />
                </div>

                <div>
                    <h2>{config.title}</h2>
                    <p>Confirme a operação.</p>
                </div>

                <button
                    type="button"
                    className="ann-icon-button"
                    aria-label="Fechar"
                    disabled={loading}
                    onClick={onClose}
                >
                    <X size={22} />
                </button>

            </header>

            <div className="ann-confirm-content">

                {error && (
                    <div className="ann-error" role="alert">
                        {error}
                    </div>
                )}

                <div className="ann-info">
                    <strong>{announcement.title}</strong>
                </div>

                <p>{config.description}</p>

                {action === "DELETE" && (

                    <label className="ann-field">

                        <span>Digite EXCLUIR para confirmar</span>

                        <input
                            value={confirmation}
                            disabled={loading}
                            placeholder="EXCLUIR"
                            onChange={event =>
                                setConfirmation(event.target.value)
                            }
                        />

                    </label>

                )}

            </div>

            <footer className="ann-modal-actions">

                <button
                    type="button"
                    className="ann-button ann-button-secondary"
                    disabled={loading}
                    onClick={onClose}
                >
                    Cancelar
                </button>

                <button
                    type="button"
                    className={
                        `ann-button ${
                            action === "DELETE"
                                ? "ann-button-danger"
                                : "ann-button-primary"
                        }`
                    }
                    disabled={
                        loading ||
                        (
                            action === "DELETE" &&
                            confirmation !== "EXCLUIR"
                        )
                    }
                    onClick={handleConfirm}
                >
                    {loading
                        ? <LoaderCircle className="ann-spinner" size={18} />
                        : <Icon size={18} />}

                    {loading
                        ? "Processando..."
                        : config.button}
                </button>

            </footer>

        </dialog>
    );
}
