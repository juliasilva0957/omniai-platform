
import {
    useEffect,
    useRef,
    useState,
    type FormEvent
} from "react";

import axios from "axios";

import {
    Megaphone,
    X,
    Save,
    Search,
    LoaderCircle
} from "lucide-react";

import { announcementsService } from "../../../services/announcements.service";
import { usersService } from "../../../services/users.service";

import type { User } from "../../../types/user.types";

import type {
    AnnouncementDetails,
    AnnouncementPriority,
    AnnouncementScope,
    CreateAnnouncement
} from "../../../types/announcement.types";

interface Props {
    announcement?: AnnouncementDetails;
    onClose: () => void;
    onSaved: (announcement: AnnouncementDetails) => void;
}

function toLocalDateTime(value?: string | null): string {

    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    const localDate = new Date(
        date.getTime() -
        date.getTimezoneOffset() * 60000
    );

    return localDate.toISOString().slice(0, 16);
}

export default function AnnouncementFormModal({
    announcement,
    onClose,
    onSaved
}: Props) {

    const dialogRef = useRef<HTMLDialogElement>(null);

    const [title, setTitle] = useState(
        announcement?.title ?? ""
    );

    const [content, setContent] = useState(
        announcement?.content ?? ""
    );

    const [priority, setPriority] =
        useState<AnnouncementPriority>(
            announcement?.priority ?? "NORMAL"
        );

    const [scope, setScope] =
        useState<AnnouncementScope>(
            announcement?.scope ?? "TODOS"
        );

    const [expiresAt, setExpiresAt] = useState(
        toLocalDateTime(announcement?.expiresAt)
    );

    const [recipientIds, setRecipientIds] =
        useState<number[]>(
            announcement?.recipients.map(
                recipient => recipient.userId
            ) ?? []
        );

    const [users, setUsers] = useState<User[]>([]);
    const [search, setSearch] = useState("");
    const [loadingUsers, setLoadingUsers] = useState(true);
    const [usersError, setUsersError] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {

        const dialog = dialogRef.current;

        dialog?.showModal();

        return () => dialog?.close();

    }, []);

    useEffect(() => {

        let active = true;

        usersService.getAll()
            .then(result => {

                if (!active) return;

                setUsers(
                    result.filter(
                        user => user.status === "ATIVO"
                    )
                );
            })
            .catch(() => {

                if (active) {
                    setUsersError(
                        "Não foi possível carregar os destinatários."
                    );
                }
            })
            .finally(() => {

                if (active) setLoadingUsers(false);
            });

        return () => {
            active = false;
        };

    }, []);

    const filteredUsers = users.filter(user =>
        `${user.name} ${user.email}`
            .toLowerCase()
            .includes(search.toLowerCase())
    );

    const activeRecipientIds = recipientIds.filter(
        id => users.some(user => user.id === id)
    );

    function toggleRecipient(id: number) {

        setRecipientIds(previous =>
            previous.includes(id)
                ? previous.filter(item => item !== id)
                : [...previous, id]
        );
    }

    async function handleSubmit(event: FormEvent) {

        event.preventDefault();

        if (saving) return;

        setError("");

        if (!title.trim() || title.trim().length > 200) {
            setError("Informe um título de até 200 caracteres.");
            return;
        }

        if (!content.trim() || content.trim().length > 10000) {
            setError("Informe um conteúdo de até 10.000 caracteres.");
            return;
        }

        if (scope === "ESPECIFICO") {

            if (loadingUsers || usersError) {
                setError("A lista de destinatários não está disponível.");
                return;
            }

            if (
                activeRecipientIds.length === 0 ||
                activeRecipientIds.length > 1000
            ) {
                setError("Selecione entre 1 e 1.000 destinatários ativos.");
                return;
            }
        }

        let expiration: string | null = null;

        if (expiresAt) {

            const date = new Date(expiresAt);

            if (
                Number.isNaN(date.getTime()) ||
                date.getTime() <= Date.now() ||
                date.getTime() > 2147483647000
            ) {
                setError("Informe uma data de expiração futura e válida.");
                return;
            }

            expiration = date.toISOString();
        }

        const data: CreateAnnouncement = {
            title: title.trim(),
            content: content.trim(),
            priority,
            scope,
            expiresAt: expiration,
            recipientIds:
                scope === "ESPECIFICO"
                    ? activeRecipientIds
                    : []
        };

        setSaving(true);

        try {

            const result = announcement
                ? await announcementsService.update(
                    announcement.id,
                    data
                )
                : await announcementsService.create(data);

            onSaved(result);

        } catch (err) {

            setError(
                axios.isAxiosError(err)
                    ? err.response?.data?.message ??
                        "Não foi possível salvar o aviso."
                    : "Erro inesperado ao salvar o aviso."
            );

        } finally {

            setSaving(false);
        }
    }

    return (
        <dialog
            ref={dialogRef}
            className="ann-modal"
            onCancel={event => {
                event.preventDefault();
                if (!saving) onClose();
            }}
        >
            <header className="ann-modal-header">

                <div className="ann-modal-icon">
                    <Megaphone size={24} />
                </div>

                <div>
                    <h2>
                        {announcement
                            ? "Editar aviso"
                            : "Novo aviso"}
                    </h2>

                    <p>Configure o comunicado da empresa.</p>
                </div>

                <button
                    type="button"
                    className="ann-icon-button"
                    aria-label="Fechar"
                    disabled={saving}
                    onClick={onClose}
                >
                    <X size={22} />
                </button>

            </header>

            <form
                className="ann-form"
                onSubmit={handleSubmit}
            >

                {error && (
                    <div className="ann-error" role="alert">
                        {error}
                    </div>
                )}

                <fieldset disabled={saving}>

                    <label className="ann-field">
                        <span>Título do aviso</span>

                        <input
                            required
                            maxLength={200}
                            value={title}
                            placeholder="Ex.: Reunião de planejamento"
                            onChange={event =>
                                setTitle(event.target.value)
                            }
                        />

                        <small>{title.length}/200</small>
                    </label>

                    <label className="ann-field">
                        <span>Conteúdo</span>

                        <textarea
                            required
                            rows={5}
                            maxLength={10000}
                            value={content}
                            placeholder="Escreva o comunicado..."
                            onChange={event =>
                                setContent(event.target.value)
                            }
                        />

                        <small>{content.length}/10000</small>
                    </label>

                    <div className="ann-form-grid">

                        <label className="ann-field">
                            <span>Prioridade</span>

                            <select
                                value={priority}
                                onChange={event =>
                                    setPriority(
                                        event.target.value as AnnouncementPriority
                                    )
                                }
                            >
                                <option value="BAIXA">Baixa</option>
                                <option value="NORMAL">Normal</option>
                                <option value="ALTA">Alta</option>
                                <option value="URGENTE">Urgente</option>
                            </select>
                        </label>

                        <label className="ann-field">
                            <span>Expiração (opcional)</span>

                            <input
                                type="datetime-local"
                                value={expiresAt}
                                onChange={event =>
                                    setExpiresAt(event.target.value)
                                }
                            />
                        </label>

                    </div>

                    <label className="ann-field">
                        <span>Destinatários</span>

                        <select
                            value={scope}
                            onChange={event =>
                                setScope(
                                    event.target.value as AnnouncementScope
                                )
                            }
                        >
                            <option value="TODOS">
                                Toda a empresa
                            </option>

                            <option value="ESPECIFICO">
                                Usuários específicos
                            </option>
                        </select>
                    </label>

                    {scope === "TODOS" && (
                        <div className="ann-info">
                            Todos os usuários ativos da empresa
                            receberão o aviso quando ele for publicado.
                        </div>
                    )}

                    {scope === "ESPECIFICO" && (
                        <div className="ann-recipient-section">

                            <div className="ann-recipient-header">
                                <strong>Selecionar usuários</strong>

                                <small>
                                    {activeRecipientIds.length} selecionados
                                </small>
                            </div>

                            <div className="ann-search">
                                <Search size={18} />

                                <input
                                    value={search}
                                    placeholder="Pesquisar usuário..."
                                    onChange={event =>
                                        setSearch(event.target.value)
                                    }
                                />
                            </div>

                            <div className="ann-recipient-list">

                                {loadingUsers && (
                                    <p>Carregando usuários...</p>
                                )}

                                {usersError && (
                                    <p className="ann-error">
                                        {usersError}
                                    </p>
                                )}

                                {!loadingUsers &&
                                    !usersError &&
                                    filteredUsers.length === 0 && (
                                        <p>Nenhum usuário encontrado.</p>
                                    )
                                }

                                {filteredUsers.map(user => (

                                    <label
                                        className="ann-recipient-option"
                                        key={user.id}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={
                                                recipientIds.includes(user.id)
                                            }
                                            onChange={() =>
                                                toggleRecipient(user.id)
                                            }
                                        />

                                        <div className="ann-avatar">
                                            {user.name.charAt(0).toUpperCase()}
                                        </div>

                                        <div>
                                            <strong>{user.name}</strong>
                                            <small>{user.email}</small>
                                        </div>

                                        <span className="ann-role">
                                            {user.role === "ADMIN"
                                                ? "Admin"
                                                : "Colaborador"}
                                        </span>
                                    </label>

                                ))}

                            </div>

                        </div>
                    )}

                </fieldset>

                <footer className="ann-modal-actions">

                    <button
                        type="button"
                        className="ann-button ann-button-secondary"
                        disabled={saving}
                        onClick={onClose}
                    >
                        Cancelar
                    </button>

                    <button
                        type="submit"
                        className="ann-button ann-button-primary"
                        disabled={saving}
                    >
                        {saving
                            ? <LoaderCircle className="ann-spinner" size={18} />
                            : <Save size={18} />}

                        {saving
                            ? "Salvando..."
                            : "Salvar rascunho"}
                    </button>

                </footer>

            </form>

        </dialog>
    );
}
