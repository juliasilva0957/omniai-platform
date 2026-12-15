
import {
    useEffect,
    useRef,
    useState,
    type FormEvent
} from "react";

import axios from "axios";

import {
    X,
    KeyRound,
    Eye,
    EyeOff,
    AlertCircle,
    LoaderCircle
} from "lucide-react";

import { usersService } from "../../services/users.service";

import type { User } from "../../types/user.types";

interface ResetPasswordModalProps {
    user: User;
    onClose: () => void;
    onSuccess: () => void;
    onUnauthorized: () => void;
}

export default function ResetPasswordModal({
    user,
    onClose,
    onSuccess,
    onUnauthorized
}: ResetPasswordModalProps) {

    const dialogRef =
        useRef<HTMLDialogElement>(null);

    const [password, setPassword] = useState("");

    const [confirmPassword, setConfirmPassword] =
        useState("");

    const [showPassword, setShowPassword] =
        useState(false);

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

        if (
            [...password.trim()].length < 15 ||
            new TextEncoder().encode(password).length > 72
        ) {
            setError(
                "A senha deve possuir pelo menos 15 caracteres e no máximo 72 bytes."
            );

            return;
        }

        if (password !== confirmPassword) {
            setError("As senhas não coincidem.");
            return;
        }

        try {
            setIsSaving(true);

            await usersService.updatePassword(
                user.id,
                { password }
            );

            onSuccess();

        } catch (error) {

            if (axios.isAxiosError(error)) {

                if (error.response?.status === 401) {
                    onUnauthorized();
                    return;
                }

                setError(
                    error.response?.data?.message ||
                    "Não foi possível redefinir a senha."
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
            aria-labelledby="reset-password-title"
            onCancel={(event) => {
                event.preventDefault();

                if (!isSaving) onClose();
            }}
        >
            <div className="users-modal-header">

                <div className="users-modal-icon">
                    <KeyRound size={25} />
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

                <h2 id="reset-password-title">
                    Redefinir senha
                </h2>

                <p>
                    Defina uma nova senha para {user.name}.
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
                        htmlFor="reset-password"
                        className="form-label"
                    >
                        Nova senha *
                    </label>

                    <div className="users-password-wrapper">

                        <input
                            id="reset-password"
                            type={
                                showPassword
                                    ? "text"
                                    : "password"
                            }
                            className="form-input"
                            placeholder="Mínimo de 15 caracteres"
                            autoComplete="new-password"
                            value={password}
                            onChange={(event) =>
                                setPassword(event.target.value)
                            }
                            minLength={8}
                            maxLength={72}
                            disabled={isSaving}
                            required
                        />

                        <button
                            type="button"
                            className="users-password-toggle"
                            onClick={() =>
                                setShowPassword(!showPassword)
                            }
                            aria-label={
                                showPassword
                                    ? "Ocultar senha"
                                    : "Mostrar senha"
                            }
                        >
                            {showPassword
                                ? <EyeOff size={19} />
                                : <Eye size={19} />}
                        </button>

                    </div>

                </div>

                <div className="form-group">

                    <label
                        htmlFor="reset-confirm-password"
                        className="form-label"
                    >
                        Confirmar nova senha *
                    </label>

                    <input
                        id="reset-confirm-password"
                        type={
                            showPassword
                                ? "text"
                                : "password"
                        }
                        className="form-input"
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(event) =>
                            setConfirmPassword(
                                event.target.value
                            )
                        }
                        disabled={isSaving}
                        required
                    />

                </div>

                <div className="users-role-description">

                    <AlertCircle size={21} />

                    <p>
                        Todas as sessões anteriores deste
                        usuário serão invalidadas.
                        Será necessário realizar um novo login.
                    </p>

                </div>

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
                            <KeyRound size={18} />
                        )}

                        {isSaving
                            ? "Redefinindo..."
                            : "Redefinir senha"}
                    </button>

                </div>

            </form>

        </dialog>
    );
}
