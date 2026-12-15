CREATE TABLE IF NOT EXISTS sessoes (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    fk_usuario INT NOT NULL,
    fk_empresa INT NOT NULL,
    versao INT UNSIGNED NOT NULL,
    dispositivo VARCHAR(120) NOT NULL,
    criada_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expira_em TIMESTAMP NOT NULL,
    revogada_em TIMESTAMP NULL,
    inscricao_mfa VARCHAR(512) NULL,
    inscricao_expira TIMESTAMP NULL,
    INDEX idx_sessoes_usuario (fk_usuario, fk_empresa, criada_em),
    FOREIGN KEY (fk_usuario, fk_empresa) REFERENCES usuarios(id_usuario, fk_empresa)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS fatores_mfa (
    fk_usuario INT NOT NULL,
    fk_empresa INT NOT NULL,
    segredo VARCHAR(512) NOT NULL,
    ultimo_passo BIGINT NOT NULL,
    ativado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (fk_usuario, fk_empresa),
    FOREIGN KEY (fk_usuario, fk_empresa) REFERENCES usuarios(id_usuario, fk_empresa)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS codigos_recuperacao (
    digest BINARY(32) PRIMARY KEY,
    fk_usuario INT NOT NULL,
    fk_empresa INT NOT NULL,
    finalidade ENUM('SENHA','MFA') NOT NULL,
    versao INT UNSIGNED NOT NULL,
    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (fk_usuario, fk_empresa) REFERENCES usuarios(id_usuario, fk_empresa)
) ENGINE=InnoDB;
