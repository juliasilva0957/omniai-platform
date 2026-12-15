import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createHmac, randomBytes } from "node:crypto";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("Mensagens em tempo real com Express, MySQL e dois perfis", async (t) => {
    const root = fileURLToPath(new URL("../", import.meta.url));
    process.chdir(fileURLToPath(new URL("../../backend/", import.meta.url)));
    const backend = createRequire(new URL("../../backend/package.json", import.meta.url));
    const { startFixture } = await import("../../backend/tests/mysql-fixture.mjs");
    process.env.CORS_ORIGINS = "http://localhost:5173";
    const secret=randomUUID(), token=randomUUID();
    Object.assign(process.env, {
        WHATSAPP_APP_SECRET:secret, WHATSAPP_VERIFY_TOKEN:randomUUID(),
        WHATSAPP_KEY:randomBytes(32).toString("hex"), WHATSAPP_GRAPH_VERSION:"v22.0"
    });
    const sent=[];
    const original=globalThis.fetch;
    t.mock.method(globalThis,"fetch",async(url,options)=>{
        if(!String(url).startsWith("https://graph.facebook.com/")) return original(url,options);
        if(options.headers.Authorization!=="Bearer "+token) return new Response("",{status:401});
        if(options.method==="GET") return Response.json({id:"12345678",display_phone_number:"+55"});
        sent.push(JSON.parse(options.body));
        return Response.json({messages:[{id:"wamid.browser"}]});
    });
    const { base, sql } = await startFixture(t);
    const password = randomUUID();
    const hash = await backend("bcrypt").hash(password, 4);
    await sql.execute(
        "INSERT INTO empresas(id_empresa,razao_social,nome_fantasia,cnpj,email) VALUES (1,'Empresa','Empresa','00000000000001','empresa@teste.example')",
    );
    await sql.execute(
        "INSERT INTO usuarios(id_usuario,nome,email,senha_hash,perfil,fk_empresa) VALUES (1,'Ana','ana@teste.example',?,'USUARIO',1),(2,'Bruno','bruno@teste.example',?,'ADMINISTRADOR',1)",
        [hash, hash],
    );
    await sql.query("INSERT INTO canais(fk_empresa,nome,provedor) VALUES (1,'Interno','INTERNO')");
    const server = await createServer({
        root,
        server: {
            host: "127.0.0.1",
            port: 0,
            proxy: {
                "/api": {
                    target: base,
                    ws: true,
                    configure(proxy) {
                        proxy.on("proxyReqWs", (req) => req.setHeader("origin", "http://localhost:5173"));
                    },
                    rewrite: (path) => path.slice(4),
                },
            },
        },
        define: { "import.meta.env.VITE_API_URL": JSON.stringify("/api") },
    });
    await server.listen();
    t.after(() => server.close());
    const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
    t.after(() => browser.close());

    const errors = [];
    async function login(name, width) {
        const page = await browser.newPage({ viewport: { width, height: 850 } });
        page.setDefaultTimeout(20000);
        page.on("pageerror", (error) => errors.push(error.message));
        await page.route("https://**/*", (route) => route.abort());
        await page.goto(new URL("/login", server.resolvedUrls.local[0]).href);
        await page.locator("#email").fill(name + "@teste.example");
        await page.locator("#password").fill(password);
        await page.getByText("Entrar na plataforma").click();
        await page.locator('a[href="/dashboard/messages"]').first().click();
        await page.getByText("Em tempo real").waitFor();
        return page;
    }
    const ana = await login("ana", 390),
        bruno = await login("bruno", 1366);
    const button = (page, name) => page.getByRole("button", { name, exact: true }).first().click();
    await button(bruno, "Gerenciar canais");
    await bruno.getByText("WhatsApp Business").waitFor();
    await bruno.getByLabel("ID do número de telefone").fill("12345678");
    await bruno.getByLabel("Token de acesso").fill(token);
    await button(bruno,"Conectar WhatsApp");
    await bruno.getByText("Credenciais verificadas e salvas.").waitFor();
    assert.equal(await bruno.getByLabel("Token de acesso").inputValue(),"");
    await button(bruno, "Fechar");
    await button(ana, "Nova conversa");
    await ana.getByLabel("Bruno").check();
    await button(ana, "Iniciar conversa");
    await ana.locator("textarea").fill("Bom dia, equipe!");
    await button(ana, "Enviar");
    await bruno.locator(".mc-item").filter({ hasText: "Bom dia, equipe!" }).waitFor();
    await bruno.locator('a[href="/dashboard/notifications"]').click();
    await bruno.getByText("Abrir conversa").click();
    await bruno.locator("article").getByText("Bom dia, equipe!").waitFor();
    await ana.locator('[aria-label="Lida"]').waitFor();
    await bruno.locator("textarea").fill("Recebido!");
    await bruno.locator("textarea").press("Enter");
    await ana.locator("article").getByText("Recebido!", { exact: true }).waitFor();
    for (const page of [ana, bruno]) {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.ok(
            await page.locator("textarea").evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight),
        );
    }
    await button(ana, "Detalhes da conversa");
    await button(ana, "Arquivar");
    await ana.getByText("Desarquivar", { exact: true }).waitFor();
    await button(ana, "Fechar");
    await button(ana, "Voltar");
    await button(ana, "Arquivadas");
    await ana.locator(".mc-item").getByText("Bruno").waitFor();
    async function webhook(event){
        const body=JSON.stringify({object:"whatsapp_business_account",entry:[{changes:[{field:"messages",
            value:{metadata:{phone_number_id:"12345678"},...event}}]}]});
        const signature=createHmac("sha256",secret).update(body).digest("hex");
        const response=await fetch(base+"/webhooks/whatsapp",{method:"POST",body,headers:{
            "Content-Type":"application/json","X-Hub-Signature-256":"sha256="+signature}});
        assert.equal(response.status,200);
    }
    const incoming={messages:[{type:"text",id:"wamid.external",from:"5511999999999",
        text:{body:"Preciso de atendimento"},timestamp:String(Math.floor(Date.now()/1000))}]};
    await webhook(incoming);
    await webhook(incoming);
    await bruno.locator(".mc-item").filter({hasText:"Preciso de atendimento"}).click();
    await bruno.getByText(/Responda até/).waitFor();
    await bruno.locator("article").getByText("Preciso de atendimento").waitFor();
    assert.equal(await bruno.locator("article").count(),1);
    await bruno.locator("textarea").fill("Posso ajudar?");
    await button(bruno,"Enviar");
    await bruno.locator("article small").filter({hasText:"Enviada"}).waitFor();
    assert.equal(sent.length,1);
    assert.equal(sent[0].to,"5511999999999");
    assert.equal(sent[0].text.body,"Posso ajudar?");
    await webhook({statuses:[{id:"wamid.browser",status:"delivered"}]});
    await bruno.locator("article small").filter({hasText:"Entregue"}).waitFor();
    await button(ana,"Todas");
    assert.equal(await ana.getByText(/Preciso de atendimento/).count(),0);
    await sql.query("UPDATE mensagens SET recebida_em=NOW()-INTERVAL 25 HOUR WHERE tipo_remetente='EXTERNO'");
    await button(bruno,"Atualizar");
    await bruno.getByText(/Janela de 24 horas encerrada/).waitFor();
    assert.ok(await bruno.locator("textarea").isDisabled());
    assert.deepEqual(errors, []);
    await Promise.all([ana.close(), bruno.close()]);
});
