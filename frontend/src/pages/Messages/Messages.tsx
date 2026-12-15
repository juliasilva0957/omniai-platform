import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CirclePlus, MessageSquareText, Search, Settings2, Users, BellOff, RefreshCw } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { api } from "../../services/api";
import { useChat, time, type Page } from "./chat";
import ChatDialog from "./ChatDialog";
import Thread from "./Thread";
import "./Messages.css";

const filters = ["Todas", "Não lidas", "Arquivadas"];
export default function Messages() {
    const { user } = useAuth();
    const { chats, connected, failed, refresh, online } = useChat();
    const [params, setParams] = useSearchParams();
    const id = Number(params.get("id"));
    const current = chats?.find((c) => c.id === id);
    const [filter, setFilter] = useState(0);
    const [query, setQuery] = useState("");
    const [modal, setModal] = useState<"new" | "admin" | "info" | undefined>(
        user?.role === "ADMIN" && params.has("canais") ? "admin" : undefined,
    );
    const q = query.trim().toLowerCase();
    const list = chats?.filter(
        (c) =>
            (filter === 2 ? c.archived : !c.archived && (!filter || c.unread)) &&
            (c.title + " " + c.channel).toLowerCase().includes(q),
    );
    function select(id?: number) {
        setParams(id ? { id: String(id) } : {});
        setModal(undefined);
        setQuery("");
    }
    return (
        <main className={"mc" + (id ? " mc-open" : "")}>
            <section className="mc-inbox" aria-label="Lista de conversas">
                <div className="mc-tools">
                    <div className="mc-row">
                        <div className="mc-grow">
                            <h1>Mensagens</h1>
                            <small>
                                <i className={connected ? "mc-on" : ""} />
                                {connected ? "Em tempo real" : "Reconectando…"}
                            </small>
                        </div>
                        <button title="Atualizar" aria-label="Atualizar" onClick={refresh}>
                            <RefreshCw size={17} />
                        </button>
                        {user?.role === "ADMIN" && (
                            <button
                                aria-label="Gerenciar canais"
                                title="Gerenciar canais"
                                onClick={() => setModal("admin")}
                            >
                                <Settings2 size={19} />
                            </button>
                        )}
                        <button
                            className="mc-primary"
                            aria-label="Nova conversa"
                            title="Nova conversa"
                            onClick={() => setModal("new")}
                        >
                            <CirclePlus size={20} />
                        </button>
                    </div>
                    <label className="mc-search">
                        <Search size={17} />
                        <input
                            type="search"
                            maxLength={100}
                            placeholder="Buscar conversas e mensagens"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                        />
                    </label>
                    <div className="mc-tabs">
                        {filters.map((label, i) => (
                            <button key={label} aria-pressed={filter === i} onClick={() => setFilter(i)}>
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="mc-list">
                    {failed ? (
                        <p role="alert">
                            Erro ao carregar. <button onClick={refresh}>Tentar novamente</button>
                        </p>
                    ) : !list ? (
                        <p>Carregando…</p>
                    ) : !list.length ? (
                        <p>{q ? "Nenhuma conversa encontrada." : "Nenhuma conversa nesta lista."}</p>
                    ) : (
                        list.map((c) => {
                            const active = c.participants.some(
                                (p) => p.id !== user?.id && online.includes(p.id),
                            );
                            const date = c.latest && new Date(c.latest.at);
                            return (
                                <button
                                    key={c.id}
                                    className="mc-item"
                                    aria-current={id === c.id}
                                    onClick={() => select(c.id)}
                                >
                                    <span className="mc-avatar">
                                        {c.kind === "GRUPO" ? <Users size={19} /> : c.title[0]}
                                        {active && <i className="mc-on" />}
                                    </span>
                                    <span className="mc-grow">
                                        <strong>{c.title}</strong>
                                        <small>
                                            {c.provider === "WHATSAPP" ? "WhatsApp · " : ""}
                                            {c.latest?.text || "Inicie a conversa"}
                                        </small>
                                    </span>
                                    <span className="mc-meta">
                                        {date &&
                                            (date.toDateString() === new Date().toDateString()
                                                ? time(c.latest!.at)
                                                : date.toLocaleDateString("pt-BR", {
                                                      day: "2-digit",
                                                      month: "2-digit",
                                                  }))}
                                        {!!c.muted && <BellOff size={13} />}
                                        {!!c.unread && <b>{c.unread}</b>}
                                    </span>
                                </button>
                            );
                        })
                    )}
                    {q && chats && <Results key={q} q={q} select={select} />}
                </div>
            </section>
            {current ? (
                <Thread key={current.id} chat={current} back={() => select()} info={() => setModal("info")} />
            ) : (
                <section className="mc-empty">
                    <span>
                        <MessageSquareText size={36} />
                    </span>
                    <h2>{id ? "Conversa indisponível" : "Central de mensagens"}</h2>
                    <p>
                        {id
                            ? "Confira seu acesso ou volte à lista."
                            : "Selecione uma conversa ou inicie uma nova."}
                    </p>
                    <button className="mc-primary" onClick={() => (id ? select() : setModal("new"))}>
                        {id ? "Voltar à lista" : "Nova conversa"}
                    </button>
                </section>
            )}
            {modal && (modal !== "info" || current) && (
                <ChatDialog mode={modal} chat={current} close={() => setModal(undefined)} select={select} />
            )}
        </main>
    );
}

function Results({ q, select }: { q: string; select: (id: number) => void }) {
    const { chats } = useChat();
    const [page, setPage] = useState<Page | null>();
    useEffect(() => {
        const cancel = new AbortController();
        const timer = setTimeout(
            () =>
                api
                    .get<Page>("/messages/search", { params: { q }, signal: cancel.signal })
                    .then((r) => setPage(r.data))
                    .catch(() => {
                        if (!cancel.signal.aborted) setPage(null);
                    }),
            300,
        );
        return () => {
            clearTimeout(timer);
            cancel.abort();
        };
    }, [q, chats]);
    return (
        <>
            <h3>Mensagens em todas as conversas</h3>
            {page === null ? (
                <p>Busca indisponível.</p>
            ) : !page ? (
                <p>Buscando…</p>
            ) : !page.items.length ? (
                <p>Sem resultados.</p>
            ) : (
                page.items
                    .filter((m) => chats?.some((c) => c.id === m.conversationId))
                    .map((m) => (
                        <button className="mc-item" key={m.id} onClick={() => select(m.conversationId)}>
                            <span className="mc-grow">
                                <strong>{chats?.find((c) => c.id === m.conversationId)?.title}</strong>
                                <small>{m.text}</small>
                            </span>
                        </button>
                    ))
            )}
        </>
    );
}
