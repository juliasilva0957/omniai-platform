
USE omniai_bd;

-- =====================================================
-- OMNIAI
-- SPRINT 6 - PAINEL DO COLABORADOR
-- =====================================================


-- =====================================================
-- 01. CHAVE COMPOSTA PARA ISOLAMENTO MULTIEMPRESA
-- =====================================================

ALTER TABLE usuarios
ADD CONSTRAINT uk_usuarios_id_empresa
UNIQUE (id_usuario, fk_empresa);


-- =====================================================
-- 02. TABELA DE AVISOS
-- =====================================================

CREATE TABLE IF NOT EXISTS avisos (

    id_aviso INT AUTO_INCREMENT PRIMARY KEY,

    fk_empresa INT NOT NULL,

    fk_criador INT NOT NULL,

    titulo VARCHAR(200) NOT NULL,

    conteudo TEXT NOT NULL,

    prioridade ENUM(
        'BAIXA',
        'NORMAL',
        'ALTA',
        'URGENTE'
    ) NOT NULL DEFAULT 'NORMAL',

    abrangencia ENUM(
        'TODOS',
        'ESPECIFICO'
    ) NOT NULL DEFAULT 'TODOS',

    situacao ENUM(
        'RASCUNHO',
        'PUBLICADO',
        'ARQUIVADO'
    ) NOT NULL DEFAULT 'RASCUNHO',

    data_publicacao TIMESTAMP NULL DEFAULT NULL,

    data_expiracao TIMESTAMP NULL DEFAULT NULL,

    data_criacao TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    data_atualizacao TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uk_avisos_id_empresa (
        id_aviso,
        fk_empresa
    ),

    CONSTRAINT fk_avisos_empresa
        FOREIGN KEY (fk_empresa)
        REFERENCES empresas(id_empresa),

    CONSTRAINT fk_avisos_criador
        FOREIGN KEY (fk_criador, fk_empresa)
        REFERENCES usuarios(id_usuario, fk_empresa),

    INDEX idx_avisos_empresa_situacao (
        fk_empresa,
        situacao,
        data_publicacao
    ),

    INDEX idx_avisos_expiracao (
        data_expiracao
    )

) ENGINE = InnoDB;


-- =====================================================
-- 03. DESTINATARIOS DOS AVISOS
-- =====================================================

CREATE TABLE IF NOT EXISTS avisos_destinatarios (

    id_aviso_destinatario INT AUTO_INCREMENT PRIMARY KEY,

    fk_empresa INT NOT NULL,

    fk_aviso INT NOT NULL,

    fk_usuario INT NOT NULL,

    lido BOOLEAN NOT NULL DEFAULT FALSE,

    data_leitura TIMESTAMP NULL DEFAULT NULL,

    data_criacao TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_aviso_destinatario_aviso
        FOREIGN KEY (fk_aviso, fk_empresa)
        REFERENCES avisos(id_aviso, fk_empresa),

    CONSTRAINT fk_aviso_destinatario_usuario
        FOREIGN KEY (fk_usuario, fk_empresa)
        REFERENCES usuarios(id_usuario, fk_empresa),

    CONSTRAINT uk_aviso_destinatario
        UNIQUE (fk_aviso, fk_usuario),

    INDEX idx_aviso_destinatario_leitura (
        fk_empresa,
        fk_usuario,
        lido
    )

) ENGINE = InnoDB;


-- =====================================================
-- 04. TABELA DE ATIVIDADES
-- =====================================================

CREATE TABLE IF NOT EXISTS atividades (

    id_atividade INT AUTO_INCREMENT PRIMARY KEY,

    fk_empresa INT NOT NULL,

    fk_criador INT NOT NULL,

    titulo VARCHAR(200) NOT NULL,

    descricao TEXT,

    categoria VARCHAR(100),

    prioridade ENUM(
        'BAIXA',
        'NORMAL',
        'ALTA',
        'URGENTE'
    ) NOT NULL DEFAULT 'NORMAL',

    situacao ENUM(
        'PENDENTE',
        'EM_ANDAMENTO',
        'CONCLUIDA',
        'CANCELADA'
    ) NOT NULL DEFAULT 'PENDENTE',

    data_inicio TIMESTAMP NULL DEFAULT NULL,

    data_prazo TIMESTAMP NULL DEFAULT NULL,

    data_conclusao TIMESTAMP NULL DEFAULT NULL,

    data_criacao TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    data_atualizacao TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uk_atividades_id_empresa (
        id_atividade,
        fk_empresa
    ),

    CONSTRAINT fk_atividades_empresa
        FOREIGN KEY (fk_empresa)
        REFERENCES empresas(id_empresa),

    CONSTRAINT fk_atividades_criador
        FOREIGN KEY (fk_criador, fk_empresa)
        REFERENCES usuarios(id_usuario, fk_empresa),

    INDEX idx_atividades_empresa_situacao (
        fk_empresa,
        situacao
    ),

    INDEX idx_atividades_empresa_prazo (
        fk_empresa,
        data_prazo
    )

) ENGINE = InnoDB;


-- =====================================================
-- 05. RESPONSAVEIS PELAS ATIVIDADES
-- =====================================================

CREATE TABLE IF NOT EXISTS atividades_responsaveis (

    id_atividade_responsavel INT AUTO_INCREMENT PRIMARY KEY,

    fk_empresa INT NOT NULL,

    fk_atividade INT NOT NULL,

    fk_usuario INT NOT NULL,

    situacao ENUM(
        'PENDENTE',
        'EM_ANDAMENTO',
        'CONCLUIDA'
    ) NOT NULL DEFAULT 'PENDENTE',

    data_atribuicao TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    data_inicio TIMESTAMP NULL DEFAULT NULL,

    data_conclusao TIMESTAMP NULL DEFAULT NULL,

    data_atualizacao TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_atividade_responsavel_atividade
        FOREIGN KEY (fk_atividade, fk_empresa)
        REFERENCES atividades(id_atividade, fk_empresa),

    CONSTRAINT fk_atividade_responsavel_usuario
        FOREIGN KEY (fk_usuario, fk_empresa)
        REFERENCES usuarios(id_usuario, fk_empresa),

    CONSTRAINT uk_atividade_responsavel
        UNIQUE (fk_atividade, fk_usuario),

    INDEX idx_atividade_responsavel_situacao (
        fk_empresa,
        fk_usuario,
        situacao
    )

) ENGINE = InnoDB;


-- =====================================================
-- 06. TABELA DE NOTIFICACOES
-- =====================================================

CREATE TABLE IF NOT EXISTS notificacoes (

    id_notificacao INT AUTO_INCREMENT PRIMARY KEY,

    fk_empresa INT NOT NULL,

    fk_usuario INT NOT NULL,

    tipo ENUM(
        'AVISO',
        'ATIVIDADE',
        'PRAZO',
        'MENSAGEM',
        'SOLICITACAO',
        'APROVACAO',
        'AUTOMACAO',
        'SISTEMA'
    ) NOT NULL,

    titulo VARCHAR(200) NOT NULL,

    mensagem TEXT NOT NULL,

    tipo_entidade VARCHAR(100),

    id_entidade INT,

    lida BOOLEAN NOT NULL DEFAULT FALSE,

    data_leitura TIMESTAMP NULL DEFAULT NULL,

    data_criacao TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_notificacoes_empresa
        FOREIGN KEY (fk_empresa)
        REFERENCES empresas(id_empresa),

    CONSTRAINT fk_notificacoes_usuario
        FOREIGN KEY (fk_usuario, fk_empresa)
        REFERENCES usuarios(id_usuario, fk_empresa),

    INDEX idx_notificacoes_usuario_leitura (
        fk_empresa,
        fk_usuario,
        lida,
        data_criacao
    ),

    INDEX idx_notificacoes_entidade (
        fk_empresa,
        tipo_entidade,
        id_entidade
    )

) ENGINE = InnoDB;


-- =====================================================
-- 07. VERIFICACAO DAS TABELAS
-- =====================================================

SHOW TABLES;

DESCRIBE avisos;

DESCRIBE avisos_destinatarios;

DESCRIBE atividades;

DESCRIBE atividades_responsaveis;

DESCRIBE notificacoes;
