-- Execute com scripts/setup-local.mjs que chama scripts/migrate-messaging.mjs.
-- As três tabelas originais vazias já existem no esquema inicial.
ALTER TABLE canais
    ADD COLUMN fk_empresa INT NOT NULL,
    ADD UNIQUE KEY uk_canal_empresa (id_canal,fk_empresa),
    ADD UNIQUE KEY uk_empresa_canal_nome (fk_empresa,nome),
    ADD FOREIGN KEY (fk_empresa) REFERENCES empresas(id_empresa);

ALTER TABLE conversas
    ADD COLUMN fk_empresa INT NOT NULL,
    ADD COLUMN tipo ENUM('DIRETA','GRUPO') NOT NULL,
    ADD COLUMN titulo VARCHAR(100) NULL,
    ADD COLUMN par_direto VARCHAR(48) CHARACTER SET ascii NULL,
    ADD UNIQUE KEY uk_conversa_empresa (id_conversa,fk_empresa),
    ADD UNIQUE KEY uk_par_direto (fk_empresa,fk_canal,par_direto),
    ADD FOREIGN KEY (fk_usuario,fk_empresa) REFERENCES usuarios(id_usuario,fk_empresa),
    ADD FOREIGN KEY (fk_canal,fk_empresa) REFERENCES canais(id_canal,fk_empresa);

CREATE TABLE IF NOT EXISTS conversas_participantes (
    fk_conversa INT NOT NULL, fk_empresa INT NOT NULL, fk_usuario INT NOT NULL,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    arquivada BOOLEAN NOT NULL DEFAULT FALSE, silenciada BOOLEAN NOT NULL DEFAULT FALSE,
    apos_mensagem INT NOT NULL DEFAULT 0,
    entrada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(fk_conversa,fk_empresa,fk_usuario),
    INDEX idx_minhas_conversas (fk_usuario,fk_empresa,ativo),
    FOREIGN KEY (fk_conversa,fk_empresa) REFERENCES conversas(id_conversa,fk_empresa),
    FOREIGN KEY (fk_usuario,fk_empresa) REFERENCES usuarios(id_usuario,fk_empresa)
) ENGINE=InnoDB;

ALTER TABLE mensagens
    ADD COLUMN fk_empresa INT NOT NULL,
    ADD COLUMN fk_remetente INT NULL,
    ADD COLUMN chave_cliente CHAR(36) CHARACTER SET ascii NULL,
    ADD UNIQUE KEY uk_mensagem_empresa (id_mensagem,fk_conversa,fk_empresa),
    ADD UNIQUE KEY uk_reenvio (fk_empresa,fk_conversa,fk_remetente,chave_cliente),
    ADD INDEX idx_historico (fk_conversa,fk_empresa,id_mensagem),
    ADD FOREIGN KEY (fk_conversa,fk_empresa) REFERENCES conversas(id_conversa,fk_empresa),
    ADD FOREIGN KEY (fk_conversa,fk_empresa,fk_remetente)
        REFERENCES conversas_participantes(fk_conversa,fk_empresa,fk_usuario);

CREATE TABLE IF NOT EXISTS mensagens_leituras (
    fk_mensagem INT NOT NULL, fk_conversa INT NOT NULL, fk_empresa INT NOT NULL, fk_usuario INT NOT NULL,
    lida_em TIMESTAMP NULL,
    PRIMARY KEY(fk_mensagem,fk_conversa,fk_empresa,fk_usuario),
    INDEX idx_pendentes (fk_empresa,fk_usuario,fk_conversa,lida_em,fk_mensagem),
    FOREIGN KEY (fk_mensagem,fk_conversa,fk_empresa) REFERENCES mensagens(id_mensagem,fk_conversa,fk_empresa),
    FOREIGN KEY (fk_conversa,fk_empresa,fk_usuario) REFERENCES conversas_participantes(fk_conversa,fk_empresa,fk_usuario)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contatos_externos (
    id_contato INT AUTO_INCREMENT PRIMARY KEY, fk_empresa INT NOT NULL, fk_canal INT NOT NULL,
    identificador VARCHAR(191) NOT NULL, nome VARCHAR(150) NOT NULL,
    UNIQUE KEY uk_contato_canal (fk_empresa,fk_canal,identificador),
    FOREIGN KEY (fk_canal,fk_empresa) REFERENCES canais(id_canal,fk_empresa)
) ENGINE=InnoDB;

INSERT INTO canais (fk_empresa,nome,provedor)
SELECT e.id_empresa,'Interno','INTERNO' FROM empresas e
WHERE NOT EXISTS (SELECT 1 FROM canais c WHERE c.fk_empresa=e.id_empresa AND c.provedor='INTERNO');
