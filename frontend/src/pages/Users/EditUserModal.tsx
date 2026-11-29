
import {
    useEffect,
    useRef,
    useState,
    type FormEvent
} from "react";

import axios from "axios";

import {
    X,
    Pencil,
    Save,
    AlertCircle,
    LoaderCircle
} from "lucide-react";

import { usersService } from "../../services/users.service";

import type {
    User,
    UserRole
} from "../../types/user.types";

interface EditUserModalProps {
    user: User;
    isCurrentUser: boolean;
    onClose: () => void;
    onUpdated: (user: User) => void;
    onUnauthorized: () => void;
}

export default function EditUserModal({
    user,
    isCurrentUser,
    onClose,
    onUpdated,
    onUnauthorized
}: EditUserModalProps) {

    const dialogRef =
        useRef<HTMLDialogElement>(null);

    const [name, setName] = useState(user.name);
    const [email, setEmail] = useState(user.email);
    const [role, setRole] = useState<UserRole>(user.role);

    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        const dialog = dialogRef.current;

        dialog?.showModal();

        return () => dialog?.close();
    }, []);

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {

        event.preventDefault();

        if (isSaving) return;

        setError("");

        if (!name.trim() || !email.trim()) {
            setError("Preencha os campos obrigatórios.");
            return;
        }

        try {
            setIsSaving(true);

            const updatedUser =
                await usersService.update(user.id, {
                    name: name.trim(),
                    email: email.trim().toLowerCase(),
                    role
                });

            onUpdated(updatedUser);

        } catch (error) {

            if (axios.isAxiosError(error)) {

                if (error.response?.status === 401) {
                    onUnauthorized();
                    return;
                }

                setError(
                    error.response?.data?.message ||
                    "Não foi possível atualizar o usuário."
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
            className="users-modal"
            aria-labelledby="edit-user-title"
            onCancel={(event) => {
                event.preventDefault();

                if (!isSaving) onClose();
            }}
        >
            <div className="users-modal-header">

                <div className="users-modal-icon">
                    <Pencil size={25} />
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

                <h2 id="edit-user-title">
                    Editar usuário
                </h2>

                <p>
                    Atualize os dados cadastrais
                    de {user.name}.
                </p>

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

            <form onSubmit={handleSubmit}>

                <div className="form-group">

                    <label
                        htmlFor="edit-name"
                        className="form-label"
                    >
                        Nome completo *
                    </label>

                    <input
                        id="edit-name"
                        className="form-input"
                        value={name}
                        onChange={(event) =>
                            setName(event.target.value)
                        }
                        maxLength={150}
                        disabled={isSaving}
                        required
                    />

                </div>

                <div className="form-group">

                    <label
                        htmlFor="edit-email"
                        className="form-label"
                    >
                        Email *
                    </label>

                    <input
                        id="edit-email"
                        type="email"
                        className="form-input"
                        value={email}
                        onChange={(event) =>
                            setEmail(event.target.value)
                        }
                        maxLength={150}
                        disabled={isSaving}
                        required
                    />

                </div>

                <div className="form-group">

                    <label
                        htmlFor="edit-role"
                        className="form-label"
                    >
                        Perfil de acesso
                    </label>

                    <select
                        id="edit-role"
                        className="form-input"
                        value={role}
                        onChange={(event) =>
                            setRole(
                                event.target.value as UserRole
                            )
                        }
                        disabled={isSaving || isCurrentUser}
                    >
                        <option value="USER">
                            Colaborador
                        </option>

                        <option value="ADMIN">
                            Administrador
                        </option>

                    </select>

                </div>

                {isCurrentUser && (
                    <div className="users-role-description">
                        <AlertCircle size={20} />

                        <p>
                            Você não pode alterar suas
                            próprias permissões administrativas.
                        </p>
                    </div>
                )}

                {!isCurrentUser && role !== user.role && (
                    <div className="users-role-description">
                        <AlertCircle size={20} />

                        <p>
                            A alteração do perfil invalidará
                            as sessões atuais deste usuário.
                        </p>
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
                        type="submit"
                        className="btn btn-primary"
                        disabled={isSaving}
                    >
                        {isSaving ? (
                            <LoaderCircle
                                size={18}
                                className="users-spinner"
                            />
                        ) : (
                            <Save size={18} />
                        )}

                        {isSaving
                            ? "Salvando..."
                            : "Salvar alterações"}
                    </button>

                </div>

            </form>

        </dialog>
    );
}
