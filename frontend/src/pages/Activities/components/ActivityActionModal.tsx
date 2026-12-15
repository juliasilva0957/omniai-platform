
import {
    useEffect,
    useRef,
    useState
} from "react";

import axios from "axios";

import {
    X,
    Ban,
    LoaderCircle
} from "lucide-react";

import { activitiesService } from "../../../services/activities.service";

import type {
    Activity,
    ActivityDetails
} from "../../../types/activity.types";

interface Props {
    activity: Activity;
    onClose: () => void;
    onSuccess: (activity: ActivityDetails) => void;
}

export default function ActivityActionModal({
    activity,
    onClose,
    onSuccess
}: Props) {

    const dialogRef = useRef<HTMLDialogElement>(null);

    const [confirmation, setConfirmation] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {

        const dialog = dialogRef.current;

        dialog?.showModal();

        return () => dialog?.close();

    }, []);

    async function handleCancel() {

        if (
            loading ||
            confirmation !== "CANCELAR"
        ) return;

        setLoading(true);
        setError("");

        try {

            const result =
                await activitiesService.cancel(
                    activity.id
                );

            onSuccess(result);

        } catch (err) {

            setError(
                axios.isAxiosError(err)
                    ? err.response?.data?.message ??
                        "Não foi possível cancelar a atividade."
                    : "Erro inesperado."
            );

        } finally {

            setLoading(false);
        }
    }

    return (
        <dialog
            ref={dialogRef}
            className="act-modal act-modal-small"
            aria-label="Cancelar atividade"
            onCancel={event => {
                event.preventDefault();
                if (!loading) onClose();
            }}
        >

            <header className="act-modal-header">

                <div className="act-modal-icon act-danger-icon">
                    <Ban size={24} />
                </div>

                <div>
                    <h2>Cancelar atividade</h2>
                    <p>Confirme a operação.</p>
                </div>

                <button
                    type="button"
                    className="act-icon-button"
                    aria-label="Fechar"
                    disabled={loading}
                    onClick={onClose}
                >
                    <X size={22} />
                </button>

            </header>

            <div className="act-confirm-content">

                {error && (

                    <div className="act-error" role="alert">
                        {error}
                    </div>

                )}

                <div className="act-info">
                    <strong>{activity.title}</strong>
                </div>

                <p>
                    A atividade será cancelada e deixará de ficar
                    disponível na central individual dos responsáveis.
                    O histórico será preservado.
                </p>

                <p>
                    Os responsáveis receberão uma notificação.
                    Não será possível reabrir a atividade nesta versão.
                </p>

                <label className="act-field">

                    <span>Digite CANCELAR para confirmar</span>

                    <input
                        value={confirmation}
                        disabled={loading}
                        placeholder="CANCELAR"
                        onChange={event =>
                            setConfirmation(event.target.value)
                        }
                    />

                </label>

            </div>

            <footer className="act-modal-actions">

                <button
                    type="button"
                    className="act-button act-button-secondary"
                    disabled={loading}
                    onClick={onClose}
                >
                    Voltar
                </button>

                <button
                    type="button"
                    className="act-button act-button-danger"
                    disabled={
                        loading ||
                        confirmation !== "CANCELAR"
                    }
                    onClick={handleCancel}
                >

                    {loading
                        ? <LoaderCircle className="act-spinner" size={18} />
                        : <Ban size={18} />}

                    {loading
                        ? "Cancelando..."
                        : "Cancelar atividade"}

                </button>

            </footer>

        </dialog>
    );
}
