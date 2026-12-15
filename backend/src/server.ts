import app from "./app.js";
import conexao from "./config/database.js";

// TESTE DE CONEXÃO COM MYSQL

async function testarConexao() {

    try {

        const [resultado] =
            await conexao.query("SELECT 1 AS teste");

        console.log("MySQL conectado com sucesso!");

        console.log(resultado);

    } catch (erro) {

        console.error(
            "Erro ao conectar com MySQL:",
            erro
        );
    }
}

testarConexao();

// INICIALIZAÇÃO DO SERVIDOR

app.listen(3333, () => {

    console.log("OmniAI rodando na porta 3333");
});