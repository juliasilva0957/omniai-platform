import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
    Bell, BellOff, CalendarClock, Check, CheckCheck, ChevronLeft, ChevronRight, ClipboardList,
    FileCheck2, FileText, Megaphone, MessageSquare, RefreshCw, Settings, Workflow, ArrowUpRight
} from "lucide-react";
import { notificationsService } from "../../services/notifications.service";
import type { NotificationItem, NotificationList, NotificationType } from "../../types/notification.types";
import RelatedItem from "./RelatedItem";
import "./Notifications.css";

const categories = {
    AVISO: ["Avisos", Megaphone], ATIVIDADE: ["Atividades", ClipboardList],
    PRAZO: ["Prazos", CalendarClock], MENSAGEM: ["Mensagens", MessageSquare],
    SOLICITACAO: ["Solicitações", FileText], APROVACAO: ["Aprovações", FileCheck2],
    AUTOMACAO: ["Automações", Workflow], SISTEMA: ["Sistema", Settings]
} as const satisfies Record<NotificationType, readonly [string, typeof Bell]>;

function timestamp(value: string) {
    const date = new Date(value);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    const day = date.toDateString() === today.toDateString() ? "Hoje" :
        date.toDateString() === yesterday.toDateString() ? "Ontem" : date.toLocaleDateString("pt-BR");
    return day + " · " + date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export default function Notifications() {
    const [params, setParams] = useSearchParams();
    const raw = params.get("tipo") ?? "";
    const type = Object.hasOwn(categories, raw) ? raw as NotificationType : undefined;
    const unreadOnly = params.get("filtro") === "nao-lidas";
    const number = Number(params.get("pagina"));
    const page = Number.isInteger(number) && number >= 1 && number <= 100000 ? number : 1;
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        const sync = () => setRevision(n => n + 1);
        window.addEventListener("messages:sync", sync);
        return () => window.removeEventListener("messages:sync", sync);
    }, []);
    const [result, setResult] = useState<{ key: string; list: NotificationList | null; count: number | null }>();
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState("");
    const [failure, setFailure] = useState("");
    const [selected, setSelected] = useState<NotificationItem>();
    const confirm = useRef<HTMLDialogElement>(null);
    const key = [type, unreadOnly, page, revision].join("-");
    const loading = result?.key !== key;
    const list = loading ? undefined : result.list;
    const count = result?.count;
    const busy = saving || loading;

    useEffect(() => {
        const abort = new AbortController();
        const { signal } = abort;
        Promise.allSettled([
            notificationsService.list({ type, unreadOnly, page, limit: 10 }, signal),
            notificationsService.getUnreadCount(signal)
        ]).then(([items, total]) => {
            if (signal.aborted) return;
            const list = items.status === "fulfilled" ? items.value : null;
            if (list && page > Math.max(1, list.pagination.totalPages)) {
                setParams(previous => {
                    previous.set("pagina", String(Math.max(1, list.pagination.totalPages)));
                    return previous;
                }, { replace: true });
                return;
            }
            setResult({ key, list, count: total.status === "fulfilled" ? total.value.totalUnread : null });
        });
        return () => abort.abort();
    }, [key, type, unreadOnly, page, setParams]);

    function filter(category: string, unread: boolean, target = 1) {
        setFailure("");
        setFeedback("");
        const next = new URLSearchParams();
        if (category) next.set("tipo", category);
        if (unread) next.set("filtro", "nao-lidas");
        if (target > 1) next.set("pagina", String(target));
        setParams(next);
    }

    async function read(id?: number) {
        if (busy) return;
        setSaving(true);
        setFeedback("");
        setFailure("");
        try {
            if (id !== undefined) {
                await notificationsService.markAsRead(id);
                setFeedback("Notificação marcada como lida.");
            } else {
                const { updatedCount } = await notificationsService.markAllAsRead();
                setFeedback(updatedCount === 1 ? "1 notificação marcada como lida." :
                    updatedCount + " notificações marcadas como lidas.");
            }
        } catch {
            setFailure("Não foi possível confirmar a leitura. Confira a lista e tente novamente.");
        } finally {
            confirm.current?.close();
            setSaving(false);
            setRevision(n => n + 1);
        }
    }

    function refresh() {
        setFailure("");
        setFeedback("");
        setRevision(n => n + 1);
    }

    const paging = list?.pagination;
    return <main className="nt-page">
        <header className="nt-header">
            <div>
                <span className="nt-eyebrow"><Bell size={15} aria-hidden /> Meu espaço</span>
                <h1>Central de notificações</h1>
                <p>{count == null ? "Acompanhe as novidades da sua conta." :
                    count === 0 ? "Você está em dia com as notificações." :
                    count === 1 ? "Você tem 1 notificação não lida." : "Você tem " + count + " notificações não lidas."}</p>
            </div>
            <div className="nt-actions">
                <button className="nt-icon" disabled={busy} onClick={refresh} aria-label="Atualizar notificações" title="Atualizar">
                    <RefreshCw size={18} />
                </button>
                <button className="btn btn-primary" disabled={busy || count === 0 || !list}
                    onClick={() => confirm.current?.showModal()}>
                    <CheckCheck size={18} /> Marcar todas como lidas
                </button>
            </div>
        </header>
        <section className="nt-panel" aria-label="Notificações recebidas">
            <div className="nt-toolbar">
                <div className="nt-tabs" role="group" aria-label="Filtrar por leitura">
                    <button disabled={saving} aria-pressed={!unreadOnly} onClick={() => filter(type ?? "", false)}>Todas</button>
                    <button disabled={saving} aria-pressed={unreadOnly} onClick={() => filter(type ?? "", true)}>
                        Não lidas {count != null && !type && <span>{count}</span>}
                    </button>
                </div>
                <select disabled={saving} aria-label="Categoria" value={type ?? ""}
                    onChange={event => filter(event.target.value, unreadOnly)}>
                    <option value="">Todas as categorias</option>
                    {Object.entries(categories).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
                </select>
            </div>
            <div role="status" className="nt-feedback">{feedback}</div>
            {failure && <p className="nt-error" role="alert">{failure}</p>}
            {!loading && (!list || count === null) && <div className="nt-error" role="alert">
                {list ? "Contagem indisponível." : "Não foi possível carregar as notificações."}
                <button onClick={refresh} disabled={busy}>Tentar novamente</button>
            </div>}
            {loading && <p className="nt-empty" role="status">Carregando notificações…</p>}
            {list?.notifications.length === 0 && <div className="nt-empty">
                <BellOff size={32} aria-hidden />
                <h2>{type ? "Nenhuma notificação neste filtro" : unreadOnly ? "Tudo em dia!" : "Nenhuma notificação por enquanto"}</h2>
                {(type || unreadOnly) && <button onClick={() => filter("", false)}>Ver todas as notificações</button>}
            </div>}
            {list?.notifications.map(item => {
                const [label, Icon] = categories[item.type] ?? categories.SISTEMA;
                const related = item.entityId && (item.entityType === "AVISO" || item.entityType === "ATIVIDADE");
                return <article key={item.id} className={"nt-row" + (item.isRead ? "" : " nt-unread")}>
                    <span className={"nt-symbol nt-" + item.type}><Icon size={21} aria-hidden /></span>
                    <div className="nt-body">
                        <div className="nt-meta">
                            <span>{label}</span>
                            <time dateTime={item.createdAt}>{timestamp(item.createdAt)}</time>
                        </div>
                        <h2>{item.title}</h2>
                        <p>{item.message}</p>
                        <div className="nt-row-actions">
                            {item.entityType === "CONVERSA" && !!item.entityId && <Link to={"/dashboard/messages?id="+item.entityId}>Abrir conversa</Link>}
                            {!!related && <button onClick={() => setSelected(item)}>
                                {item.entityType === "AVISO" ? "Ver aviso" : "Ver atividade"} <ArrowUpRight size={15} />
                            </button>}
                            {!item.isRead && <button disabled={busy} onClick={() => void read(item.id)}>
                                <Check size={16} /> Marcar como lida
                            </button>}
                        </div>
                    </div>
                    <span className="nt-state" title={item.readAt ? "Lida em " + timestamp(item.readAt) : undefined}>
                        {item.isRead ? <><CheckCheck size={15} /> Lida</> : <><i /> Não lida</>}
                    </span>
                </article>;
            })}
            {paging && paging.total > 0 && <footer className="nt-pager">
                <span>{(page - 1) * paging.limit + 1}–{Math.min(page * paging.limit, paging.total)} de {paging.total}</span>
                <nav aria-label="Páginas de notificações">
                    <button className="nt-icon" aria-label="Página anterior" disabled={busy || page === 1}
                        onClick={() => filter(type ?? "", unreadOnly, page - 1)}><ChevronLeft size={18} /></button>
                    <span>Página {page} de {paging.totalPages}</span>
                    <button className="nt-icon" aria-label="Próxima página" disabled={busy || page >= paging.totalPages}
                        onClick={() => filter(type ?? "", unreadOnly, page + 1)}><ChevronRight size={18} /></button>
                </nav>
            </footer>}
        </section>
        {selected && <RelatedItem item={selected} close={() => setSelected(undefined)} />}
        <dialog ref={confirm} className="nt-dialog" aria-labelledby="nt-confirm-title"
            onCancel={event => { if (saving) event.preventDefault(); }}>
            <h2 id="nt-confirm-title">Marcar todas como lidas?</h2>
            <p>Isso inclui as notificações de todas as páginas e categorias, mesmo fora do filtro atual. A leitura dos avisos continua separada.</p>
            <footer>
                <button className="btn btn-outline" disabled={saving} onClick={() => confirm.current?.close()}>Cancelar</button>
                <button className="btn btn-primary" disabled={saving} onClick={() => void read()}>Confirmar leitura</button>
            </footer>
        </dialog>
    </main>;
}
