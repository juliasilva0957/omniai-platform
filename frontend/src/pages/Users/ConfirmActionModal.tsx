
import {
    useEffect,
    useRef,
    useState
} from "react";

import axios from "axios";

import {
    X,
    Trash2,
    UserCheck,
    UserX,
    AlertCircle,
    LoaderCircle
} from "lucide-react";

import { usersService } from "../../services/users.service";

import type { User } from "../../types/user.types";

export type UserAction =
    | "DELETE"
    | "ACTIVATE"
    | "DEACTIVATE";

interface ConfirmActionModalProps {
    user: User;
    action: UserAction;
    onClose: () => void;
    onSuccess: (updatedUser?: User) => void;
    onUnauthorized: () => void;
}

const actionConfig = {
    DELETE: {
        title: "Excluir usuário",
        button: "Excluir usuário",
        icon: Trash2,
        description:
            "O usuário perderá o acesso à plataforma e será removido da listagem. Seu histórico será preservado."
    },

    ACTIVATE: {
        title: "Ativar usuário",
        button: "Ativar usuário",
        icon: UserCheck,
        description:
            "O usuário poderá realizar login novamente e acessar a plataforma."
    },

    DEACTIVATE: {
        title: "Desativar usuário",
        button: "Desativar usuário",
        icon: UserX,
        description:
            "O acesso será suspenso e as sessões atuais serão invalidadas. A conta poderá ser reativada posteriormente."
    }
};

export default function ConfirmActionModal({
    user,
    action,
    onClose,
    onSuccess,
    onUnauthorized
}: ConfirmActionModalProps) {

    const dialogRef =
        useRef<HTMLDialogElement>(null);

    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState("");
    const [confirmation, setConfirmation] = useState("");

    const config = actionConfig[action];

    const ActionIcon = config.icon;

    const isDelete = action === "DELETE";

    const isDanger = action !== "ACTIVATE";

    useEffect(() => {
        const dialog = dialogRef.current;

        dialog?.showModal();

        return () => dialog?.close();
    }, []);

    async function handleConfirm() {

        if (isSaving) return;

        if (isDelete && confirmation !== "EXCLUIR") {
            return;
        }

        try {
            setIsSaving(true);
            setError("");

            if (action === "DELETE") {

                await usersService.delete(user.id);

                onSuccess();

            } else {

                const updatedUser =
                    await usersService.updateStatus(
                        user.id,
                        {
                            status:
                                action === "ACTIVATE"
                                    ? "ATIVO"
                                    : "INATIVO"
                        }
                    );

                onSuccess(updatedUser);
            }

        } catch (error) {

            if (axios.isAxiosError(error)) {

                if (error.response?.status === 401) {
                    onUnauthorized();
                    return;
                }

                setError(
                    error.response?.data?.message ||
                    "Não foi possível realizar a operação."
                );

            } else {
                setError("Ocorreu um erro inesperado.");
            }

        } finally {
            setIsSaving(false);
        }
    }

    return (
        <dialog
            ref={dialogRef}
            className="users-modal users-confirm-modal"
            aria-labelledby="confirm-action-title"
            onCancel={(event) => {
                event.preventDefault();

                if (!isSaving) onClose();
            }}
        >
            <div className="users-modal-header">

                <div
                    className={`users-modal-icon ${
                        isDanger
                            ? "users-modal-danger-icon"
                            : "users-modal-success-icon"
                    }`}
                >
                    <ActionIcon size={25} />
                </div>

                <button
                    type="button"
                    className="users-modal-close"
                    onClick={onClose}
                    disabled={isSaving}
                    aria-label="Fechar"
                >
                    <X size={22} />
                </button>

            </div>

            <div className="users-modal-title">

                <h2 id="confirm-action-title">
                    {config.title}
                </h2>

                <p>{config.description}</p>

            </div>

            {error && (
                <div
                    className="users-feedback users-error"
                    role="alert"
                >
                    <AlertCircle size={19} />
                    <span>{error}</span>
                </div>
            )}

            <div className="users-target-card">

                <div className="users-avatar">
                    {user.name.charAt(0).toUpperCase()}
                </div>

                <div>
                    <strong>{user.name}</strong>
                    <p>{user.email}</p>
                </div>

            </div>

            {isDelete && (
                <div className="form-group">

                    <label
                        htmlFor="delete-confirmation"
                        className="form-label"
                    >
                        Digite EXCLUIR para confirmar
                    </label>

                    <input
                        id="delete-confirmation"
                        className="form-input"
                        placeholder="EXCLUIR"
                        autoComplete="off"
                        value={confirmation}
                        onChange={(event) =>
                            setConfirmation(event.target.value)
                        }
                        disabled={isSaving}
                    />

                </div>
            )}

            <div className="users-modal-actions">

                <button
                    type="button"
                    className="btn btn-outline"
                    onClick={onClose}
                    disabled={isSaving}
                >
                    Cancelar
                </button>

                <button
                    type="button"
                    className={
                        isDanger
                            ? "btn users-btn-danger"
                            : "btn btn-primary"
                    }
                    onClick={() => void handleConfirm()}
                    disabled={
                        isSaving ||
                        (isDelete && confirmation !== "EXCLUIR")
                    }
                >
                    {isSaving ? (
                        <LoaderCircle
                            size={18}
                            className="users-spinner"
                        />
                    ) : (
                        <ActionIcon size={18} />
                    )}

                    {isSaving
                        ? "Processando..."
                        : config.button}
                </button>

            </div>

        </dialog>
    );
}
