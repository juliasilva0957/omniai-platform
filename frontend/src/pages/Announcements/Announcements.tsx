
import {
    useCallback,
    useEffect,
    useRef,
    useState
} from "react";

import axios from "axios";

import {
    Megaphone,
    Plus,
    Send,
    FileText,
    Archive,
    Search,
    RefreshCw,
    Eye,
    Pencil,
    Trash2,
    LoaderCircle,
    AlertCircle,
    CheckCircle2
} from "lucide-react";

import { announcementsService } from "../../services/announcements.service";

import type {
    Announcement,
    AnnouncementDetails,
    AnnouncementStatus,
    AnnouncementPriority
} from "../../types/announcement.types";

import AnnouncementFormModal from "./components/AnnouncementFormModal";

import AnnouncementDetailsModal from "./components/AnnouncementDetailsModal";

import AnnouncementActionModal, {
    type AnnouncementAction
} from "./components/AnnouncementActionModal";

import "./Announcements.css";

type ModalState =
    | { type: "CREATE" }
    | {
        type: "EDIT";
        announcement: AnnouncementDetails;
    }
    | {
        type: "DETAILS";
        announcement: AnnouncementDetails;
    }
    | {
        type: "ACTION";
        announcement: Announcement;
        action: AnnouncementAction;
    }
    | null;

function formatDate(value: string | null): string {

    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "—"
        : date.toLocaleDateString("pt-BR");
}

function getErrorMessage(error: unknown): string {

    if (axios.isAxiosError(error)) {

        return error.response?.data?.message ??
            "Não foi possível conectar ao servidor.";
    }

    return "Ocorreu um erro inesperado.";
}

export default function Announcements() {

    const [announcements, setAnnouncements] =
        useState<Announcement[]>([]);

    const [loading, setLoading] = useState(true);
    const [opening, setOpening] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [search, setSearch] = useState("");

    const [statusFilter, setStatusFilter] =
        useState<AnnouncementStatus | "TODOS">("TODOS");

    const [priorityFilter, setPriorityFilter] =
        useState<AnnouncementPriority | "TODOS">("TODOS");

    const [modal, setModal] =
        useState<ModalState>(null);

    const requestId = useRef(0);
    const mounted = useRef(false);

    const loadAnnouncements = useCallback(async () => {
        setLoading(true);
        setError("");

        const currentRequest = ++requestId.current;

        try {

            const result =
                await announcementsService.getAll();

            if (currentRequest === requestId.current) {
                setAnnouncements(result);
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
            if (active) void loadAnnouncements();
        });

        return () => {
            active = false;
            mounted.current = false;
            requestId.current += 1;
        };

    }, [loadAnnouncements]);

    const metrics = {

        total: announcements.length,

        published: announcements.filter(
            item => item.status === "PUBLICADO"
        ).length,

        drafts: announcements.filter(
            item => item.status === "RASCUNHO"
        ).length,

        archived: announcements.filter(
            item => item.status === "ARQUIVADO"
        ).length
    };

    const cards = [
        {
            title: "Total de avisos",
            value: metrics.total,
            icon: Megaphone,
            variant: "purple"
        },
        {
            title: "Publicados",
            value: metrics.published,
            icon: Send,
            variant: "green"
        },
        {
            title: "Rascunhos",
            value: metrics.drafts,
            icon: FileText,
            variant: "yellow"
        },
        {
            title: "Arquivados",
            value: metrics.archived,
            icon: Archive,
            variant: "pink"
        }
    ];

    const filteredAnnouncements = announcements
        .filter(item => {

            const matchesSearch =
                `${item.title} ${item.content} ${item.creatorName}`
                    .toLowerCase()
                    .includes(search.trim().toLowerCase());

            const matchesStatus =
                statusFilter === "TODOS" ||
                item.status === statusFilter;

            const matchesPriority =
                priorityFilter === "TODOS" ||
                item.priority === priorityFilter;

            return (
                matchesSearch &&
                matchesStatus &&
                matchesPriority
            );
        })
        .sort((a, b) =>
            new Date(b.createdAt).getTime() -
            new Date(a.createdAt).getTime() ||
            b.id - a.id
        );

    async function openAnnouncement(
        id: number,
        type: "DETAILS" | "EDIT"
    ) {

        if (opening) return;

        setOpening(true);
        setError("");
        setSuccess("");

        try {

            const result =
                await announcementsService.getById(id);

            if (!mounted.current) return;

            if (
                type === "EDIT" &&
                result.status !== "RASCUNHO"
            ) {
                setError("Somente rascunhos podem ser editados.");
                void loadAnnouncements();
                return;
            }

            setModal({
                type,
                announcement: result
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

    function openAction(
        announcement: Announcement,
        action: AnnouncementAction
    ) {

        setError("");
        setSuccess("");

        setModal({
            type: "ACTION",
            announcement,
            action
        });
    }

    function handleSaved(result: AnnouncementDetails) {

        setAnnouncements(previous => {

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

        setModal(null);
        setSuccess("Rascunho salvo com sucesso.");
    }

    function handleActionSuccess(message: string) {

        setModal(null);
        setSuccess(message);

        void loadAnnouncements();
    }

    const busy = loading || opening;

    return (
        <main className="ann-page">

            <header className="ann-page-header">

                <div>

                    <span className="ann-eyebrow">
                        COMUNICAÇÃO CORPORATIVA
                    </span>

                    <h1>Central de avisos</h1>

                    <p>
                        Crie, publique e acompanhe os comunicados
                        da sua empresa.
                    </p>

                </div>

                <div className="ann-header-actions">

                    <button
                        type="button"
                        className="ann-button ann-button-secondary"
                        disabled={busy}
                        onClick={() => void loadAnnouncements()}
                    >
                        <RefreshCw
                            size={18}
                            className={loading ? "ann-spinner" : ""}
                        />

                        Atualizar
                    </button>

                    <button
                        type="button"
                        className="ann-button ann-button-primary"
                        disabled={busy}
                        onClick={() => {

                            setSuccess("");
                            setError("");
                            setModal({ type: "CREATE" });
                        }}
                    >
                        <Plus size={20} />
                        Novo aviso
                    </button>

                </div>

            </header>

            <section className="ann-stats-grid">

                {cards.map(card => {

                    const Icon = card.icon;

                    return (
                        <article
                            className="ann-stat-card"
                            key={card.title}
                        >

                            <div className={
                                `ann-stat-icon ann-icon-${card.variant}`
                            }>
                                <Icon size={24} />
                            </div>

                            <div>
                                <span>{card.title}</span>

                                <strong>
                                    {loading ? "—" : card.value}
                                </strong>
                            </div>

                        </article>
                    );
                })}

            </section>

            {error && (
                <div className="ann-error ann-feedback" role="alert">
                    <AlertCircle size={20} />
                    <span>{error}</span>
                </div>
            )}

            {success && (
                <div className="ann-success ann-feedback" role="status">
                    <CheckCircle2 size={20} />
                    <span>{success}</span>
                </div>
            )}

            <section className="ann-table-card">

                <header className="ann-table-header">

                    <div>
                        <h2>Comunicados da empresa</h2>
                        <p>Gerencie todos os seus avisos.</p>
                    </div>

                    <span>
                        {filteredAnnouncements.length} registro(s)
                    </span>

                </header>

                <div className="ann-filters">

                    <div className="ann-search">

                        <Search size={19} />

                        <input
                            aria-label="Pesquisar avisos"
                            placeholder="Pesquisar aviso..."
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
                                event.target.value as AnnouncementStatus | "TODOS"
                            )
                        }
                    >
                        <option value="TODOS">Todas as situações</option>
                        <option value="RASCUNHO">Rascunhos</option>
                        <option value="PUBLICADO">Publicados</option>
                        <option value="ARQUIVADO">Arquivados</option>
                    </select>

                    <select
                        aria-label="Filtrar prioridade"
                        value={priorityFilter}
                        onChange={event =>
                            setPriorityFilter(
                                event.target.value as AnnouncementPriority | "TODOS"
                            )
                        }
                    >
                        <option value="TODOS">Todas as prioridades</option>
                        <option value="BAIXA">Baixa</option>
                        <option value="NORMAL">Normal</option>
                        <option value="ALTA">Alta</option>
                        <option value="URGENTE">Urgente</option>
                    </select>

                </div>

                {loading ? (

                    <div className="ann-empty">
                        <LoaderCircle
                            size={32}
                            className="ann-spinner"
                        />

                        <p>Carregando avisos...</p>
                    </div>

                ) : filteredAnnouncements.length === 0 ? (

                    <div className="ann-empty">

                        <Megaphone size={42} />

                        <h3>
                            {error
                                ? "Não foi possível carregar os avisos"
                                : "Nenhum aviso encontrado"}
                        </h3>

                        <p>
                            {error
                                ? "Tente atualizar a página."
                                : "Crie um comunicado ou altere os filtros."}
                        </p>

                    </div>

                ) : (

                    <div className="ann-table-wrapper">

                        <table className="ann-table">

                            <thead>
                                <tr>
                                    <th>Aviso</th>
                                    <th>Prioridade</th>
                                    <th>Situação</th>
                                    <th>Destinatários</th>
                                    <th>Criação</th>
                                    <th>Ações</th>
                                </tr>
                            </thead>

                            <tbody>

                                {filteredAnnouncements.map(item => (

                                    <tr key={item.id}>

                                        <td>
                                            <div className="ann-table-title">

                                                <div className="ann-table-icon">
                                                    <Megaphone size={19} />
                                                </div>

                                                <div>
                                                    <strong>{item.title}</strong>

                                                    <small>
                                                        Por {item.creatorName}
                                                    </small>
                                                </div>

                                            </div>
                                        </td>

                                        <td>
                                            <span className={
                                                `ann-badge ann-priority-${item.priority.toLowerCase()}`
                                            }>
                                                {item.priority}
                                            </span>
                                        </td>

                                        <td>
                                            <span className={
                                                `ann-badge ann-status-${item.status.toLowerCase()}`
                                            }>
                                                {item.status}
                                            </span>
                                        </td>

                                        <td>
                                            {item.scope === "TODOS"
                                                ? "Toda a empresa"
                                                : "Específicos"}
                                        </td>

                                        <td>
                                            {formatDate(item.createdAt)}
                                        </td>

                                        <td>

                                            <div className="ann-table-actions">

                                                <button
                                                    type="button"
                                                    className="ann-icon-button"
                                                    title="Visualizar detalhes"
                                                    aria-label={`Visualizar ${item.title}`}
                                                    disabled={busy}
                                                    onClick={() =>
                                                        void openAnnouncement(
                                                            item.id,
                                                            "DETAILS"
                                                        )
                                                    }
                                                >
                                                    <Eye size={18} />
                                                </button>

                                                {item.status === "RASCUNHO" && (
                                                    <>

                                                        <button
                                                            type="button"
                                                            className="ann-icon-button"
                                                            title="Editar rascunho"
                                                            aria-label={`Editar ${item.title}`}
                                                            disabled={busy}
                                                            onClick={() =>
                                                                void openAnnouncement(
                                                                    item.id,
                                                                    "EDIT"
                                                                )
                                                            }
                                                        >
                                                            <Pencil size={18} />
                                                        </button>

                                                        <button
                                                            type="button"
                                                            className="ann-icon-button"
                                                            title="Publicar aviso"
                                                            aria-label={`Publicar ${item.title}`}
                                                            disabled={busy}
                                                            onClick={() =>
                                                                openAction(
                                                                    item,
                                                                    "PUBLISH"
                                                                )
                                                            }
                                                        >
                                                            <Send size={18} />
                                                        </button>

                                                        <button
                                                            type="button"
                                                            className="ann-icon-button ann-delete-button"
                                                            title="Excluir rascunho"
                                                            aria-label={`Excluir ${item.title}`}
                                                            disabled={busy}
                                                            onClick={() =>
                                                                openAction(
                                                                    item,
                                                                    "DELETE"
                                                                )
                                                            }
                                                        >
                                                            <Trash2 size={18} />
                                                        </button>

                                                    </>
                                                )}

                                                {item.status === "PUBLICADO" && (

                                                    <button
                                                        type="button"
                                                        className="ann-icon-button"
                                                        title="Arquivar aviso"
                                                        aria-label={`Arquivar ${item.title}`}
                                                        disabled={busy}
                                                        onClick={() =>
                                                            openAction(
                                                                item,
                                                                "ARCHIVE"
                                                            )
                                                        }
                                                    >
                                                        <Archive size={18} />
                                                    </button>

                                                )}

                                            </div>

                                        </td>

                                    </tr>

                                ))}

                            </tbody>

                        </table>

                    </div>

                )}

            </section>

            {modal?.type === "CREATE" && (
                <AnnouncementFormModal
                    onClose={() => setModal(null)}
                    onSaved={handleSaved}
                />
            )}

            {modal?.type === "EDIT" && (
                <AnnouncementFormModal
                    announcement={modal.announcement}
                    onClose={() => setModal(null)}
                    onSaved={handleSaved}
                />
            )}

            {modal?.type === "DETAILS" && (
                <AnnouncementDetailsModal
                    announcement={modal.announcement}
                    onClose={() => setModal(null)}
                />
            )}

            {modal?.type === "ACTION" && (
                <AnnouncementActionModal
                    announcement={modal.announcement}
                    action={modal.action}
                    onClose={() => setModal(null)}
                    onSuccess={handleActionSuccess}
                />
            )}

        </main>
    );
}
