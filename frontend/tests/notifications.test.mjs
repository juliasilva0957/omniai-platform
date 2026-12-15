import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("Central de notificações com Express, MySQL e dois perfis", async t => {
    const root = fileURLToPath(new URL("../", import.meta.url));
    process.chdir(fileURLToPath(new URL("../../backend/", import.meta.url)));
    const backend = createRequire(new URL("../../backend/package.json", import.meta.url));
    const { startFixture } = await import("../../backend/tests/mysql-fixture.mjs");
    const { base, sql } = await startFixture(t);
    const password = randomUUID();
    const hash = await backend("bcrypt").hash(password, 4);
    await sql.execute("INSERT INTO empresas(id_empresa,razao_social,nome_fantasia,cnpj,email) VALUES (1,'Empresa','Empresa','00000000000001','empresa@teste.example')");
    await sql.execute("INSERT INTO usuarios(id_usuario,nome,email,senha_hash,perfil,fk_empresa) VALUES (1,'Ana','ana@teste.example',?,'USUARIO',1),(2,'Bruno','bruno@teste.example',?,'ADMINISTRADOR',1)",[hash,hash]);
    await sql.execute(`INSERT INTO avisos(id_aviso,fk_empresa,fk_criador,titulo,conteudo,situacao,data_publicacao,data_expiracao)
        VALUES (1,1,2,'Encontro de equipe','A reunião será na sala Horizonte.','PUBLICADO',NOW(),NULL),
        (2,1,2,'Inscrições','Aviso vencido','PUBLICADO',NOW()-INTERVAL 2 DAY,NOW()-INTERVAL 1 DAY)`);
    await sql.execute("INSERT INTO avisos_destinatarios(fk_empresa,fk_aviso,fk_usuario) VALUES (1,1,1),(1,2,1)");
    await sql.execute(`INSERT INTO atividades(id_atividade,fk_empresa,fk_criador,titulo,descricao,situacao) VALUES
        (1,1,2,'Relatório mensal','Consolidar os resultados de novembro.','PENDENTE'),
        (2,1,2,'Pesquisa interna','Cancelada pela equipe','CANCELADA')`);
    await sql.execute("INSERT INTO atividades_responsaveis(fk_empresa,fk_atividade,fk_usuario) VALUES (1,1,1),(1,2,1)");
    const add = (type, title, message, id = null, user = 1, read = false) => sql.execute(
        "INSERT INTO notificacoes(fk_empresa,fk_usuario,tipo,titulo,mensagem,tipo_entidade,id_entidade,lida) VALUES (1,?,?,?,?,?,?,?)",
        [user,type,title,message,id ? type : null,id,read]);
    for (let n=0; n<8; n++) await add("SISTEMA","Atualização " + n,"As configurações da sua conta foram atualizadas.");
    await add("ATIVIDADE","Pesquisa interna","Uma atividade foi cancelada.",2);
    await add("AVISO","Inscrições para o workshop","Sua empresa publicou um novo comunicado.",2);
    await add("PRAZO","Planejamento trimestral","O prazo desta atividade termina amanhã.",null,1,true);
    await add("ATIVIDADE","Relatório mensal","Você recebeu uma nova atividade.",1);
    await add("AVISO","Encontro de equipe","Sua empresa publicou um novo comunicado.",1);
    await add("ATIVIDADE","Somente administração","A equipe concluiu a atividade.",1,2);
    const server = await createServer({
        root, server: { host: "127.0.0.1", port: 0,
            proxy: { "/api": { target: base, rewrite: path => path.slice(4) } } },
        define: { "import.meta.env.VITE_API_URL": JSON.stringify("/api") }
    });
    await server.listen();
    t.after(() => server.close());
    const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("https://**/*", route => route.abort());
    const button = name => page.getByRole("button", { name, exact: true }).click();
    const row = title => page.getByRole("article").filter({ hasText: title });
    const login = async name => {
        await page.locator("#email").fill(name+"@teste.example");
        await page.locator("#password").fill(password);
        await button("Entrar na plataforma");
    };
    const category = type => page.getByLabel("Categoria", { exact: true }).selectOption(type);
    await page.goto(new URL("/login",server.resolvedUrls.local[0]).href);
    await login("ana");
    await page.locator(".work-bell").click();
    await page.getByText("Página 1 de 2").waitFor();
    assert.equal(await page.getByRole("article").count(),10);
    assert.equal(await row("Somente administração").count(),0);
    for (const width of [1366, 820, 320, 390]) {
        await page.setViewportSize({width,height:900});
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Overflow " + width);
        if (process.env.OMNIA_PREVIEW && [1366,390].includes(width)) {
            await page.screenshot({path:join(process.env.OMNIA_PREVIEW,"central-"+width+".png")});
        }
    }
    await button("Próxima página");
    await page.getByText("Página 2 de 2").waitFor();
    assert.equal(await page.getByRole("article").count(),3);
    await button("Página anterior");
    await row("Relatório mensal").getByText("Ver atividade").click();
    await page.getByText("Consolidar os resultados de novembro.").waitFor();
    await page.keyboard.press("Escape");
    await row("Pesquisa interna").getByText("Ver atividade").click();
    await page.getByText(/Esta atividade foi cancelada/).waitFor();
    await button("Voltar às notificações");
    await category("AVISO");
    await page.getByText("1–2 de 2").waitFor();
    await row("Inscrições").getByText("Ver aviso").click();
    await page.getByText(/Este aviso foi arquivado/).waitFor();
    await button("Fechar detalhes");
    await row("Encontro de equipe").getByText("Ver aviso").click();
    await page.getByText("A reunião será na sala Horizonte.").waitFor();
    await button("Fechar detalhes");
    await button("Não lidas");
    await row("Encontro de equipe").getByText("Marcar como lida").click();
    await page.getByText("1–1 de 1").waitFor();
    assert.equal(await row("Encontro de equipe").count(),0);
    await button("Marcar todas como lidas");
    await button("Cancelar");
    await button("Marcar todas como lidas");
    await button("Confirmar leitura");
    await page.getByText("Nenhuma notificação neste filtro").waitFor();
    await button("Ver todas as notificações");
    await page.getByText("Página 1 de 2").waitFor();
    assert.equal(await page.locator(".nt-unread").count(),0);
    const [[record]] = await sql.query("SELECT lido FROM avisos_destinatarios WHERE fk_aviso=1");
    assert.equal(record.lido,0);
    await page.getByRole("link", { name:"Dashboard", exact:true }).click();
    await page.locator(".work-bell").filter({hasText:"0"}).waitFor();
    await button("Sair da plataforma");
    await login("bruno");
    await page.locator(".admin-notification-bell").filter({hasText:"1"}).click();
    await row("Somente administração").getByText("Ver atividade").click();
    await page.getByText("Consolidar os resultados de novembro.").waitFor();
    await button("Fechar detalhes");
    assert.equal(await page.getByRole("article").count(),1);
    assert.deepEqual(errors,[]);
});
