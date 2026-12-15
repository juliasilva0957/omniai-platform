CREATE TABLE IF NOT EXISTS integracoes_whatsapp (
    fk_empresa INT PRIMARY KEY, fk_canal INT NOT NULL,
    fk_responsavel INT NOT NULL, telefone_id VARCHAR(30) NOT NULL UNIQUE,
    credencial TEXT NOT NULL,
    FOREIGN KEY (fk_canal,fk_empresa) REFERENCES canais(id_canal,fk_empresa),
    FOREIGN KEY (fk_responsavel,fk_empresa) REFERENCES usuarios(id_usuario,fk_empresa)
) ENGINE=InnoDB;
ALTER TABLE mensagens
    DROP INDEX id_mensagem_externa,
    MODIFY id_mensagem_externa VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin,
    ADD UNIQUE KEY uk_id_externo(fk_empresa,id_mensagem_externa),
    ADD COLUMN entrega ENUM('PENDENTE','ENVIADA','ENTREGUE','LIDA','FALHOU','INCERTA') NULL,
    ADD COLUMN recebida_em DATETIME NULL,
    MODIFY tipo_remetente ENUM('USUARIO','ASSISTENTE','SISTEMA','EXTERNO') NOT NULL;
