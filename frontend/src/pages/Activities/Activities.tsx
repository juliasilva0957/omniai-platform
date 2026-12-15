
import {
    useCallback,
    useEffect,
    useRef,
    useState
} from "react";

import axios from "axios";

import {
    ClipboardList,
    Plus,
    Clock,
    PlayCircle,
    CheckCircle2,
    AlertCircle,
    Ban,
    Search,
    RefreshCw,
    Eye,
    Pencil,
    LoaderCircle
} from "lucide-react";

import { activitiesService } from "../../services/activities.service";

import type {
    Activity,
    ActivityDetails,
    ActivityStatus,
    ActivityPriority
} from "../../types/activity.types";

import ActivityFormModal from "./components/ActivityFormModal";
import ActivityDetailsModal from "./components/ActivityDetailsModal";
import ActivityActionModal from "./components/ActivityActionModal";

import "./Activities.css";

type ModalState =
    | { type: "CREATE" }
    | {
        type: "EDIT";
        activity: ActivityDetails;
    }
    | {
        type: "DETAILS";
        activity: ActivityDetails;
    }
    | {
        type: "CANCEL";
        activity: Activity;
    }
    | null;

type StatusFilter =
    | ActivityStatus
    | "TODAS"
    | "ATRASADAS";

function formatDate(value: string | null): string {

    if (!value) return "Sem prazo";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "Não informado"
        : date.toLocaleDateString("pt-BR");
}

function getErrorMessage(error: unknown): string {

    if (axios.isAxiosError(error)) {

        return error.response?.data?.message ??
            "Não foi possível conectar ao servidor.";
    }

    return "Ocorreu um erro inesperado.";
}

export default function Activities() {

    const [activities, setActivities] =
        useState<Activity[]>([]);

    const [loading, setLoading] = useState(true);
    const [opening, setOpening] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [search, setSearch] = useState("");

    const [statusFilter, setStatusFilter] =
        useState<StatusFilter>("TODAS");

    const [priorityFilter, setPriorityFilter] =
        useState<ActivityPriority | "TODAS">("TODAS");

    const [categoryFilter, setCategoryFilter] =
        useState("");

    const [modal, setModal] =
        useState<ModalState>(null);

    const requestId = useRef(0);
    const mounted = useRef(false);

    const loadActivities = useCallback(async () => {
        setLoading(true);
        setError("");

        const currentRequest = ++requestId.current;

        try {

            const result =
                await activitiesService.getAll();

            if (currentRequest === requestId.current) {

                setActivities(result);
            }

        } catch (err) {

            if (currentRequest === requestId.current) {

                setError(getErrorMessage(err));
            }

        } finally {

            if (currentRequest === requestId.current) {

                setLoading(false);
            }
        }

    }, []);

    useEffect(() => {

        let active = true;
        mounted.current = true;

        queueMicrotask(() => {
            if (active) void loadActivities();
        });

        return () => {
            active = false;
            mounted.current = false;
            requestId.current += 1;
        };

    }, [loadActivities]);

    const metrics = {

        total: activities.length,

        pending: activities.filter(
            item => item.status === "PENDENTE"
        ).length,

        inProgress: activities.filter(
            item => item.status === "EM_ANDAMENTO"
        ).length,

        completed: activities.filter(
            item => item.status === "CONCLUIDA"
        ).length,

        overdue: activities.filter(
            item => item.isOverdue
        ).length,

        cancelled: activities.filter(
            item => item.status === "CANCELADA"
        ).length
    };

    const cards = [
        {
            title: "Total de atividades",
            value: metrics.total,
            icon: ClipboardList,
            variant: "purple",
            filter: "TODAS"
        },
        {
            title: "Pendentes",
            value: metrics.pending,
            icon: Clock,
            variant: "yellow",
            filter: "PENDENTE"
        },
        {
            title: "Em andamento",
            value: metrics.inProgress,
            icon: PlayCircle,
            variant: "pink",
            filter: "EM_ANDAMENTO"
        },
        {
            title: "Concluídas",
            value: metrics.completed,
            icon: CheckCircle2,
            variant: "green",
            filter: "CONCLUIDA"
        },
        {
            title: "Atrasadas",
            value: metrics.overdue,
            icon: AlertCircle,
            variant: "red",
            filter: "ATRASADAS"
        },
        {
            title: "Canceladas",
            value: metrics.cancelled,
            icon: Ban,
            variant: "gray",
            filter: "CANCELADA"
        }
    ] as const;

    const categories = Array.from(
        new Set(
            activities
                .map(item => item.category)
                .filter(
                    (category): category is string =>
                        !!category
                )
        )
    ).sort((a, b) => a.localeCompare(b, "pt-BR"));

    const filteredActivities = activities
        .filter(item => {

            const matchesSearch =
                `${item.title} ${item.description ?? ""} ${item.category ?? ""} ${item.creatorName}`
                    .toLowerCase()
                    .includes(search.trim().toLowerCase());

            const matchesStatus =
                statusFilter === "TODAS" ||
                (
                    statusFilter === "ATRASADAS"
                        ? item.isOverdue
                        : item.status === statusFilter
                );

            const matchesPriority =
                priorityFilter === "TODAS" ||
                item.priority === priorityFilter;

            const matchesCategory =
                !categoryFilter ||
                item.category === categoryFilter;

            return (
                matchesSearch &&
                matchesStatus &&
                matchesPriority &&
                matchesCategory
            );
        })
        .sort((a, b) => {

            if (a.isOverdue !== b.isOverdue) {

                return Number(b.isOverdue) -
                    Number(a.isOverdue);
            }

            return new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime() ||
                b.id - a.id;
        });

    async function openActivity(
        id: number,
        type: "DETAILS" | "EDIT"
    ) {

        if (opening) return;

        setOpening(true);
        setError("");
        setSuccess("");

        try {

            const result =
                await activitiesService.getById(id);

            if (!mounted.current) return;

            if (
                type === "EDIT" &&
                (
                    result.status === "CONCLUIDA" ||
                    result.status === "CANCELADA"
                )
            ) {

                setError(
                    "Atividades finalizadas não podem ser editadas."
                );

                void loadActivities();

                return;
            }

            setModal({
                type,
                activity: result
            });

        } catch (err) {

            if (mounted.current) {

                setError(getErrorMessage(err));
            }

        } finally {

            if (mounted.current) {

                setOpening(false);
            }
        }
    }

    function updateLocalActivity(result: ActivityDetails) {

        setActivities(previous => {

            const exists = previous.some(
                item => item.id === result.id
            );

            return exists
                ? previous.map(item =>
                    item.id === result.id
                        ? result
                        : item
                )
                : [result, ...previous];
        });
    }

    function handleSaved(result: ActivityDetails) {

        updateLocalActivity(result);

        setModal(null);

        setSuccess("Atividade salva com sucesso.");

        void loadActivities();
    }

    function handleCancelled(result: ActivityDetails) {

        updateLocalActivity(result);

        setModal(null);

        setSuccess("Atividade cancelada com sucesso.");

        void loadActivities();
    }

    function clearFilters() {

        setSearch("");
        setStatusFilter("TODAS");
        setPriorityFilter("TODAS");
        setCategoryFilter("");
    }

    const busy = loading || opening;

    return (
        <main className="act-page">

            <header className="act-page-header">

                <div>

                    <span className="act-eyebrow">
                        GESTÃO DE PRODUTIVIDADE
                    </span>

                    <h1>Central de atividades</h1>

                    <p>
                        Gerencie tarefas, responsáveis,
                        prazos e indicadores de execução.
                    </p>

                </div>

                <div className="act-header-actions">

                    <button
                        type="button"
                        className="act-button act-button-secondary"
                        disabled={busy}
                        onClick={() => void loadActivities()}
                    >

                        <RefreshCw
                            size={18}
                            className={loading ? "act-spinner" : ""}
                        />

                        Atualizar

                    </button>

                    <button
                        type="button"
                        className="act-button act-button-primary"
                        disabled={busy}
                        onClick={() => {

                            setError("");
                            setSuccess("");
                            setModal({ type: "CREATE" });
                        }}
                    >
                        <Plus size={20} />
                        Nova atividade
                    </button>

                </div>

            </header>

            <section className="act-stats-grid">

                {cards.map(card => {

                    const Icon = card.icon;

                    return (

                        <button
                            type="button"
                            key={card.title}
                            className={
                                `act-stat-card ${
                                    statusFilter === card.filter
                                        ? "act-stat-selected"
                                        : ""
                                }`
                            }
                            aria-pressed={
                                statusFilter === card.filter
                            }
                            onClick={() =>
                                setStatusFilter(card.filter)
                            }
                        >

                            <div className={
                                `act-stat-icon act-icon-${card.variant}`
                            }>
                                <Icon size={24} />
                            </div>

                            <div>

                                <span>{card.title}</span>

                                <strong>
                                    {loading ? "—" : card.value}
                                </strong>

                            </div>

                        </button>

                    );
                })}

            </section>

            {error && (

                <div className="act-error act-feedback" role="alert">

                    <AlertCircle size={20} />

                    <span>{error}</span>

                </div>

            )}

            {success && (

                <div className="act-success act-feedback" role="status">

                    <CheckCircle2 size={20} />

                    <span>{success}</span>

                </div>

            )}

            <section className="act-table-card">

                <header className="act-table-header">

                    <div>

                        <h2>Atividades da empresa</h2>

                        <p>Acompanhe todas as tarefas cadastradas.</p>

                    </div>

                    <span>
                        {filteredActivities.length} registro(s)
                    </span>

                </header>

                <div className="act-filters">

                    <div className="act-search">

                        <Search size={19} />

                        <input
                            aria-label="Pesquisar atividades"
                            placeholder="Pesquisar atividade..."
                            value={search}
                            onChange={event =>
                                setSearch(event.target.value)
                            }
                        />

                    </div>

                    <select
                        aria-label="Filtrar situação"
                        value={statusFilter}
                        onChange={event =>
                            setStatusFilter(
                                event.target.value as StatusFilter
                            )
                        }
                    >
                        <option value="TODAS">Todas as situações</option>
                        <option value="PENDENTE">Pendentes</option>
                        <option value="EM_ANDAMENTO">Em andamento</option>
                        <option value="CONCLUIDA">Concluídas</option>
                        <option value="CANCELADA">Canceladas</option>
                        <option value="ATRASADAS">Atrasadas</option>
                    </select>

                    <select
                        aria-label="Filtrar prioridade"
                        value={priorityFilter}
                        onChange={event =>
                            setPriorityFilter(
                                event.target.value as ActivityPriority | "TODAS"
                            )
                        }
                    >
                        <option value="TODAS">Todas as prioridades</option>
                        <option value="BAIXA">Baixa</option>
                        <option value="NORMAL">Normal</option>
                        <option value="ALTA">Alta</option>
                        <option value="URGENTE">Urgente</option>
                    </select>

                    <select
                        aria-label="Filtrar categoria"
                        value={categoryFilter}
                        onChange={event =>
                            setCategoryFilter(event.target.value)
                        }
                    >

                        <option value="">Todas as categorias</option>

                        {categories.map(category => (

                            <option
                                key={category}
                                value={category}
                            >
                                {category}
                            </option>

                        ))}

                    </select>

                </div>

                {loading ? (

                    <div className="act-empty">

                        <LoaderCircle
                            size={32}
                            className="act-spinner"
                        />

                        <p>Carregando atividades...</p>

                    </div>

                ) : filteredActivities.length === 0 ? (

                    <div className="act-empty">

                        <ClipboardList size={42} />

                        <h3>
                            {error
                                ? "Não foi possível carregar as atividades"
                                : "Nenhuma atividade encontrada"}
                        </h3>

                        <p>
                            Crie uma atividade ou revise os filtros.
                        </p>

                        <button
                            type="button"
                            className="act-button act-button-secondary"
                            onClick={clearFilters}
                        >
                            Limpar filtros
                        </button>

                    </div>

                ) : (

                    <div className="act-table-wrapper">

                        <table className="act-table">

                            <thead>

                                <tr>
                                    <th>Atividade</th>
                                    <th>Categoria</th>
                                    <th>Prioridade</th>
                                    <th>Situação</th>
                                    <th>Prazo</th>
                                    <th>Ações</th>
                                </tr>

                            </thead>

                            <tbody>

                                {filteredActivities.map(item => {

                                    const canEdit =
                                        item.status === "PENDENTE" ||
                                        item.status === "EM_ANDAMENTO";

                                    return (

                                        <tr key={item.id}>

                                            <td>

                                                <div className="act-table-title">

                                                    <div className="act-table-icon">
                                                        <ClipboardList size={19} />
                                                    </div>

                                                    <div>

                                                        <strong>
                                                            {item.title}
                                                        </strong>

                                                        <small>
                                                            Por {item.creatorName}
                                                        </small>

                                                    </div>

                                                </div>

                                            </td>

                                            <td>
                                                {item.category || "Sem categoria"}
                                            </td>

                                            <td>

                                                <span className={
                                                    `act-badge act-priority-${item.priority.toLowerCase()}`
                                                }>
                                                    {item.priority}
                                                </span>

                                            </td>

                                            <td>

                                                <div className="act-status-group">

                                                    <span className={
                                                        `act-badge act-status-${item.status.toLowerCase()}`
                                                    }>
                                                        {item.status.replaceAll("_", " ")}
                                                    </span>

                                                    {item.isOverdue && (

                                                        <span className="act-badge act-overdue">
                                                            ATRASADA
                                                        </span>

                                                    )}

                                                </div>

                                            </td>

                                            <td>

                                                <span className={
                                                    item.isOverdue
                                                        ? "act-date-overdue"
                                                        : ""
                                                }>
                                                    {formatDate(item.dueAt)}
                                                </span>

                                            </td>

                                            <td>

                                                <div className="act-table-actions">

                                                    <button
                                                        type="button"
                                                        className="act-icon-button"
                                                        title="Visualizar detalhes"
                                                        aria-label={`Visualizar ${item.title}`}
                                                        disabled={busy}
                                                        onClick={() =>
                                                            void openActivity(
                                                                item.id,
                                                                "DETAILS"
                                                            )
                                                        }
                                                    >
                                                        <Eye size={18} />
                                                    </button>

                                                    {canEdit && (

                                                        <>

                                                            <button
                                                                type="button"
                                                                className="act-icon-button"
                                                                title="Editar atividade"
                                                                aria-label={`Editar ${item.title}`}
                                                                disabled={busy}
                                                                onClick={() =>
                                                                    void openActivity(
                                                                        item.id,
                                                                        "EDIT"
                                                                    )
                                                                }
                                                            >
                                                                <Pencil size={18} />
                                                            </button>

                                                            <button
                                                                type="button"
                                                                className="act-icon-button act-cancel-button"
                                                                title="Cancelar atividade"
                                                                aria-label={`Cancelar ${item.title}`}
                                                                disabled={busy}
                                                                onClick={() => {

                                                                    setError("");
                                                                    setSuccess("");

                                                                    setModal({
                                                                        type: "CANCEL",
                                                                        activity: item
                                                                    });
                                                                }}
                                                            >
                                                                <Ban size={18} />
                                                            </button>

                                                        </>

                                                    )}

                                                </div>

                                            </td>

                                        </tr>

                                    );
                                })}

                            </tbody>

                        </table>

                    </div>

                )}

            </section>

            {modal?.type === "CREATE" && (

                <ActivityFormModal
                    onClose={() => setModal(null)}
                    onSaved={handleSaved}
                />

            )}

            {modal?.type === "EDIT" && (

                <ActivityFormModal
                    activity={modal.activity}
                    onClose={() => setModal(null)}
                    onSaved={handleSaved}
                />

            )}

            {modal?.type === "DETAILS" && (

                <ActivityDetailsModal
                    activity={modal.activity}
                    onClose={() => setModal(null)}
                />

            )}

            {modal?.type === "CANCEL" && (

                <ActivityActionModal
                    activity={modal.activity}
                    onClose={() => setModal(null)}
                    onSuccess={handleCancelled}
                />

            )}

        </main>
    );
}
