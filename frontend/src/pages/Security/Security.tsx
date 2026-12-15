import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, Monitor, ShieldCheck } from "lucide-react";
import axios from "axios";
import { useAuth } from "../../contexts/AuthContext";
import { api } from "../../services/api";
import "./Security.css";

interface Session {
    id: string;
    device: string;
    createdAt: string;
    current: boolean;
}
interface Summary {
    mfa: boolean;
    mandatory: boolean;
    remaining: number;
    hasKey: boolean;
    sessions: Session[];
    history: Session[];
}
interface Result {
    secret?: string;
    qr?: string;
    codes?: string[];
    key?: string;
    loginRequired?: boolean;
}
const titles = {
    setup: "Ativar segundo fator", confirm: "Confirmar ativação", disable: "Desativar segundo fator",
    codes: "Renovar códigos de reserva", key: "Gerar chave de recuperação", password: "Alterar senha"
};
type Action = keyof typeof titles;
const when = (value: string) => new Date(value).toLocaleString("pt-BR");

export default function Security() {
    const { user, logout, enrolled } = useAuth();
    const [data, setData] = useState<Summary>();
    const [action, setAction] = useState<Action>();
    const [result, setResult] = useState<Result>();
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        api.get<Summary>("/auth/security", { signal: controller.signal })
            .then(({ data }) => setData(data))
            .catch(() => {
                if (!controller.signal.aborted) setError("Não foi possível atualizar os dados de segurança.");
            });
        return () => controller.abort();
    }, [revision]);

    function choose(next?: Action) {
        setAction(next);
        setResult(undefined);
        setError("");
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        if (action === "password" && form.get("newPassword") !== form.get("repeat")) {
            setError("As senhas não coincidem.");
            return;
        }
        form.delete("repeat");
        setBusy(true);
        setError("");
        try {
            const { data } = await api.post<Result>("/auth/security/" + action, Object.fromEntries(form));
            if (data.loginRequired) return logout();
            if (action === "confirm") enrolled();
            setResult(data);
            setAction(action === "setup" ? "confirm" : undefined);
            setRevision(n => n + 1);
        } catch (err) {
            setError((axios.isAxiosError(err) && err.response?.data.message) || "Não foi possível salvar a alteração.");
        } finally {
            setBusy(false);
        }
    }

    async function revoke(id?: string) {
        if (!id && !window.confirm("Encerrar todas as sessões, incluindo esta?")) return;
        setBusy(true);
        setError("");
        try {
            await api.delete("/auth/sessions" + (id ? "/" + id : ""));
            if (!id) logout();
            else setRevision(n => n + 1);
        } catch {
            setError("Não foi possível encerrar a sessão. Atualize a lista.");
        } finally {
            setBusy(false);
        }
    }

    const mandatory = user?.enrollmentRequired;
    return <main className="account">
        <span className="account-label">Minha conta · {user?.email}</span>
        <h1>Segurança da conta</h1>
        {mandatory && <p role="status">Para acessar a área administrativa, ative o segundo fator com um aplicativo autenticador.</p>}
        {error && <p role="alert">{error}</p>}
        {!data && !error && <p>Carregando…</p>}
        {error && !action && <button onClick={() => { setError(""); setRevision(n => n+1); }}>Atualizar dados</button>}
        {data && <>
            {action ? <section>
                <h2>{titles[action]}</h2>
                {result?.qr && <>
                    <p>Escaneie o QR Code no autenticador ou digite a chave abaixo. Confirme em até 10 minutos. A ativação encerra as outras sessões.</p>
                    <img width="224" height="224" src={result.qr} alt="QR Code para configurar o autenticador" />
                    <code>{result.secret}</code>
                </>}
                {action === "key" && <p>A nova chave substitui a anterior. Ela vale por 90 dias, até o primeiro uso ou a alteração das credenciais.</p>}
                {action === "codes" && <p>Todos os códigos anteriores serão invalidados.</p>}
                {action === "disable" && <p>Os códigos de reserva serão invalidados e você precisará entrar novamente.{data.mandatory && " No próximo acesso será necessário cadastrar outro autenticador."}</p>}
                <form key={action} onSubmit={submit}>
                    {action !== "confirm" && <label>Senha atual<input name="password" className="form-input" type="password" autoComplete="current-password" required /></label>}
                    {action === "password" && <>
                        <label>Nova senha<input name="newPassword" className="form-input" type="password" minLength={15} autoComplete="new-password" required /></label>
                        <small>Use pelo menos 15 caracteres e até 72 bytes. A alteração encerra todas as sessões.</small>
                        <label>Confirme a nova senha<input name="repeat" className="form-input" type="password" autoComplete="new-password" required /></label>
                    </>}
                    {(data.mfa || action === "confirm") && <label>
                        {action === "confirm" ? "Código de 6 dígitos" : "Novo código do autenticador ou de reserva"}
                        <input name="code" className="form-input" autoComplete="one-time-code" maxLength={action === "confirm" ? 6 : 32} required />
                    </label>}
                    <div className="account-actions">
                        <button className="btn btn-primary" disabled={busy}>{titles[action]}</button>
                        <button type="button" disabled={busy} onClick={() => choose()}>Cancelar</button>
                    </div>
                </form>
            </section> : result ? <section>
                <h2>{result.codes ? "Códigos de reserva do segundo fator" : "Chave de recuperação de senha"}</h2>
                <p>Guarde em local seguro. Cada código só pode ser usado uma vez e não será exibido novamente.</p>
                {(result.codes ?? [result.key]).map(code => <code key={code}>{code}</code>)}
                <button className="btn btn-primary" onClick={() => choose()}>Guardei os dados</button>
            </section> : <>
                <section>
                    <h2><ShieldCheck /> Verificação em duas etapas</h2>
                    <p>{data.mfa ? "Ativa · " + data.remaining + " códigos de reserva disponíveis." : "Proteja sua conta com um código do aplicativo autenticador."}</p>
                    <div className="account-actions">
                        {data.mfa ? <>
                            <button onClick={() => choose("codes")}>{titles.codes}</button>
                            <button onClick={() => choose("disable")}>{titles.disable}</button>
                        </> : <button className="btn btn-primary" onClick={() => choose("setup")}>{titles.setup}</button>}
                    </div>
                </section>
                {!mandatory && <>
                    <section>
                        <h2><KeyRound /> Senha e recuperação</h2>
                        <p>{data.hasKey ? "Chave de recuperação ativa." : "Gere uma chave de uso único para recuperar sua senha se esquecer."}</p>
                        <div className="account-actions">
                            <button onClick={() => choose("password")}>{titles.password}</button>
                            <button onClick={() => choose("key")}>{titles.key}</button>
                        </div>
                    </section>
                    <section>
                        <h2><Monitor /> Sessões ativas</h2>
                        {data.sessions.map(s => <div className="account-session" key={s.id}>
                            <div><strong>{s.device}</strong><p>{when(s.createdAt)}</p></div>
                            {s.current ? <span>Esta sessão</span> :
                                <button disabled={busy} onClick={() => void revoke(s.id)}>Encerrar sessão</button>}
                        </div>)}
                        <button disabled={busy} onClick={() => void revoke()}>Encerrar todas as sessões</button>
                    </section>
                    <section>
                        <h2>Acessos anteriores</h2>
                        {!data.history.length && <p>Nenhuma sessão anterior.</p>}
                        {data.history.map(s => <p key={s.id}>{s.device} · {when(s.createdAt)}</p>)}
                    </section>
                </>}
            </>}
        </>}
    </main>;
}
