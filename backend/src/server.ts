import app from "./app.js";
import conexao from "./config/database.js";

try {
    await conexao.query("SELECT 1");
    app.listen(3333, () => console.log("OmniAI rodando na porta 3333"));
} catch {
    console.error("Não foi possível iniciar a API. Verifique a conexão com o MySQL.");
    await conexao.end();
    process.exitCode = 1;
}
