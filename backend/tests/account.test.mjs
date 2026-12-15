import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { TOTP } from "otpauth";
import bcrypt from "bcrypt";
import { startFixture } from "./mysql-fixture.mjs";

test("Segurança da conta no MySQL", async t => {
    process.env.REQUIRE_ADMIN_MFA = "true";
    const { api, sql } = await startFixture(t);
    const password = randomUUID();
    const hash = await bcrypt.hash(password, 4);
    for (const id of [1,2]) {
        await sql.execute("INSERT INTO empresas(id_empresa,razao_social,nome_fantasia,cnpj,email) VALUES (?,'Empresa','Empresa',?,?)",
            [id,String(id).padStart(14,"0"),id+"@empresa.test"]);
    }
    for (const id of [1,2,3,4]) {
        await sql.execute("INSERT INTO usuarios(id_usuario,nome,email,senha_hash,fk_empresa,perfil) VALUES (?,'Teste',?,?,?,?)",
            [id,id+"@conta.test",hash,id === 3 ? 2 : 1,id === 4 ? "ADMINISTRADOR" : "USUARIO"]);
    }
    const login = async (id, code, expected = 200, pass = password) =>
        api(null, "/auth/login", "POST", { email: id+"@conta.test", password: pass, code }, expected);
    const state = token => api(token, "/auth/security");
    const change = (token, action, data, expected) => api(token, "/auth/security/"+action, "POST", data, expected);
    const { token } = await login(1);
    const peer = (await login(2)).token;
    const foreign = (await login(3)).token;

    await t.test("Revogação só afeta a sessão escolhida e bloqueia outros usuários", async () => {
        const second = (await login(1)).token;
        const sessions = (await state(token)).sessions;
        assert.equal(sessions.length,2);
        const path = "/auth/sessions/" + sessions.find(s => !s.current).id;
        for (const outsider of [peer, foreign]) await api(outsider,path,"DELETE",undefined,404);
        await api(second,"/auth/me");
        await api(token,path,"DELETE");
        await api(second,"/auth/me","GET",undefined,401);
        assert.equal((await state(token)).history.length,1);
        await api(foreign,"/auth/logout","POST",{});
        await api(foreign,"/auth/me","GET",undefined,401);
    });

    await t.test("Expiração da sessão e da chave de senha independe da validade do JWT", async () => {
        const session = (await login(3)).token;
        const { key } = await change(session, "key", { password });
        await sql.execute("UPDATE codigos_recuperacao SET criado_em=NOW()-INTERVAL 91 DAY WHERE fk_usuario=3");
        await api(null, "/auth/recover", "POST", { email:"3@conta.test", key, newPassword:randomUUID() }, 400);
        await sql.execute("UPDATE sessoes SET expira_em=NOW()-INTERVAL 1 SECOND WHERE fk_usuario=3");
        await api(session, "/auth/me", "GET", undefined, 401);
    });

    await t.test("Chave de senha vinculada ao titular, uso único e invalidação de sessões", async () => {
        const { key } = await change(peer,"key",{ password });
        const newPassword = randomUUID();
        const reset = (email, pass, expected) => api(null,"/auth/recover","POST",{ email, key, newPassword: pass },expected);
        await reset("1@conta.test",newPassword,400);
        await reset("2@conta.test","123456789012345",400);
        const [[entry]] = await sql.query("SELECT digest FROM codigos_recuperacao WHERE fk_usuario=2");
        assert.equal(entry.digest.length,32);
        assert.notEqual(entry.digest.toString(),key);
        await reset("2@conta.test",newPassword,200);
        await reset("2@conta.test",randomUUID(),400);
        await api(peer,"/auth/me","GET",undefined,401);
        await login(2,undefined,401);
        const renewed = await login(2,undefined,200,newPassword);
        await change(renewed.token,"password",{ password:newPassword, newPassword:randomUUID() });
        await api(renewed.token,"/auth/me","GET",undefined,401);
    });

    await t.test("MFA com QR local, proteção contra repetição e códigos de reserva de uso único", async () => {
        const old = (await login(1)).token;
        const setup = await change(token,"setup",{password});
        assert.match(setup.qr,/^data:image\/png;base64,/);
        await change(old,"confirm",{code:"000000"},400);
        const otp = new TOTP({secret:setup.secret});
        const code = otp.generate();
        const { codes } = await change(token,"confirm",{code});
        assert.equal(codes.length,8);
        const [[row]] = await sql.query("SELECT segredo FROM fatores_mfa WHERE fk_usuario=1");
        assert.ok(!row.segredo.includes(setup.secret));
        await api(old,"/auth/me","GET",undefined,401);
        assert.equal((await login(1,undefined,403)).mfaRequired,true);
        await login(1,code,401);
        const other = await login(1,codes[0]);
        await login(1,codes[0],401);
        assert.equal((await state(other.token)).remaining,7);
        const renewed = await change(token,"codes",{password,code:codes[1]});
        await login(1,codes[2],401);
        await change(token,"disable",{password,code:renewed.codes[0]});
        await api(other.token,"/auth/me","GET",undefined,401);
        const next = await login(1);
        assert.equal((await state(next.token)).mfa,false);
        await api(next.token,"/auth/sessions","DELETE");
        await api(next.token,"/auth/me","GET",undefined,401);
    });

    await t.test("Administrador restrito até confirmar o segundo fator", async () => {
        const admin = await login(4);
        assert.equal(admin.user.enrollmentRequired,true);
        await api(admin.token,"/users","GET",undefined,403);
        await api(admin.token,"/auth/admin","GET",undefined,403);
        const {secret} = await change(admin.token,"setup",{password});
        const otp = new TOTP({secret});
        await change(admin.token,"confirm",{code:otp.generate()});
        await api(admin.token,"/auth/admin");
        await api(admin.token,"/users","POST",{name:"Exemplo",email:"novo@example.test",password:"12345678",role:"USER"},400);
        const next = await login(4,otp.generate({timestamp: Date.now()+30000}));
        assert.equal(next.user.enrollmentRequired,false);
    });
});
