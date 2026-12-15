import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, CheckCheck, Info, Send } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { api } from "../../services/api";
import { failure, time, useChat, type Chat, type Page } from "./chat";

const deliveryLabels: Record<string, string> = {
    PENDENTE: "Aguardando confirmação",
    INCERTA: "Envio incerto. Confira antes de reenviar.",
    FALHOU: "Falha no envio",
    ENVIADA: "Enviada",
    ENTREGUE: "Entregue",
    LIDA: "Lida",
};

export default function Thread({ chat, back, info }: { chat: Chat; back: () => void; info: () => void }) {
    const { user } = useAuth();
    const { refresh, online, typing, signalTyping } = useChat();
    const [page, setPage] = useState<Page>();
    const [draft, setDraft] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [older, setOlder] = useState(false);
    const log = useRef<HTMLDivElement>(null);
    const clientId = useRef("");
    const url = "/conversations/" + chat.id;
    const [now, setNow] = useState(Date.now);
    const whatsapp = chat.provider === "WHATSAPP";
    const deadline = chat.replyUntil ? new Date(chat.replyUntil) : null;
    const expired = whatsapp && (!deadline || deadline.getTime() <= now || user?.role !== "ADMIN");
    useEffect(() => {
        if (!whatsapp) return;
        const timer = window.setInterval(() => setNow(Date.now()), 15000);
        return () => window.clearInterval(timer);
    }, [whatsapp]);
    const person = chat.participants.find((p) => p.id !== user?.id);
    const writer = typing?.id === chat.id && chat.participants.find((p) => p.id === typing.user);
    const state =
        chat.provider === "WHATSAPP"
            ? "WhatsApp"
            : chat.kind === "GRUPO"
              ? chat.participants.length + " participantes"
              : person && online.includes(person.id)
                ? "Online"
                : "Offline";
    useEffect(() => {
        const abort = new AbortController();
        const { signal } = abort;
        async function load() {
            try {
                const { data } = await api.get<Page>(url + "/messages", { signal });
                if (signal.aborted) return;
                const el = log.current;
                const bottom = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 90;
                setPage((old) => {
                    if (!old || !data.next || !old.items.some((m) => m.id === data.next)) return data;
                    return {
                        items: [...data.items, ...old.items.filter((m) => m.id < data.next!)],
                        next: old.next,
                    };
                });
                if (bottom)
                    requestAnimationFrame(() => {
                        if (el) el.scrollTop = el.scrollHeight;
                    });
                if (chat.unread && data.items.length && !document.hidden) {
                    await api.patch(url + "/read", { throughId: data.items[0].id }, { signal });
                    if (!signal.aborted) refresh();
                }
            } catch (e) {
                if (!signal.aborted) setError(failure(e));
            }
        }
        void load();
        function visible() {
            if (!document.hidden) refresh();
        }
        document.addEventListener("visibilitychange", visible);
        return () => {
            abort.abort();
            document.removeEventListener("visibilitychange", visible);
        };
    }, [url, chat, refresh]);
    async function previous() {
        if (!page?.next || older) return;
        setOlder(true);
        try {
            const { data } = await api.get<Page>(url + "/messages", { params: { before: page.next } });
            const el = log.current,
                height = el?.scrollHeight ?? 0;
            setPage((old) =>
                old?.next === page.next ? { items: [...old.items, ...data.items], next: data.next } : old,
            );
            requestAnimationFrame(() => {
                if (el) el.scrollTop += el.scrollHeight - height;
            });
        } catch (e) {
            setError(failure(e));
        } finally {
            setOlder(false);
        }
    }
    async function send() {
        if (busy || expired || !draft.trim()) return;
        setBusy(true);
        setError("");
        clientId.current ||= crypto.randomUUID();
        try {
            await api.post(url + "/messages", { text: draft, clientId: clientId.current });
            clientId.current = "";
            setDraft("");
            if (log.current) log.current.scrollTop = log.current.scrollHeight;
            refresh();
        } catch (e) {
            setError(failure(e));
        } finally {
            setBusy(false);
        }
    }
    const messages = page?.items.slice().reverse();
    return (
        <section className="mc-thread" aria-label="Conversa">
            <header className="mc-row">
                <button className="mc-back" onClick={back} aria-label="Voltar">
                    <ArrowLeft size={19} />
                </button>
                <div className="mc-grow">
                    <h2>{chat.title}</h2>
                    <small>
                        {writer
                            ? writer.name + " está digitando…"
                            : state + (chat.provider === "INTERNO" ? " · " + chat.channel : "")}
                    </small>
                </div>
                <button onClick={info} title="Detalhes da conversa" aria-label="Detalhes da conversa">
                    <Info size={21} />
                </button>
            </header>
            <div ref={log} className="mc-log" role="log" aria-label="Histórico de mensagens">
                {page?.next && (
                    <button disabled={older} onClick={previous}>
                        Carregar anteriores
                    </button>
                )}
                {!messages ? (
                    <p>Carregando histórico…</p>
                ) : !messages.length ? (
                    <p>Envie a primeira mensagem.</p>
                ) : (
                    messages.map((m, i) => {
                        const mine = m.sender === user?.id;
                        const date = new Date(m.sentAt).toLocaleDateString("pt-BR");
                        return (
                            <Fragment key={m.id}>
                                {(!i ||
                                    date !==
                                        new Date(messages[i - 1].sentAt).toLocaleDateString("pt-BR")) && (
                                    <div className="mc-date">{date}</div>
                                )}
                                <article className={mine ? "mc-mine" : ""}>
                                    {!mine && chat.kind === "GRUPO" && <strong>{m.name}</strong>}
                                    <div>{m.text}</div>
                                    <small>
                                        {time(m.sentAt)}{" "}
                                        {mine &&
                                            (m.delivery ? deliveryLabels[m.delivery] :
                                                (m.pending ? (
                                                    <Check size={14} aria-label="Enviada" />
                                                ) : (
                                                    <CheckCheck size={16} aria-label="Lida" />
                                                )))}
                                    </small>
                                </article>
                            </Fragment>
                        );
                    })
                )}
            </div>
            {error && (
                <div role="alert">
                    {error}{" "}
                    <button
                        onClick={() => {
                            setError("");
                            refresh();
                        }}
                    >
                        Atualizar
                    </button>
                </div>
            )}
            {whatsapp && <div className="mc-window" role="status">
                {user?.role !== "ADMIN" ? "O atendimento exige perfil administrativo." :
                    expired ? "Janela de 24 horas encerrada. Aguarde uma nova mensagem do contato." :
                    "WhatsApp · Responda até " + deadline?.toLocaleString("pt-BR", {dateStyle:"short",timeStyle:"short"})}
            </div>}
            <form
                className="mc-row"
                onSubmit={(e) => {
                    e.preventDefault();
                    void send();
                }}
            >
                <textarea
                    rows={2}
                    readOnly={busy} disabled={expired}
                    maxLength={4000}
                    aria-label="Mensagem"
                    placeholder="Escreva uma mensagem…"
                    value={draft}
                    onChange={(e) => {
                        setDraft(e.target.value);
                        clientId.current = "";
                        signalTyping(chat.id);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            void send();
                        }
                    }}
                />
                <button className="mc-primary" disabled={busy || expired || !draft.trim()} aria-label="Enviar">
                    <Send size={19} />
                </button>
            </form>
        </section>
    );
}
