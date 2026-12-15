import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("Painel do colaborador e navegação por perfil", async t => {
    const server = await createServer({
        server: { host: "127.0.0.1", port: 0 },
        define: { "import.meta.env.VITE_API_URL": JSON.stringify("http://api.test") }
    });
    await server.listen();
    t.after(() => server.close());
    const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
    t.after(() => browser.close());
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const user = { id: 2, name: "Ana Souza", role: "USER", companyId: 1 };
    const notice = { id: 3, title: "Reunião", content: "Pauta da equipe", isRead: false,
        creatorName: "Maria", publishedAt: new Date().toISOString() };
    const task = { id: 4, title: "Relatório", priority: "ALTA", category: "Gestão",
        description: "Enviar os resultados", myStatus: "PENDENTE", status: "EM_ANDAMENTO",
        isOverdue: true, dueAt: new Date(Date.now() - 86400000).toISOString() };
    const next = { ...task, id: 5, title: "Revisão", isOverdue: false,
        dueAt: new Date(Date.now() + 86400000).toISOString() };
    let limited = true;
    let failBell = true;
    let empty = false;
    let rejectUpdate = true;
    const patches = [];
    await page.route("**/*", async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.hostname === "127.0.0.1") return route.continue();
        if (url.hostname !== "api.test") return route.abort();
        const path = url.pathname;
        const send = (json, status = 200) => route.fulfill({ json, status });
        if (path === "/auth/login" && limited) {
            limited = false;
            return route.fulfill({
                status: 429, json: { message: "Aguarde" },
                headers: { "Retry-After": "90", "Access-Control-Expose-Headers": "Retry-After" }
            });
        }
        if (path === "/auth/login") return send({ user, token: "test" });
        if (request.headers().authorization !== "Bearer test") errors.push("JWT ausente");
        if (request.method() === "PATCH") patches.push(path);
        if (path === "/auth/logout") return send({ revoked: 1 });
        switch (path) {
            case "/announcements/me": return send(empty ? [] : [notice]);
            case "/announcements/me/3": return send(notice);
            case "/announcements/me/3/read":
                notice.isRead = true;
                return send({ message: "OK" });
            case "/announcements/me/unread-count": return send({ totalUnread: Number(!notice.isRead) });
            case "/conversations": return send([]);
            case "/notifications/unread-count":
                return failBell ? send({}, 503) : send({ totalUnread: notice.isRead ? 2 : 3 });
            case "/activities/me": return send(empty ? [] : [task, next]);
            case "/activities/me/4": return send(task);
            case "/activities/me/summary":
                return send({ pending: empty ? 0 : 1 + Number(task.myStatus === "PENDENTE"),
                    inProgress: Number(task.myStatus === "EM_ANDAMENTO"),
                    completed: Number(!empty && task.myStatus === "CONCLUIDA"),
                    overdue: Number(task.isOverdue), upcoming: Number(!empty) });
            case "/activities/me/4/status":
                if (rejectUpdate) return send({}, 409);
                task.myStatus = request.postDataJSON().status;
                task.isOverdue = task.myStatus !== "CONCLUIDA";
                return send(task);
            case "/companies/me": return send({ id: 1, name: "Omni" });
            case "/users": return send([]);
            default: errors.push(path); return send({}, 404);
        }
    });
    const text = value => page.getByText(value, { exact: true });
    const click = value => text(value).first().click();
    const submitLogin = async () => {
        await page.locator("input[type=email]").fill("ana@example.test");
        await page.locator("input[type=password]").fill("teste-local");
        await page.locator("button[type=submit]").click();
    };
    const login = async () => {
        await submitLogin();
        await text("Olá, Ana!").waitFor();
    };
    const navigate = path => page.evaluate(path => {
        history.pushState({}, "", path);
        window.dispatchEvent(new PopStateEvent("popstate"));
    }, path);
    await page.goto(new URL("/login", server.resolvedUrls.local[0]).href);
    await submitLogin();
    await text("Muitas tentativas de login. Aguarde 2 min.").waitFor();
    await login();
    await text("Prazo vencido").waitFor();
    assert.equal(await page.locator(".work-metric").count(), 6);
    assert.equal(await text("Usuários").count(), 0);
    failBell = false;
    await click("Tentar novamente");
    await page.locator(".work-bell").filter({ hasText: "3" }).waitFor();
    await click("Avisos não lidos");
    await click("Reunião");
    await page.locator(".work-detail").filter({ hasText: "Maria" }).waitFor();
    await click("Marcar como lido");
    await text("Você leu todos os avisos.").waitFor();
    await page.locator(".work-bell").filter({ hasText: "2" }).waitFor();
    await click("Dashboard");
    await click("Próximos prazos");
    await page.getByRole("button", { name: "Próximos 7 dias", pressed: true }).waitFor();
    await text("Revisão").waitFor();
    assert.equal(await text("Relatório").count(), 0);
    await click("Atrasadas");
    await click("Relatório");
    await text("Enviar os resultados").waitFor();
    await click("Iniciar atividade");
    await page.getByText(/Não foi possível confirmar/).waitFor();
    rejectUpdate = false;
    await click("Iniciar atividade");
    await click("Concluir atividade");
    await text("Nenhuma atividade com esse filtro.").waitFor();
    await click("Concluídas");
    await page.getByRole("button", { name: "Concluídas", pressed: true }).waitFor();
    await text("Atividade concluída").waitFor();
    assert.equal(await text("Prazo vencido").count(), 0);
    assert.deepEqual(patches, ["/announcements/me/3/read", ...Array(3).fill("/activities/me/4/status")]);
    await navigate("/dashboard/users");
    await text("Olá, Ana!").waitFor();
    assert.equal(new URL(page.url()).pathname, "/dashboard");
    assert.deepEqual(await page.locator(".work-metric strong").allTextContents(), ["0","1","0","1","0","1"]);
    for (const width of [1280, 820, 390, 320]) {
        await page.setViewportSize({ width, height: 800 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Overflow " + width);
    }
    empty = true;
    await page.getByLabel("Atualizar dados").click();
    await text("Nenhum aviso recebido.").waitFor();
    await text("Nenhuma atividade atribuída a você.").waitFor();
    await click("Sair da plataforma");
    user.role = "ADMIN";
    await login();
    await navigate("/dashboard/my-activities");
    await page.waitForURL("**/dashboard");
    await text("Usuários").first().waitFor();
    assert.equal(await page.locator(".work").count(), 0);
    assert.deepEqual(errors, []);
});
