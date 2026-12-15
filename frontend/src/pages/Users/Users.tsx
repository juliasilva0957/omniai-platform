
import {
    useCallback,
    useEffect,
    useMemo,
    useState
} from "react";

import axios from "axios";

import { useNavigate } from "react-router-dom";

import {
    Users as UsersIcon,
    UserPlus,
    UserRound,
    ShieldCheck,
    UserCheck,
    UserX,
    Search,
    RefreshCw,
    AlertCircle,
    CheckCircle2,
    LoaderCircle,
    Pencil,
    KeyRound,
    Power,
    Trash2
} from "lucide-react";

import { useAuth } from "../../contexts/AuthContext";

import { usersService } from "../../services/users.service";

import type {
    User,
    UserRole,
    EditableUserStatus
} from "../../types/user.types";

import CreateUserModal from "./CreateUserModal";
import EditUserModal from "./EditUserModal";
import ResetPasswordModal from "./ResetPasswordModal";

import ConfirmActionModal, {
    type UserAction
} from "./ConfirmActionModal";

import "./Users.css";

type ActiveModal =
    | { type: "CREATE" }
    | { type: "EDIT"; user: User }
    | { type: "PASSWORD"; user: User }
    | {
        type: "CONFIRM";
        user: User;
        action: UserAction;
    }
    | null;

export default function Users() {

    const {
        user: authenticatedUser,
        logout
    } = useAuth();

    const navigate = useNavigate();

    const [users, setUsers] = useState<User[]>([]);

    const [search, setSearch] = useState("");

    const [roleFilter, setRoleFilter] =
        useState<"ALL" | UserRole>("ALL");

    const [statusFilter, setStatusFilter] =
        useState<"ALL" | EditableUserStatus>("ALL");

    const [isLoading, setIsLoading] = useState(true);

    const [modal, setModal] =
        useState<ActiveModal>(null);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // ENCERRAR SESSÃO

    const handleUnauthorized = useCallback(() => {

        logout();

        navigate("/login", {
            replace: true
        });

    }, [logout, navigate]);

    // CARREGAR USUÁRIOS

    const loadUsers = useCallback(async () => {
        setIsLoading(true);
        setError("");

        try {
            const data = await usersService.getAll();

            setUsers(data);

        } catch (error) {

            if (axios.isAxiosError(error)) {

                if (error.response?.status === 401) {
                    handleUnauthorized();
                    return;
                }

                setError(
                    error.response?.data?.message ||
                    "Não foi possível carregar os usuários."
                );

            } else {
                setError("Ocorreu um erro inesperado.");
            }

        } finally {
            setIsLoading(false);
        }

    }, [handleUnauthorized]);

    useEffect(() => {
        let active = true;
        queueMicrotask(() => {
            if (active) void loadUsers();
        });
        return () => { active = false; };
    }, [loadUsers]);

    // INDICADORES

    const totalUsers = users.length;

    const totalAdmins = users.filter(
        (user) =>
            user.role === "ADMIN" &&
            user.status === "ATIVO"
    ).length;

    const totalActive = users.filter(
        (user) => user.status === "ATIVO"
    ).length;

    const totalInactive = users.filter(
        (user) => user.status === "INATIVO"
    ).length;

    // FILTROS

    const filteredUsers = useMemo(() => {

        const normalizedSearch =
            search.trim().toLowerCase();

        return users.filter((user) => {

            const matchesSearch =
                user.name.toLowerCase()
                    .includes(normalizedSearch) ||
                user.email.toLowerCase()
                    .includes(normalizedSearch);

            const matchesRole =
                roleFilter === "ALL" ||
                user.role === roleFilter;

            const matchesStatus =
                statusFilter === "ALL" ||
                user.status === statusFilter;

            return (
                matchesSearch &&
                matchesRole &&
                matchesStatus
            );
        });

    }, [users, search, roleFilter, statusFilter]);

    // ABRIR E FECHAR MODAIS

    function openModal(nextModal: ActiveModal) {
        setSuccess("");
        setModal(nextModal);
    }

    function closeModal() {
        setModal(null);
    }

    // CADASTRO

    function handleUserCreated(newUser: User) {

        setUsers((previous) => [
            ...previous.filter(
                (user) => user.id !== newUser.id
            ),
            newUser
        ]);

        setSearch("");
        setRoleFilter("ALL");
        setStatusFilter("ALL");

        closeModal();

        setSuccess(
            `${newUser.name} cadastrado com sucesso!`
        );
    }

    // EDIÇÃO

    function handleUserUpdated(updatedUser: User) {

        setUsers((previous) =>
            previous.map((user) =>
                user.id === updatedUser.id
                    ? updatedUser
                    : user
            )
        );

        closeModal();

        // Atualiza a identidade exibida no AuthContext
        // através de um novo login.

        if (updatedUser.id === authenticatedUser?.id) {
            handleUnauthorized();
            return;
        }

        setSuccess(
            `${updatedUser.name} atualizado com sucesso!`
        );
    }

    // REDEFINIÇÃO DE SENHA

    function handlePasswordUpdated(targetUser: User) {

        closeModal();

        if (targetUser.id === authenticatedUser?.id) {
            handleUnauthorized();
            return;
        }

        setSuccess(
            `Senha de ${targetUser.name} redefinida com sucesso!`
        );
    }

    // ATIVAÇÃO, DESATIVAÇÃO E EXCLUSÃO

    function handleActionSuccess(
        targetUser: User,
        action: UserAction,
        updatedUser?: User
    ) {

        if (action === "DELETE") {

            setUsers((previous) =>
                previous.filter(
                    (user) => user.id !== targetUser.id
                )
            );

            setSuccess(
                `${targetUser.name} excluído com sucesso!`
            );

        } else if (updatedUser) {

            setUsers((previous) =>
                previous.map((user) =>
                    user.id === updatedUser.id
                        ? updatedUser
                        : user
                )
            );

            setSuccess(
                action === "ACTIVATE"
                    ? `${targetUser.name} ativado com sucesso!`
                    : `${targetUser.name} desativado com sucesso!`
            );
        }

        closeModal();
    }

    // INICIAIS DO AVATAR

    function getInitials(name: string): string {

        return name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part.charAt(0))
            .join("")
            .toUpperCase();
    }

    return (
        <main className="users-page">

            {/* CABEÇALHO */}

            <header className="users-page-header">

                <span className="users-eyebrow">
                    GESTÃO DE EQUIPE
                </span>

                <h1>Gerenciamento de Usuários</h1>

                <p>
                    Gerencie os colaboradores e as
                    permissões de acesso da sua empresa.
                </p>

            </header>

            {/* MENSAGENS */}

            {success && (
                <div
                    className="users-feedback users-success"
                    role="status"
                >
                    <CheckCircle2 size={20} />
                    <span>{success}</span>
                </div>
            )}

            {error && (
                <div
                    className="users-feedback users-error"
                    role="alert"
                >
                    <AlertCircle size={20} />
                    <span>{error}</span>
                </div>
            )}

            {/* INDICADORES */}

            <section className="users-stats-grid">

                <article className="users-stat-card">

                    <div className="users-stat-icon">
                        <UsersIcon size={24} />
                    </div>

                    <div>
                        <span>Total de usuários</span>

                        <h2>
                            {isLoading || error
                                ? "—"
                                : totalUsers}
                        </h2>

                        <p>Usuários cadastrados</p>
                    </div>

                </article>

                <article className="users-stat-card">

                    <div className="users-stat-icon users-admin-icon">
                        <ShieldCheck size={24} />
                    </div>

                    <div>
                        <span>Administradores</span>

                        <h2>
                            {isLoading || error
                                ? "—"
                                : totalAdmins}
                        </h2>

                        <p>Administradores ativos</p>
                    </div>

                </article>

                <article className="users-stat-card">

                    <div className="users-stat-icon users-active-icon">
                        <UserCheck size={24} />
                    </div>

                    <div>
                        <span>Usuários ativos</span>

                        <h2>
                            {isLoading || error
                                ? "—"
                                : totalActive}
                        </h2>

                        <p>Acesso permitido</p>
                    </div>

                </article>

                <article className="users-stat-card">

                    <div className="users-stat-icon users-inactive-icon">
                        <UserX size={24} />
                    </div>

                    <div>
                        <span>Usuários inativos</span>

                        <h2>
                            {isLoading || error
                                ? "—"
                                : totalInactive}
                        </h2>

                        <p>Acesso suspenso</p>
                    </div>

                </article>

            </section>

            {/* CARD DE USUÁRIOS */}

            <section className="users-table-card">

                <div className="users-table-header">

                    <div>
                        <h2>Usuários cadastrados</h2>

                        <p>
                            Consulte e gerencie os
                            membros da sua equipe.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() =>
                            openModal({ type: "CREATE" })
                        }
                        disabled={isLoading || Boolean(error)}
                    >
                        <UserPlus size={18} />
                        Novo usuário
                    </button>

                </div>

                {/* FILTROS */}

                <div className="users-filters">

                    <div className="users-search">

                        <Search size={19} />

                        <input
                            type="search"
                            className="form-input"
                            placeholder="Buscar por nome ou email..."
                            aria-label="Buscar usuários"
                            value={search}
                            onChange={(event) =>
                                setSearch(event.target.value)
                            }
                        />

                    </div>

                    <select
                        className="form-input users-role-filter"
                        aria-label="Filtrar por perfil"
                        value={roleFilter}
                        onChange={(event) =>
                            setRoleFilter(
                                event.target.value as
                                "ALL" | UserRole
                            )
                        }
                    >
                        <option value="ALL">
                            Todos os perfis
                        </option>

                        <option value="ADMIN">
                            Administradores
                        </option>

                        <option value="USER">
                            Colaboradores
                        </option>

                    </select>

                    <select
                        className="form-input users-status-filter"
                        aria-label="Filtrar por situação"
                        value={statusFilter}
                        onChange={(event) =>
                            setStatusFilter(
                                event.target.value as
                                "ALL" | EditableUserStatus
                            )
                        }
                    >
                        <option value="ALL">
                            Todas as situações
                        </option>

                        <option value="ATIVO">
                            Ativos
                        </option>

                        <option value="INATIVO">
                            Inativos
                        </option>

                    </select>

                    <button
                        type="button"
                        className="btn btn-outline users-refresh"
                        onClick={() => {
                            setSuccess("");
                            void loadUsers();
                        }}
                        disabled={isLoading}
                        title="Atualizar usuários"
                        aria-label="Atualizar usuários"
                    >
                        <RefreshCw
                            size={18}
                            className={
                                isLoading
                                    ? "users-spinner"
                                    : ""
                            }
                        />
                    </button>

                </div>

                {/* ESTADOS DA LISTAGEM */}

                {isLoading ? (

                    <div className="users-empty-state">

                        <LoaderCircle
                            size={32}
                            className="users-spinner"
                        />

                        <p>Carregando usuários...</p>

                    </div>

                ) : error ? (

                    <div className="users-empty-state">

                        <AlertCircle size={36} />

                        <h3>
                            Não foi possível carregar os dados
                        </h3>

                        <button
                            type="button"
                            className="btn btn-outline"
                            onClick={() => void loadUsers()}
                        >
                            Tentar novamente
                        </button>

                    </div>

                ) : filteredUsers.length === 0 ? (

                    <div className="users-empty-state">

                        <UsersIcon size={38} />

                        <h3>Nenhum usuário encontrado</h3>

                        <p>
                            Tente alterar os filtros
                            ou cadastrar um usuário.
                        </p>

                    </div>

                ) : (

                    <div className="users-table-wrapper">

                        <table className="users-table">

                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Nome</th>
                                    <th>Email</th>
                                    <th>Perfil</th>
                                    <th>Situação</th>
                                    <th>Ações</th>
                                </tr>
                            </thead>

                            <tbody>

                                {filteredUsers.map((user) => {

                                    const isCurrentUser =
                                        user.id ===
                                        authenticatedUser?.id;

                                    const isActive =
                                        user.status === "ATIVO";

                                    return (
                                        <tr key={user.id}>

                                            <td>
                                                <span className="users-id">
                                                    #{user.id}
                                                </span>
                                            </td>

                                            <td>

                                                <div className="users-person">

                                                    <div className="users-avatar">
                                                        {getInitials(user.name)}
                                                    </div>

                                                    <div className="users-person-info">

                                                        <strong>
                                                            {user.name}
                                                        </strong>

                                                        {isCurrentUser && (
                                                            <span className="users-current">
                                                                Sua conta
                                                            </span>
                                                        )}

                                                    </div>

                                                </div>

                                            </td>

                                            <td className="users-email">
                                                {user.email}
                                            </td>

                                            <td>

                                                <span
                                                    className={`users-role-badge ${user.role === "ADMIN"
                                                            ? "users-role-admin"
                                                            : "users-role-user"
                                                        }`}
                                                >
                                                    {user.role === "ADMIN"
                                                        ? <ShieldCheck size={14} />
                                                        : <UserRound size={14} />}

                                                    {user.role === "ADMIN"
                                                        ? "Administrador"
                                                        : "Colaborador"}
                                                </span>

                                            </td>

                                            <td>

                                                <span
                                                    className={`users-status-badge ${isActive
                                                            ? "users-status-active"
                                                            : "users-status-inactive"
                                                        }`}
                                                >
                                                    <span className="users-status-dot" />

                                                    {isActive
                                                        ? "Ativo"
                                                        : "Inativo"}
                                                </span>

                                            </td>

                                            <td>

                                                <div className="users-actions">

                                                    {/* EDITAR */}

                                                    <button
                                                        type="button"
                                                        className="users-action-btn users-action-edit"
                                                        title="Editar usuário"
                                                        aria-label={`Editar ${user.name}`}
                                                        onClick={() =>
                                                            openModal({
                                                                type: "EDIT",
                                                                user
                                                            })
                                                        }
                                                    >
                                                        <Pencil size={17} />
                                                    </button>

                                                    {/* REDEFINIR SENHA */}

                                                    <button
                                                        type="button"
                                                        className="users-action-btn users-action-password"
                                                        title="Redefinir senha"
                                                        aria-label={`Redefinir senha de ${user.name}`}
                                                        onClick={() =>
                                                            openModal({
                                                                type: "PASSWORD",
                                                                user
                                                            })
                                                        }
                                                    >
                                                        <KeyRound size={17} />
                                                    </button>

                                                    {/* ATIVAR / DESATIVAR */}

                                                    <button
                                                        type="button"
                                                        className={`users-action-btn ${isActive
                                                                ? "users-action-disable"
                                                                : "users-action-enable"
                                                            }`}
                                                        title={
                                                            isCurrentUser
                                                                ? "Você não pode desativar sua conta"
                                                                : isActive
                                                                    ? "Desativar usuário"
                                                                    : "Ativar usuário"
                                                        }
                                                        aria-label={
                                                            `${isActive
                                                                ? "Desativar"
                                                                : "Ativar"} ${user.name}`
                                                        }
                                                        disabled={isCurrentUser}
                                                        onClick={() =>
                                                            openModal({
                                                                type: "CONFIRM",
                                                                user,
                                                                action: isActive
                                                                    ? "DEACTIVATE"
                                                                    : "ACTIVATE"
                                                            })
                                                        }
                                                    >
                                                        <Power size={17} />
                                                    </button>

                                                    {/* EXCLUIR */}

                                                    <button
                                                        type="button"
                                                        className="users-action-btn users-action-delete"
                                                        title={
                                                            isCurrentUser
                                                                ? "Você não pode excluir sua conta"
                                                                : "Excluir usuário"
                                                        }
                                                        aria-label={`Excluir ${user.name}`}
                                                        disabled={isCurrentUser}
                                                        onClick={() =>
                                                            openModal({
                                                                type: "CONFIRM",
                                                                user,
                                                                action: "DELETE"
                                                            })
                                                        }
                                                    >
                                                        <Trash2 size={17} />
                                                    </button>

                                                </div>

                                            </td>

                                        </tr>
                                    );
                                })}

                            </tbody>

                        </table>

                    </div>
                )}

                {!isLoading && !error && (
                    <footer className="users-table-footer">

                        Exibindo {filteredUsers.length} de{" "}
                        {totalUsers} usuários

                    </footer>
                )}

            </section>

            {/* MODAL DE CADASTRO */}

            {modal?.type === "CREATE" && (
                <CreateUserModal
                    onClose={closeModal}
                    onCreated={handleUserCreated}
                    onUnauthorized={handleUnauthorized}
                />
            )}

            {/* MODAL DE EDIÇÃO */}

            {modal?.type === "EDIT" && (
                <EditUserModal
                    user={modal.user}
                    isCurrentUser={
                        modal.user.id ===
                        authenticatedUser?.id
                    }
                    onClose={closeModal}
                    onUpdated={handleUserUpdated}
                    onUnauthorized={handleUnauthorized}
                />
            )}

            {/* MODAL DE REDEFINIÇÃO DE SENHA */}

            {modal?.type === "PASSWORD" && (
                <ResetPasswordModal
                    user={modal.user}
                    onClose={closeModal}
                    onSuccess={() =>
                        handlePasswordUpdated(modal.user)
                    }
                    onUnauthorized={handleUnauthorized}
                />
            )}

            {/* MODAL DE CONFIRMAÇÃO */}

            {modal?.type === "CONFIRM" && (
                <ConfirmActionModal
                    user={modal.user}
                    action={modal.action}
                    onClose={closeModal}
                    onSuccess={(updatedUser) =>
                        handleActionSuccess(
                            modal.user,
                            modal.action,
                            updatedUser
                        )
                    }
                    onUnauthorized={handleUnauthorized}
                />
            )}

        </main>
    );
}
