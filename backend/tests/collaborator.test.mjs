import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { startFixture } from "./mysql-fixture.mjs";
import bcrypt from "bcrypt";

test("Colaborador | API, leitura, prazos, responsáveis e isolamento", async t => {
    const { api, sql, connect } = await startFixture(t);
    const execute = sql.execute.bind(sql);
    const password = randomUUID();
    const hash = await bcrypt.hash(password, 4);
    for (const id of [1, 2]) {
        await execute("INSERT INTO empresas (id_empresa, razao_social, nome_fantasia, cnpj, email) VALUES (?, 'Firma', 'Firma', ?, ?)",
            [id, String(id).padStart(14, "0"), id + "@firma.test"]);
    }
    for (const id of [1, 2, 3]) {
        await execute("INSERT INTO usuarios (id_usuario, nome, email, senha_hash, fk_empresa) VALUES (?, 'Ana', ?, ?, ?)",
            [id, id + "@ana.test", hash, id === 3 ? 2 : 1]);
    }
    await execute("INSERT INTO avisos (id_aviso, fk_empresa, fk_criador, titulo, conteudo, situacao, data_publicacao) VALUES (1,1,2,'Aviso','Texto','PUBLICADO',NOW()), (2,1,2,'Rascunho','Texto','RASCUNHO',NOW())");
    await execute("INSERT INTO avisos_destinatarios (fk_empresa, fk_aviso, fk_usuario) VALUES (1,1,1),(1,2,1)");
    await execute("INSERT INTO notificacoes (fk_empresa, fk_usuario, tipo, titulo, mensagem, tipo_entidade, id_entidade) VALUES (1,1,'AVISO','Aviso','Texto','AVISO',1)");
    await execute("INSERT INTO atividades (id_atividade, fk_empresa, fk_criador, titulo, data_prazo) VALUES (1,1,2,'Prazo',NOW() - INTERVAL 1 DAY),(2,1,2,'Futura',NOW() + INTERVAL 2 DAY),(3,1,2,'Distante',NOW() + INTERVAL 8 DAY)");
    await execute("INSERT INTO atividades_responsaveis (fk_empresa, fk_atividade, fk_usuario) VALUES (1,1,1),(1,1,2),(1,2,1),(1,3,1)");

    const login = async id => (await api("", "/auth/login", "POST", { email: id + "@ana.test", password })).token;
    const ana = await login(1);
    const colleague = await login(2);
    const other = await login(3);
    const counts = async token => [
        (await api(token, "/announcements/me/unread-count")).totalUnread,
        (await api(token, "/notifications/unread-count")).totalUnread
    ];
    assert.deepEqual(await counts(ana), [1, 1]);
    assert.deepEqual(await counts(other), [0, 0]);
    assert.deepEqual((await api(ana, "/announcements/me")).map(a => a.id), [1]);
    for (const outsider of [other, colleague]) {
        await api(outsider, "/announcements/me/1", "GET", undefined, 404);
        await api(outsider, "/announcements/me/1/read", "PATCH", {}, 404);
        await api(outsider, "/activities/me/2", "GET", undefined, 404);
        await api(outsider, "/activities/me/2/status", "PATCH", { status: "EM_ANDAMENTO" }, 404);
    }
    await api(ana, "/announcements/me/1/read", "PATCH", {});
    const again = await login(1);
    assert.equal((await api(again, "/announcements/me/1")).isRead, true);
    assert.deepEqual(await counts(again), [0, 0]);
    assert.deepEqual(await api(other, "/activities/me"), []);
    assert.deepEqual((await api(ana, "/activities/me")).map(a => a.isOverdue), [true, false, false]);
    const summary = () => api(ana, "/activities/me/summary");
    assert.deepEqual(await summary(), { total: 3, pending: 3, inProgress: 0, completed: 0, overdue: 1, upcoming: 1 });
    const update = (status, expected) => api(ana, "/activities/me/1/status", "PATCH", { status }, expected);
    await update("CONCLUIDA", 409);
    await Promise.all([update("EM_ANDAMENTO"), update("EM_ANDAMENTO")]);
    assert.equal((await summary()).inProgress, 1);
    await Promise.all([update("CONCLUIDA"), update("CONCLUIDA")]);
    assert.equal((await api(again, "/activities/me/1")).myStatus, "CONCLUIDA");
    assert.equal((await api(colleague, "/activities/me/1")).myStatus, "PENDENTE");
    assert.deepEqual(await summary(), { total: 3, pending: 2, inProgress: 0, completed: 1, overdue: 0, upcoming: 1 });
    const reader = await connect();
    try {
        const [[row]] = await reader.query(
            "SELECT d.lido, d.data_leitura, n.lida, r.situacao, r.data_inicio, r.data_conclusao " +
            "FROM avisos_destinatarios d JOIN notificacoes n ON n.fk_usuario=d.fk_usuario AND n.id_entidade=d.fk_aviso " +
            "JOIN atividades_responsaveis r ON r.fk_usuario=d.fk_usuario " +
            "WHERE d.fk_aviso=1 AND d.fk_usuario=1 AND r.fk_atividade=1"
        );
        assert.equal(row.lido, 1);
        assert.equal(row.lida, 1);
        assert.equal(row.situacao, "CONCLUIDA");
        assert.ok(row.data_leitura && row.data_inicio && row.data_conclusao);
        const [logs] = await reader.query("SELECT acao FROM logs_auditoria WHERE fk_usuario=1 ORDER BY id_log_auditoria");
        assert.deepEqual(logs.map(log => log.acao), ["INICIAR_ATIVIDADE", "CONCLUIR_ATIVIDADE"]);
    } finally {
        await reader.end();
    }
});
