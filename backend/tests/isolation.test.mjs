import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { startFixture } from "./mysql-fixture.mjs";

test("Isolamento e integridade no MySQL", async t => {
    const { api, sql, connect } = await startFixture(t);
    const { ProvisioningService } = await import("../dist/modules/provisioning/provisioning.service.js");
    const provisioning = new ProvisioningService();
    const password = randomUUID();
    const registration = key => ({
        corporateName: "Empresa " + key, tradeName: "Grupo " + key,
        email: key + "@empresa.test", phone: null, cnpj: String(key).padStart(14, "0"),
        admin: { name: "Admin " + key, email: key + "@admin.test", password }
    });
    const login = async (email, pass = password, expected = 200) =>
        (await api(null, "/auth/login", "POST", { email, password: pass }, expected)).token;
    async function tenant(key) {
        const { company, admin } = await provisioning.provision(registration(key));
        const token = await login(admin.email);
        const email = key + "@pessoa.test";
        const user = await api(token, "/users", "POST", {
            name: "Pessoa " + key, email, password, role: "USER", companyId: 9999
        }, 201);
        assert.equal(user.companyId, company.id);
        assert.equal(admin.companyId, company.id);
        return { company, admin, token, user, member: await login(email) };
    }
    const a = await tenant(1);
    const b = await tenant(2);
    const tables = ["empresas", "usuarios", "avisos", "avisos_destinatarios", "atividades",
        "atividades_responsaveis", "notificacoes", "logs_auditoria"];
    // Compare all rows, including audit trails, without printing credentials on failure.
    async function snapshot() {
        const hash = createHash("sha256");
        for (const table of tables) {
            const [rows] = await sql.query("SELECT * FROM ?? ORDER BY 1", [table]);
            hash.update(JSON.stringify(rows));
        }
        return hash.digest("hex");
    }
    async function unchanged(action) {
        const before = await snapshot();
        await action();
        assert.equal(await snapshot(), before, "Operação recusada modificou dados");
    }
    const ids = list => list.map(item => item.id).sort((x, y) => x - y);

    await t.test("Provisionamento interno vincula administradores e reverte cadastro incompleto", async () => {
        await api(null, "/provisioning", "POST", {}, 404);
        const duplicate = registration(3);
        duplicate.admin.email = a.admin.email;
        await unchanged(() => assert.rejects(provisioning.provision(duplicate), { code: "ER_DUP_ENTRY" }));
        const [[row]] = await sql.query("SELECT COUNT(*) AS total FROM empresas");
        assert.equal(row.total, 2);
    });

    await t.test("Autenticação e autorização de todas as áreas administrativas", async () => {
        for (const path of ["/auth/me", "/auth/admin", "/users", "/companies/me", "/activities/me",
            "/announcements/me", "/notifications", "/notifications/unread-count"]) {
            await api(null, path, "GET", undefined, 401);
        }
        await unchanged(async () => {
            for (const path of ["/auth/admin", "/companies/me", "/users", "/activities", "/announcements"]) {
                await api(a.member, path, "GET", undefined, 403);
            }
            for (const path of ["/users", "/activities", "/announcements"]) {
                await api(a.member, path, "POST", {}, 403);
            }
            await api(a.member, "/companies/me", "PUT", {}, 403);
            await api(a.member, "/users/" + a.user.id + "/status", "PATCH", { status: "INATIVO" }, 403);
        });
        for (const org of [a, b]) {
            assert.equal((await api(org.token, "/auth/admin")).user.companyId, org.company.id);
            assert.equal((await api(org.member, "/auth/me")).user.id, org.user.id);
        }
    });

    await t.test("Empresa autenticada determina leitura e edição do cadastro", async () => {
        const original = await api(b.token, "/companies/me");
        const profile = await api(a.token, "/companies/me?companyId=" + b.company.id);
        assert.equal(profile.id, a.company.id);
        const updated = await api(a.token, "/companies/me", "PUT", {
            ...profile, id: b.company.id, companyId: b.company.id, tradeName: "Nova marca"
        });
        assert.equal(updated.id, a.company.id);
        assert.equal((await api(await login(a.admin.email), "/companies/me")).tradeName, "Nova marca");
        assert.deepEqual(await api(b.token, "/companies/me"), original);
    });

    await t.test("Usuários de outra empresa ficam fora das listas e de todas as operações por ID", async () => {
        for (const [owner, other] of [[a, b], [b, a]]) {
            const users = await api(owner.token, "/users?companyId=" + other.company.id);
            assert.deepEqual(ids(users), [owner.admin.id, owner.user.id]);
            for (const item of [...users, await api(owner.token, "/users/" + owner.user.id)]) {
                assert.equal(item.companyId, owner.company.id);
                assert.doesNotMatch(JSON.stringify(item), /senha_hash|password|tokenVersion|versao_token/i);
            }
            const path = "/users/" + other.user.id;
            await unchanged(async () => {
                await api(owner.token, path, "GET", undefined, 404);
                await api(owner.token, path, "PUT", { name: "Alterado", email: "novo@example.test", role: "ADMIN" }, 404);
                await api(owner.token, path + "/password", "PATCH", { password: randomUUID() }, 404);
                await api(owner.token, path + "/status", "PATCH", { status: "INATIVO" }, 404);
                await api(owner.token, path, "DELETE", undefined, 404);
            });
        }
    });

    await t.test("Administrador preserva a capacidade de gerenciar sua empresa", async () => {
        const path = "/users/" + a.admin.id;
        await unchanged(async () => {
            await api(a.token, path, "DELETE", undefined, 403);
            await api(a.token, path + "/status", "PATCH", { status: "INATIVO" }, 403);
            await api(a.token, path, "PUT", { name: a.admin.name, email: a.admin.email, role: "USER" }, 403);
        });
        await api(a.token, "/auth/admin");
    });

    const notice = org => ({ title: "Aviso " + org.company.id, content: "Aviso da equipe",
        priority: "ALTA", scope: "ESPECIFICO", recipientIds: [org.user.id] });
    const task = org => ({ title: "Tarefa " + org.company.id, description: "Projeto interno",
        priority: "NORMAL", category: "Gestão", responsibleIds: [org.user.id] });
    for (const org of [a, b]) {
        org.notice = await api(org.token, "/announcements", "POST", notice(org), 201);
        org.task = await api(org.token, "/activities", "POST", task(org), 201);
    }

    await t.test("Avisos e atividades administrativos rejeitam edição e vínculos entre empresas", async () => {
        for (const [owner, other] of [[a, b], [b, a]]) {
            const nt = "/announcements/" + other.notice.id;
            const at = "/activities/" + other.task.id;
            assert.deepEqual(ids(await api(owner.token, "/announcements")), [owner.notice.id]);
            assert.deepEqual(ids(await api(owner.token, "/activities")), [owner.task.id]);
            await unchanged(async () => {
                for (const path of [nt, nt + "/recipients", at, at + "/responsibles"]) {
                    await api(owner.token, path, "GET", undefined, 404);
                }
                for (const path of [nt + "/publish", nt + "/archive", at + "/cancel"]) {
                    await api(owner.token, path, "PATCH", {}, 404);
                }
                await api(owner.token, nt, "DELETE", undefined, 404);
                await api(owner.token, nt, "PUT", notice(owner), 404);
                await api(owner.token, at, "PUT", task(owner), 404);
                const mixed = [owner.user.id, other.user.id];
                for (const [path, id, payload] of [
                    ["/announcements", owner.notice.id, { ...notice(owner), recipientIds: mixed }],
                    ["/activities", owner.task.id, { ...task(owner), responsibleIds: mixed }]
                ]) {
                    await api(owner.token, path, "POST", payload, 400);
                    await api(owner.token, path + "/" + id, "PUT", payload, 400);
                }
            });
        }
    });

    await t.test("Chaves estrangeiras compostas impedem referências cruzadas no próprio MySQL", async () => {
        await unchanged(async () => {
            for (const [statement, params] of [
                ["INSERT INTO atividades_responsaveis (fk_empresa,fk_atividade,fk_usuario) VALUES (?,?,?)",
                    [a.company.id, a.task.id, b.user.id]],
                ["INSERT INTO avisos_destinatarios (fk_empresa,fk_aviso,fk_usuario) VALUES (?,?,?)",
                    [a.company.id, b.notice.id, a.user.id]],
                ["INSERT INTO notificacoes (fk_empresa,fk_usuario,tipo,titulo,mensagem) VALUES (?,?,'SISTEMA','Teste','Teste')",
                    [a.company.id, b.user.id]]
            ]) {
                await assert.rejects(sql.execute(statement, params), error =>
                    ["ER_NO_REFERENCED_ROW", "ER_NO_REFERENCED_ROW_2"].includes(error.code)
                    && error.sqlState === "23000");
            }
        });
    });

    await t.test("Falha de auditoria reverte aviso, tarefas, destinatários e notificações", async () => {
        const { AnnouncementsService } = await import("../dist/modules/announcements/announcements.service.js");
        const { ActivitiesService } = await import("../dist/modules/activities/activities.service.js");
        // Fail the last insert of each transaction in the disposable schema only.
        await sql.query("ALTER TABLE logs_auditoria ADD CONSTRAINT test_audit CHECK (acao NOT IN ('PUBLICAR_AVISO','INICIAR_ATIVIDADE'))");
        try {
            await unchanged(async () => {
                await assert.rejects(new AnnouncementsService().publish(a.notice.id, a.admin),
                    { code: "ER_CHECK_CONSTRAINT_VIOLATED" });
                await assert.rejects(new ActivitiesService().updateMyStatus(a.task.id, "EM_ANDAMENTO", a.user),
                    { code: "ER_CHECK_CONSTRAINT_VIOLATED" });
            });
        } finally {
            await sql.query("ALTER TABLE logs_auditoria DROP CHECK test_audit");
        }
    });

    await t.test("Publicação geral e específica mantém destinatários e tarefas na empresa correta", async () => {
        for (const org of [a, b]) {
            await api(org.token, "/announcements/" + org.notice.id + "/publish", "PATCH", {});
        }
        const general = await api(a.token, "/announcements", "POST", {
            title: "Geral", content: "Para toda a empresa", scope: "TODOS", priority: "NORMAL"
        }, 201);
        await api(a.token, "/announcements/" + general.id + "/publish", "PATCH", {});
        assert.deepEqual(ids(await api(a.member, "/announcements/me")), [a.notice.id, general.id]);
        assert.deepEqual(ids(await api(b.member, "/announcements/me")), [b.notice.id]);
        assert.deepEqual(ids(await api(a.member, "/activities/me")), [a.task.id]);
        assert.deepEqual(ids(await api(b.member, "/activities/me")), [b.task.id]);
        const [rows] = await sql.execute("SELECT fk_usuario FROM avisos_destinatarios WHERE fk_aviso=? ORDER BY fk_usuario", [general.id]);
        assert.deepEqual(rows.map(r => r.fk_usuario), [a.admin.id, a.user.id]);
    });

    await t.test("Notificações, paginação e leitura em lote respeitam usuário e empresa", async () => {
        const list = token => api(token, "/notifications");
        const count = async token => (await api(token, "/notifications/unread-count")).totalUnread;
        const own = await list(a.member);
        assert.equal(own.pagination.total, 3);
        assert.equal(await count(a.member), 3);
        const page = await api(a.member, "/notifications?page=2&limit=1&unreadOnly=true");
        assert.equal(page.pagination.total, 3);
        assert.deepEqual(ids(page.notifications), [own.notifications[1].id]);
        for (const n of own.notifications) {
            assert.equal(n.companyId, a.company.id);
            assert.equal(n.userId, a.user.id);
        }
        const id = own.notifications[0].id;
        const path = "/notifications/" + id;
        const peers = [a.token, b.member];
        const before = await Promise.all(peers.map(list));
        await unchanged(async () => {
            for (const peer of peers) {
                await api(peer, path, "GET", undefined, 404);
                await api(peer, path + "/read", "PATCH", {}, 404);
            }
        });
        const read = await api(a.member, path + "/read", "PATCH", {});
        assert.equal(read.isRead, true);
        assert.ok(read.readAt);
        assert.equal((await api(a.member, path + "/read", "PATCH", {})).readAt, read.readAt);
        assert.equal((await api(a.member, "/notifications/read-all", "PATCH", {})).updatedCount, 2);
        assert.equal((await api(a.member, "/notifications/read-all", "PATCH", {})).updatedCount, 0);
        assert.equal(await count(await login(a.user.email)), 0);
        assert.deepEqual(await Promise.all(peers.map(list)), before);
    });

    await t.test("Publicações simultâneas geram um único aviso, registro e notificação", async () => {
        const { AnnouncementsService } = await import("../dist/modules/announcements/announcements.service.js");
        const service = new AnnouncementsService();
        const draft = await api(b.token, "/announcements", "POST", notice(b), 201);
        const results = await Promise.allSettled([
            service.publish(draft.id, b.admin), service.publish(draft.id, b.admin)
        ]);
        assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
        assert.equal(results.find(r => r.status === "rejected")?.reason.statusCode, 409);
        const [[row]] = await sql.execute(
            "SELECT (SELECT COUNT(*) FROM notificacoes WHERE tipo_entidade='AVISO' AND id_entidade=?) AS notices, " +
            "(SELECT COUNT(*) FROM logs_auditoria WHERE acao='PUBLICAR_AVISO' AND id_entidade=?) AS audits, " +
            "(SELECT COUNT(*) FROM avisos_destinatarios WHERE fk_aviso=?) AS recipients",
            [draft.id, draft.id, draft.id]
        );
        assert.deepEqual(row, { notices: 1, audits: 1, recipients: 1 });
    });

    await t.test("Alteração de perfil, senha, desativação e exclusão invalidam sessões anteriores", async () => {
        const path = "/users/" + a.user.id;
        await api(a.token, path, "PUT", { name: a.user.name, email: a.user.email, role: "ADMIN" });
        await api(a.member, "/auth/me", "GET", undefined, 401);
        const promoted = await login(a.user.email);
        await api(promoted, "/auth/admin");
        await api(a.token, path, "PUT", { name: a.user.name, email: a.user.email, role: "USER" });
        await api(promoted, "/users", "GET", undefined, 401);
        const demoted = await login(a.user.email);
        const replacement = randomUUID();
        await api(a.token, path + "/password", "PATCH", { password: replacement });
        await api(demoted, "/auth/me", "GET", undefined, 401);
        await login(a.user.email, password, 401);
        const fresh = await login(a.user.email, replacement);
        await api(a.token, path + "/status", "PATCH", { status: "INATIVO" });
        await api(fresh, "/auth/me", "GET", undefined, 401);
        await login(a.user.email, replacement, 401);
        await api(a.token, path + "/status", "PATCH", { status: "ATIVO" });
        await api(fresh, "/auth/me", "GET", undefined, 401);
        const restored = await login(a.user.email, replacement);
        await api(a.token, path, "DELETE");
        await api(restored, "/auth/me", "GET", undefined, 401);
        await login(a.user.email, replacement, 401);
        await api(a.token, path, "GET", undefined, 404);
        await api(b.member, "/auth/me");
        const reader = await connect();
        try {
            const [[record]] = await reader.execute("SELECT situacao, data_exclusao FROM usuarios WHERE id_usuario=?", [a.user.id]);
            assert.equal(record.situacao, "EXCLUIDO");
            assert.ok(record.data_exclusao);
        } finally {
            await reader.end();
        }
    });

    await t.test("Empresa inativa bloqueia sessões e novos logins apenas da própria empresa", async () => {
        await sql.execute("UPDATE empresas SET situacao='INATIVA' WHERE id_empresa=?", [b.company.id]);
        await api(b.token, "/companies/me", "GET", undefined, 401);
        await api(b.member, "/activities/me", "GET", undefined, 401);
        await login(b.user.email, password, 401);
        await api(a.token, "/companies/me");
    });
});
