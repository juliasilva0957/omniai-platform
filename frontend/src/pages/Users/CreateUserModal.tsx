
import {
    useEffect,
    useRef,
    useState,
    type FormEvent
} from "react";

import axios from "axios";

import {
    X,
    UserPlus,
    Eye,
    EyeOff,
    ShieldCheck,
    UserRound,
    AlertCircle,
    LoaderCircle
} from "lucide-react";

import { usersService } from "../../services/users.service";

import type {
    User,
    UserRole
} from "../../types/user.types";

interface CreateUserModalProps {
    onClose: () => void;
    onCreated: (user: User) => void;
    onUnauthorized: () => void;
}

export default function CreateUserModal({
    onClose,
    onCreated,
    onUnauthorized
}: CreateUserModalProps) {

    const dialogRef =
        useRef<HTMLDialogElement>(null);

    // CAMPOS DO FORMULÁRIO

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    const [confirmPassword, setConfirmPassword] =
        useState("");

    const [role, setRole] =
        useState<UserRole>("USER");

    // ESTADOS DO MODAL

    const [showPassword, setShowPassword] =
        useState(false);

    const [isSaving, setIsSaving] =
        useState(false);

    const [error, setError] = useState("");

    // ABERTURA DO MODAL

    useEffect(() => {

        const dialog = dialogRef.current;

        dialog?.showModal();

        return () => dialog?.close();

    }, []);

    // CADASTRAR USUÁRIO

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {

        event.preventDefault();

        if (isSaving) return;

        setError("");

        const normalizedName = name.trim();

        const normalizedEmail =
            email.trim().toLowerCase();

        // VALIDAR CAMPOS OBRIGATÓRIOS

        if (
            !normalizedName ||
            !normalizedEmail ||
            !password ||
            !confirmPassword
        ) {
            setError(
                "Preencha todos os campos obrigatórios."
            );

            return;
        }

        // VALIDAR NOME

        if (normalizedName.length > 150) {
            setError(
                "O nome deve possuir até 150 caracteres."
            );

            return;
        }

        // VALIDAR EMAIL

        if (
            normalizedEmail.length > 150 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
                normalizedEmail
            )
        ) {
            setError("Informe um email válido.");

            return;
        }

        // VALIDAR SENHA

        if (
            [...password.trim()].length < 15 ||
            new TextEncoder().encode(password).length > 72
        ) {
            setError(
                "A senha deve possuir pelo menos 15 caracteres e no máximo 72 bytes."
            );

            return;
        }

        // CONFIRMAR SENHA

        if (password !== confirmPassword) {

            setError("As senhas não coincidem.");

            return;
        }

        // VALIDAR PERFIL

        if (role !== "USER" && role !== "ADMIN") {

            setError("Selecione um perfil válido.");

            return;
        }

        // ENVIAR REQUISIÇÃO

        try {

            setIsSaving(true);

            const newUser =
                await usersService.create({
                    name: normalizedName,
                    email: normalizedEmail,
                    password,
                    role
                });

            onCreated(newUser);

        } catch (error) {

            if (axios.isAxiosError(error)) {

                const status = error.response?.status;

                // SESSÃO INVALIDADA

                if (status === 401) {

                    onUnauthorized();

                    return;
                }

                // SEM PERMISSÃO

                if (status === 403) {

                    setError(
                        "Você não possui permissão para cadastrar usuários."
                    );

                    return;
                }

                // EMAIL DUPLICADO

                if (status === 409) {

                    setError(
                        "Este email já está cadastrado na plataforma."
                    );

                    return;
                }

                // DEMAIS ERROS DA API

                setError(
                    error.response?.data?.message ||
                    "Não foi possível cadastrar o usuário."
                );

            } else {

                setError(
                    "Ocorreu um erro inesperado."
                );
            }

        } finally {

            setIsSaving(false);
        }
    }

    return (

        <dialog
            ref={dialogRef}
            className="users-modal"
            aria-labelledby="create-user-title"
            onCancel={(event) => {

                event.preventDefault();

                if (!isSaving) {
                    onClose();
                }
            }}
        >

            {/* CABEÇALHO DO MODAL */}

            <div className="users-modal-header">

                <div className="users-modal-icon">
                    <UserPlus size={25} />
                </div>

                <button
                    type="button"
                    className="users-modal-close"
                    onClick={onClose}
                    disabled={isSaving}
                    aria-label="Fechar modal"
                >
                    <X size={22} />
                </button>

            </div>

            {/* TÍTULO */}

            <div className="users-modal-title">

                <h2 id="create-user-title">
                    Novo usuário
                </h2>

                <p>
                    Cadastre um novo membro da sua equipe
                    e defina suas permissões de acesso
                    ao OmniAI.
                </p>

            </div>

            {/* MENSAGEM DE ERRO */}

            {error && (

                <div
                    className="users-feedback users-error"
                    role="alert"
                >
                    <AlertCircle size={19} />

                    <span>{error}</span>
                </div>

            )}

            {/* FORMULÁRIO */}

            <form onSubmit={handleSubmit}>

                {/* NOME */}

                <div className="form-group">

                    <label
                        htmlFor="create-name"
                        className="form-label"
                    >
                        Nome completo *
                    </label>

                    <input
                        id="create-name"
                        type="text"
                        className="form-input"
                        placeholder="Digite o nome completo"
                        autoComplete="off"
                        value={name}
                        onChange={(event) =>
                            setName(event.target.value)
                        }
                        maxLength={150}
                        disabled={isSaving}
                        required
                    />

                </div>

                {/* EMAIL */}

                <div className="form-group">

                    <label
                        htmlFor="create-email"
                        className="form-label"
                    >
                        Email corporativo *
                    </label>

                    <input
                        id="create-email"
                        type="email"
                        className="form-input"
                        placeholder="usuario@empresa.com"
                        autoComplete="off"
                        value={email}
                        onChange={(event) =>
                            setEmail(event.target.value)
                        }
                        maxLength={150}
                        disabled={isSaving}
                        required
                    />

                </div>

                {/* SENHA */}

                <div className="form-group">

                    <label
                        htmlFor="create-password"
                        className="form-label"
                    >
                        Senha *
                    </label>

                    <div className="users-password-wrapper">

                        <input
                            id="create-password"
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
                                setShowPassword(
                                    (previous) => !previous
                                )
                            }
                            disabled={isSaving}
                            aria-label={
                                showPassword
                                    ? "Ocultar senha"
                                    : "Mostrar senha"
                            }
                        >

                            {showPassword ? (
                                <EyeOff size={19} />
                            ) : (
                                <Eye size={19} />
                            )}

                        </button>

                    </div>

                </div>

                {/* CONFIRMAÇÃO DE SENHA */}

                <div className="form-group">

                    <label
                        htmlFor="create-confirm-password"
                        className="form-label"
                    >
                        Confirmar senha *
                    </label>

                    <input
                        id="create-confirm-password"
                        type={
                            showPassword
                                ? "text"
                                : "password"
                        }
                        className="form-input"
                        placeholder="Digite a senha novamente"
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(event) =>
                            setConfirmPassword(
                                event.target.value
                            )
                        }
                        maxLength={72}
                        disabled={isSaving}
                        required
                    />

                </div>

                {/* PERFIL DE ACESSO */}

                <div className="form-group">

                    <label
                        htmlFor="create-role"
                        className="form-label"
                    >
                        Perfil de acesso *
                    </label>

                    <select
                        id="create-role"
                        className="form-input"
                        value={role}
                        onChange={(event) =>
                            setRole(
                                event.target.value as UserRole
                            )
                        }
                        disabled={isSaving}
                        required
                    >

                        <option value="USER">
                            Colaborador
                        </option>

                        <option value="ADMIN">
                            Administrador
                        </option>

                    </select>

                </div>

                {/* DESCRIÇÃO DAS PERMISSÕES */}

                <div className="users-role-description">

                    {role === "ADMIN" ? (

                        <>
                            <ShieldCheck size={22} />

                            <div>

                                <strong>
                                    Administrador
                                </strong>

                                <p>
                                    Possui acesso à área
                                    administrativa e ao
                                    gerenciamento de usuários
                                    e dados da empresa.
                                </p>

                            </div>
                        </>

                    ) : (

                        <>
                            <UserRound size={22} />

                            <div>

                                <strong>
                                    Colaborador
                                </strong>

                                <p>
                                    Possui acesso à área
                                    do usuário, sem permissões
                                    para gerenciar colaboradores
                                    ou dados administrativos.
                                </p>

                            </div>
                        </>

                    )}

                </div>

                {/* BOTÕES */}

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

                            <UserPlus size={18} />

                        )}

                        {isSaving
                            ? "Cadastrando..."
                            : "Cadastrar usuário"}

                    </button>

                </div>

            </form>

        </dialog>
    );
}
