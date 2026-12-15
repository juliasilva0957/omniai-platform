import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { api } from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { useChat, failure, type Chat, type Person, type Channel } from "./chat";

type Settings = { ready: boolean; config: { phoneId: string; owner: number } | null };
type Props = {
    mode: "new" | "admin" | "info";
    chat?: Chat;
    close: () => void;
    select: (id?: number) => void;
};
export default function ChatDialog({ mode, chat, close, select }: Props) {
    const { user } = useAuth();
    const { refresh, online } = useChat();
    const ref = useRef<HTMLDialogElement>(null);
    const [people, setPeople] = useState<Person[]>([]);
    const [channels, setChannels] = useState<Channel[]>();
    const [settings, setSettings] = useState<Settings>();
    const [query, setQuery] = useState("");
    const [group, setGroup] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [saved, setSaved] = useState(false);
    const [revision, bump] = useState(0);
    const url = "/conversations/" + chat?.id;
    const manager = user?.id === chat?.creator || user?.role === "ADMIN";
    useEffect(() => {
        ref.current?.showModal();
    }, []);
    useEffect(() => {
        const abort = new AbortController();
        const options = { signal: abort.signal };
        Promise.all([
            api.get<Person[]>("/contacts", options),
            api.get<Channel[]>("/channels", options),
            mode === "admin" ? api.get<Settings>("/integrations/whatsapp", options) : null,
        ])
            .then(([p, c, s]) => {
                if (!options.signal.aborted) {
                    setPeople(p.data);
                    setChannels(c.data);
                    setSettings(s?.data);
                }
            })
            .catch((e) => {
                if (!options.signal.aborted) setError(failure(e));
            });
        return () => abort.abort();
    }, [mode, revision]);
    async function run(action: () => Promise<unknown>) {
        if (busy) return;
        setBusy(true);
        setError("");
        setSaved(false);
        try {
            await action();
            refresh();
            bump((n) => n + 1);
        } catch (e) {
            setError(failure(e));
        } finally {
            setBusy(false);
        }
    }
    const available = channels?.filter((c) => c.provider === "INTERNO" && c.status === "ATIVO");
    const contacts = people.filter(
        (p) =>
            p.name.toLowerCase().includes(query.toLowerCase()) &&
            (mode === "new" || !chat?.participants.some((u) => u.id === p.id)),
    );
    return (
        <dialog ref={ref} className="mc-dialog" onCancel={close} aria-labelledby="mc-title">
            <header className="mc-row">
                <h2 className="mc-grow" id="mc-title">
                    {{ new: "Nova conversa", admin: "Gerenciar canais", info: "Detalhes da conversa" }[mode]}
                </h2>
                <button onClick={close} aria-label="Fechar">
                    <X size={18} />
                </button>
            </header>
            {error && <p role="alert">{error}</p>}
            {!channels && !error && <p>Carregando…</p>}
            <fieldset disabled={busy}>
                {mode === "new" &&
                    channels &&
                    (available?.length ? (
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                const data = new FormData(e.currentTarget);
                                void run(async () => {
                                    const result = await api.post("/conversations", {
                                        channelId: Number(data.get("channel")),
                                        participants: data.getAll("person").map(Number),
                                        title: group ? data.get("title") : undefined,
                                    });
                                    select(result.data.id);
                                });
                            }}
                        >
                            <label>
                                Canal
                                <select name="channel">
                                    {available.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="mc-row">
                                <input
                                    type="checkbox"
                                    checked={group}
                                    onChange={(e) => setGroup(e.target.checked)}
                                />
                                Criar grupo
                            </label>
                            {group && (
                                <input name="title" placeholder="Nome do grupo" maxLength={100} required />
                            )}
                            <input
                                type="search"
                                placeholder="Buscar colegas"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                            />
                            <div className="mc-people" key={String(group)}>
                                {people.map((p) => (
                                    <label className="mc-row" key={p.id} hidden={!contacts.includes(p)}>
                                        <input
                                            name="person"
                                            type={group ? "checkbox" : "radio"}
                                            required={!group}
                                            value={p.id}
                                        />
                                        {p.name}
                                        {online.includes(p.id) && <i className="mc-on" />}
                                    </label>
                                ))}
                                {!contacts.length && <p>Nenhum colega encontrado.</p>}
                            </div>
                            <button className="mc-primary">Iniciar conversa</button>
                        </form>
                    ) : (
                        <p>Nenhum canal interno ativo.</p>
                    ))}
                {mode === "info" && chat && (
                    <>
                        <p>
                            {chat.channel} · {chat.title}
                        </p>
                        <div className="mc-row">
                            <button
                                onClick={() =>
                                    run(() => api.patch(url + "/archive", { enabled: !chat.archived }))
                                }
                            >
                                {chat.archived ? "Desarquivar" : "Arquivar"}
                            </button>
                            <button
                                onClick={() => run(() => api.patch(url + "/mute", { enabled: !chat.muted }))}
                            >
                                {chat.muted ? "Ativar notificações" : "Silenciar"}
                            </button>
                        </div>
                        <h3>Participantes</h3>
                        {chat.participants.map((p) => (
                            <div className="mc-row" key={p.id}>
                                <span className="mc-grow">{p.name}</span>
                                {chat.kind === "GRUPO" &&
                                    chat.participants.length > 1 &&
                                    (p.id === user?.id || (manager && p.id !== chat.creator)) && (
                                        <button
                                            onClick={() => {
                                                if (
                                                    confirm(
                                                        p.id === user?.id
                                                            ? "Sair do grupo?"
                                                            : "Remover " + p.name + "?",
                                                    )
                                                )
                                                    void run(async () => {
                                                        await api.delete(url + "/participants/" + p.id);
                                                        if (p.id === user?.id) select();
                                                    });
                                            }}
                                        >
                                            {p.id === user?.id ? "Sair do grupo" : "Remover"}
                                        </button>
                                    )}
                            </div>
                        ))}
                        {manager && chat.kind === "GRUPO" && contacts.length > 0 && (
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    const userId = Number(new FormData(e.currentTarget).get("person"));
                                    void run(() => api.post(url + "/participants", { userId }));
                                }}
                            >
                                <select name="person" aria-label="Novo participante">
                                    {contacts.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name}
                                        </option>
                                    ))}
                                </select>
                                <button className="mc-primary">Adicionar participante</button>
                            </form>
                        )}
                    </>
                )}
                {mode === "admin" && (
                    <>
                        {channels?.map((c) => (
                            <div key={c.id} className="mc-row">
                                <strong className="mc-grow">{c.name}</strong>
                                <button
                                    onClick={() =>
                                        run(() =>
                                            api.patch("/channels/" + c.id + "/status", {
                                                status: c.status === "ATIVO" ? "INATIVO" : "ATIVO",
                                            }),
                                        )
                                    }
                                >
                                    {c.status === "ATIVO" ? "Desativar" : "Ativar"}
                                </button>
                            </div>
                        ))}
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                const form = e.currentTarget;
                                void run(async () => {
                                    await api.post("/channels", { name: new FormData(form).get("name") });
                                    form.reset();
                                });
                            }}
                        >
                            <input placeholder="Nome do canal interno" name="name" maxLength={100} required />
                            <button className="mc-primary">Criar canal</button>
                        </form>
                        <h3>WhatsApp Business</h3>
                        {settings && !settings.ready && (
                            <p>
                                Configure as chaves da Meta e a versão da API no servidor para conectar um
                                número.
                            </p>
                        )}
                        {settings?.ready && (
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    const form = e.currentTarget;
                                    void run(async () => {
                                        await api.put(
                                            "/integrations/whatsapp",
                                            Object.fromEntries(new FormData(form)),
                                        );
                                        form.reset();
                                        setSaved(true);
                                    });
                                }}
                            >
                                <p>
                                    {settings.config
                                        ? "Número vinculado. Atualize o token quando necessário."
                                        : "Ao conectar, você será responsável pelo atendimento deste número."}
                                </p>
                                <label>
                                    ID do número de telefone
                                    <input
                                        name="phoneId"
                                        defaultValue={settings.config?.phoneId}
                                        readOnly={!!settings.config}
                                        pattern="[0-9]{5,30}"
                                        required
                                    />
                                </label>
                                <label>
                                    Token de acesso
                                    <input
                                        name="token"
                                        type="password"
                                        autoComplete="new-password"
                                        required
                                    />
                                </label>
                                <button className="mc-primary">
                                    {settings.config ? "Atualizar token" : "Conectar WhatsApp"}
                                </button>
                                {saved && <p role="status">Credenciais verificadas e salvas.</p>}
                            </form>
                        )}
                    </>
                )}
            </fieldset>
        </dialog>
    );
}
