import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("Recuperação, MFA e sessões com Express e MySQL", async t => {
    const root = fileURLToPath(new URL("../", import.meta.url));
    process.chdir(fileURLToPath(new URL("../../backend/", import.meta.url)));
    const requireBackend = createRequire(new URL("../../backend/package.json", import.meta.url));
    const { TOTP } = requireBackend("otpauth");
    const { startFixture } = await import("../../backend/tests/mysql-fixture.mjs");
    const { base, sql } = await startFixture(t);
    const email = "pessoa@teste.example";
    const password = randomUUID();
    const replacement = randomUUID();
    await sql.execute("INSERT INTO empresas(id_empresa,razao_social,nome_fantasia,cnpj,email) VALUES (1,'Empresa','Empresa','00000000000001',?)",[email]);
    await sql.execute("INSERT INTO usuarios(nome,email,senha_hash,fk_empresa) VALUES ('Ana',?,?,1)",
        [email,await requireBackend("bcrypt").hash(password,4)]);
    const server = await createServer({
        root, server: { host: "127.0.0.1", port: 0,
            proxy: { "/api": { target: base, rewrite: path => path.slice(4) } } },
        define: { "import.meta.env.VITE_API_URL": JSON.stringify("/api") }
    });
    await server.listen();
    t.after(() => server.close());
    const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(12000);
    await page.route("https://**/*", route => route.abort());
    const button = name => page.getByRole("button",{ name, exact: true }).click();
    const link = name => page.getByRole("link",{ name, exact: true }).click();
    const fill = (name,value) => page.locator('[name="'+name+'"]').fill(value);
    const login = async pass => {
        await page.locator("#email").fill(email);
        await page.locator("#password").fill(pass);
        await button("Entrar na plataforma");
    };
    await page.goto(new URL("/login",server.resolvedUrls.local[0]).href);
    await login(password);
    await link("Segurança");
    await button("Gerar chave de recuperação");
    await fill("password",password);
    await button("Gerar chave de recuperação");
    const key = await page.locator("code").innerText();
    await button("Guardei os dados");
    await button("Sair da plataforma");
    await link("Esqueci minha senha");
    await fill("email",email);
    await fill("key",key);
    await fill("newPassword",replacement);
    await fill("repeat",replacement);
    await button("Redefinir senha");
    await page.getByText(/Senha redefinida/).waitFor();
    await link("Voltar ao login");
    await login(replacement);
    await link("Segurança");
    await button("Ativar segundo fator");
    await fill("password",replacement);
    await button("Ativar segundo fator");
    const secret = await page.locator("code").innerText();
    await fill("code",new TOTP({secret}).generate());
    await button("Confirmar ativação");
    await page.getByRole("button",{ name: "Guardei os dados" }).waitFor();
    const codes = await page.locator("code").allTextContents();
    assert.equal(codes.length,8);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await button("Guardei os dados");
    await button("Sair da plataforma");
    await login(replacement);
    await page.locator("#mfa").fill(codes[0]);
    await button("Confirmar código");
    await link("Segurança");
    await page.getByText(/7 códigos de reserva/).waitFor();
    page.once("dialog", dialog => dialog.accept());
    await button("Encerrar todas as sessões");
    await page.waitForURL("**/login");
    const [[row]] = await sql.query("SELECT COUNT(*) AS total FROM sessoes WHERE revogada_em IS NULL");
    assert.equal(row.total,0);
});
