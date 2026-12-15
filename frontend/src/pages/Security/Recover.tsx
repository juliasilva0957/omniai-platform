import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { api } from "../../services/api";
import "./Security.css";

export default function Recover() {
    const [done, setDone] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    async function recover(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        if (form.get("newPassword") !== form.get("repeat")) {
            setError("As senhas não coincidem.");
            return;
        }
        form.delete("repeat");
        setBusy(true);
        setError("");
        try {
            await api.post("/auth/recover", Object.fromEntries(form));
            setDone(true);
        } catch (err) {
            setError((axios.isAxiosError(err) && err.response?.data.message) || "Não foi possível recuperar a senha.");
        } finally {
            setBusy(false);
        }
    }

    return <main className="account-recover">
        <div className="account">
            <section>
                <span className="account-label">OmniAI · Acesso à conta</span>
                <h1>Recuperar senha</h1>
                {done ? <p role="status">Senha redefinida. Entre novamente e gere uma nova chave de recuperação. O segundo fator continua ativo se já estava configurado.</p> : <>
                    <p>Use a chave de 32 caracteres gerada em Segurança. Se você não tiver a chave, procure o administrador da sua empresa.</p>
                    <form onSubmit={recover}>
                        <label>Email<input className="form-input" name="email" type="email" autoComplete="username" required /></label>
                        <label>Chave de recuperação de senha<input className="form-input" name="key" autoComplete="off" required maxLength={32} /></label>
                        <label>Nova senha<input className="form-input" name="newPassword" type="password" autoComplete="new-password" minLength={15} required /></label>
                        <small>Use pelo menos 15 caracteres e no máximo 72 bytes.</small>
                        <label>Confirme a senha<input className="form-input" name="repeat" type="password" autoComplete="new-password" required /></label>
                        {error && <p role="alert">{error}</p>}
                        <button disabled={busy} className="btn btn-primary">Redefinir senha</button>
                    </form>
                </>}
                <Link to="/login">Voltar ao login</Link>
            </section>
        </div>
    </main>;
}
