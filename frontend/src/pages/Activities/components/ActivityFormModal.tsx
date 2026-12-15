
import {
    useEffect,
    useRef,
    useState,
    type FormEvent
} from "react";

import axios from "axios";

import {
    ClipboardList,
    X,
    Save,
    Search,
    LoaderCircle,
    Lock
} from "lucide-react";

import { activitiesService } from "../../../services/activities.service";
import { usersService } from "../../../services/users.service";

import type { User } from "../../../types/user.types";

import type {
    ActivityDetails,
    ActivityPriority,
    CreateActivity
} from "../../../types/activity.types";

interface Props {
    activity?: ActivityDetails;
    onClose: () => void;
    onSaved: (activity: ActivityDetails) => void;
}

function toLocalDateTime(value?: string | null): string {

    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    return new Date(
        date.getTime() -
        date.getTimezoneOffset() * 60000
    ).toISOString().slice(0, 16);
}

export default function ActivityFormModal({
    activity,
    onClose,
    onSaved
}: Props) {

    const dialogRef = useRef<HTMLDialogElement>(null);

    const [title, setTitle] = useState(
        activity?.title ?? ""
    );

    const [description, setDescription] = useState(
        activity?.description ?? ""
    );

    const [category, setCategory] = useState(
        activity?.category ?? ""
    );

    const [priority, setPriority] =
        useState<ActivityPriority>(
            activity?.priority ?? "NORMAL"
        );

    const [dueAt, setDueAt] = useState(
        toLocalDateTime(activity?.dueAt)
    );

    const [responsibleIds, setResponsibleIds] =
        useState<number[]>(
            activity?.responsibles.map(
                item => item.userId
            ) ?? []
        );

    const [users, setUsers] = useState<User[]>([]);
    const [search, setSearch] = useState("");
    const [loadingUsers, setLoadingUsers] = useState(true);
    const [usersError, setUsersError] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const lockedIds =
        activity?.responsibles
            .filter(item => item.status !== "PENDENTE")
            .map(item => item.userId) ?? [];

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
                        "Não foi possível carregar os usuários."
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

    const unavailableResponsibles =
        activity?.responsibles.filter(item =>
            !users.some(user => user.id === item.userId)
        ) ?? [];

    function toggleResponsible(id: number) {

        if (lockedIds.includes(id)) return;

        setResponsibleIds(previous =>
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

            setError(
                "Informe um título válido de até 200 caracteres."
            );

            return;
        }

        if (description.trim().length > 10000) {

            setError(
                "A descrição deve possuir até 10.000 caracteres."
            );

            return;
        }

        if (category.trim().length > 100) {

            setError(
                "A categoria deve possuir até 100 caracteres."
            );

            return;
        }

        if (loadingUsers || usersError) {

            setError(
                "A lista de responsáveis não está disponível."
            );

            return;
        }

        if (
            responsibleIds.length === 0 ||
            responsibleIds.length > 1000
        ) {

            setError(
                "Selecione entre 1 e 1.000 responsáveis."
            );

            return;
        }

        if (
            responsibleIds.some(id =>
                !users.some(user => user.id === id)
            )
        ) {

            setError(
                "Existem responsáveis inativos ou indisponíveis. " +
                "Revise a seleção antes de salvar."
            );

            return;
        }

        let deadline: string | null = null;

        if (dueAt) {

            const date = new Date(dueAt);

            if (
                Number.isNaN(date.getTime()) ||
                date.getTime() <= Date.now() ||
                date.getTime() > 2147483647000
            ) {

                setError(
                    "Informe um prazo futuro e válido."
                );

                return;
            }

            deadline = date.toISOString();
        }

        const data: CreateActivity = {
            title: title.trim(),
            description: description.trim() || null,
            category: category.trim() || null,
            priority,
            dueAt: deadline,
            responsibleIds
        };

        setSaving(true);

        try {

            const result = activity
                ? await activitiesService.update(
                    activity.id,
                    data
                )
                : await activitiesService.create(data);

            onSaved(result);

        } catch (err) {

            setError(
                axios.isAxiosError(err)
                    ? err.response?.data?.message ??
                        "Não foi possível salvar a atividade."
                    : "Erro inesperado."
            );

        } finally {

            setSaving(false);
        }
    }

    return (
        <dialog
            ref={dialogRef}
            className="act-modal"
            aria-label={activity ? "Editar atividade" : "Nova atividade"}
            onCancel={event => {
                event.preventDefault();
                if (!saving) onClose();
            }}
        >

            <header className="act-modal-header">

                <div className="act-modal-icon">
                    <ClipboardList size={24} />
                </div>

                <div>
                    <h2>
                        {activity
                            ? "Editar atividade"
                            : "Nova atividade"}
                    </h2>

                    <p>Configure a tarefa e seus responsáveis.</p>
                </div>

                <button
                    type="button"
                    className="act-icon-button"
                    aria-label="Fechar"
                    disabled={saving}
                    onClick={onClose}
                >
                    <X size={22} />
                </button>

            </header>

            <form
                className="act-form"
                onSubmit={handleSubmit}
            >

                {error && (
                    <div className="act-error" role="alert">
                        {error}
                    </div>
                )}

                <fieldset disabled={saving}>

                    <label className="act-field">

                        <span>Título da atividade *</span>

                        <input
                            required
                            maxLength={200}
                            value={title}
                            placeholder="Ex.: Elaborar relatório mensal"
                            onChange={event =>
                                setTitle(event.target.value)
                            }
                        />

                        <small>{title.length}/200</small>

                    </label>

                    <label className="act-field">

                        <span>Descrição</span>

                        <textarea
                            rows={5}
                            maxLength={10000}
                            value={description}
                            placeholder="Descreva o que precisa ser realizado..."
                            onChange={event =>
                                setDescription(event.target.value)
                            }
                        />

                        <small>{description.length}/10000</small>

                    </label>

                    <div className="act-form-grid">

                        <label className="act-field">

                            <span>Categoria</span>

                            <input
                                maxLength={100}
                                value={category}
                                placeholder="Ex.: Administrativo"
                                onChange={event =>
                                    setCategory(event.target.value)
                                }
                            />

                        </label>

                        <label className="act-field">

                            <span>Prioridade</span>

                            <select
                                value={priority}
                                onChange={event =>
                                    setPriority(
                                        event.target.value as ActivityPriority
                                    )
                                }
                            >
                                <option value="BAIXA">Baixa</option>
                                <option value="NORMAL">Normal</option>
                                <option value="ALTA">Alta</option>
                                <option value="URGENTE">Urgente</option>
                            </select>

                        </label>

                    </div>

                    <label className="act-field">

                        <span>Prazo de conclusão (opcional)</span>

                        <input
                            type="datetime-local"
                            value={dueAt}
                            onChange={event =>
                                setDueAt(event.target.value)
                            }
                        />

                    </label>

                    <div className="act-responsible-section">

                        <div className="act-responsible-header">

                            <strong>Responsáveis *</strong>

                            <small>
                                {responsibleIds.length} selecionado(s)
                            </small>

                        </div>

                        <div className="act-search">

                            <Search size={18} />

                            <input
                                aria-label="Pesquisar responsáveis"
                                value={search}
                                placeholder="Pesquisar colaborador..."
                                onChange={event =>
                                    setSearch(event.target.value)
                                }
                            />

                        </div>

                        {activity && lockedIds.length > 0 && (

                            <div className="act-info">

                                Responsáveis que já iniciaram a
                                atividade não podem ser removidos.

                            </div>

                        )}

                        <div className="act-responsible-list">

                            {loadingUsers && (
                                <p>Carregando usuários...</p>
                            )}

                            {usersError && (
                                <p className="act-error">
                                    {usersError}
                                </p>
                            )}

                            {!loadingUsers &&
                                !usersError &&
                                filteredUsers.length === 0 && (
                                    <p>Nenhum usuário encontrado.</p>
                                )
                            }

                            {filteredUsers.map(user => {

                                const locked =
                                    lockedIds.includes(user.id);

                                return (

                                    <label
                                        key={user.id}
                                        className="act-responsible-option"
                                    >

                                        <input
                                            type="checkbox"
                                            checked={
                                                responsibleIds.includes(user.id)
                                            }
                                            disabled={locked}
                                            onChange={() =>
                                                toggleResponsible(user.id)
                                            }
                                        />

                                        <div className="act-avatar">
                                            {user.name.charAt(0).toUpperCase()}
                                        </div>

                                        <div className="act-person-info">

                                            <strong>{user.name}</strong>

                                            <small>{user.email}</small>

                                        </div>

                                        {locked ? (
                                            <Lock size={16} />
                                        ) : (
                                            <span className="act-role">
                                                {user.role === "ADMIN"
                                                    ? "Admin"
                                                    : "Colaborador"}
                                            </span>
                                        )}

                                    </label>

                                );
                            })}

                        </div>

                        {!loadingUsers &&
                            !usersError &&
                            unavailableResponsibles.length > 0 && (

                                <div className="act-info">

                                    <strong>
                                        Responsáveis indisponíveis
                                    </strong>

                                    {unavailableResponsibles.map(item => (

                                        <label
                                            className="act-responsible-option"
                                            key={item.id}
                                        >

                                            <input
                                                type="checkbox"
                                                checked={
                                                    responsibleIds.includes(
                                                        item.userId
                                                    )
                                                }
                                                disabled={
                                                    lockedIds.includes(
                                                        item.userId
                                                    )
                                                }
                                                onChange={() =>
                                                    toggleResponsible(
                                                        item.userId
                                                    )
                                                }
                                            />

                                            <div className="act-person-info">

                                                <strong>
                                                    {item.userName}
                                                </strong>

                                                <small>
                                                    Usuário inativo ou indisponível
                                                </small>

                                            </div>

                                            {lockedIds.includes(item.userId) && (
                                                <Lock size={16} />
                                            )}

                                        </label>

                                    ))}

                                </div>

                            )}

                    </div>

                    {!activity && (

                        <div className="act-info">

                            Os responsáveis receberão uma notificação
                            assim que a atividade for criada.

                        </div>

                    )}

                </fieldset>

                <footer className="act-modal-actions">

                    <button
                        type="button"
                        className="act-button act-button-secondary"
                        disabled={saving}
                        onClick={onClose}
                    >
                        Cancelar
                    </button>

                    <button
                        type="submit"
                        className="act-button act-button-primary"
                        disabled={saving || loadingUsers || !!usersError}
                    >

                        {saving
                            ? <LoaderCircle className="act-spinner" size={18} />
                            : <Save size={18} />}

                        {saving
                            ? "Salvando..."
                            : activity
                                ? "Salvar alterações"
                                : "Criar atividade"}

                    </button>

                </footer>

            </form>

        </dialog>
    );
}
