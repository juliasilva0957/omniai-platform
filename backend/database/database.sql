CREATE DATABASE IF NOT EXISTS omniai_bd
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE omniai_bd;

CREATE TABLE IF NOT EXISTS usuarios (
    id_usuario INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(150) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    senha_hash VARCHAR(255),
    perfil ENUM('USUARIO', 'ADMINISTRADOR')
        NOT NULL DEFAULT 'USUARIO',
    data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS empresas (
    id_empresa INT AUTO_INCREMENT PRIMARY KEY,
    razao_social VARCHAR(200) NOT NULL,
    nome_fantasia VARCHAR(200) NOT NULL,
    cnpj CHAR(14) NOT NULL UNIQUE,
    email VARCHAR(150) NOT NULL,
    telefone VARCHAR(20),
    situacao ENUM('ATIVA', 'INATIVA')
        NOT NULL DEFAULT 'ATIVA',
    data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS canais (
    id_canal INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    provedor VARCHAR(100) NOT NULL,
    situacao ENUM('ATIVO', 'INATIVO')
        NOT NULL DEFAULT 'ATIVO',
    data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE IF NOT EXISTS conversas (
    id_conversa INT AUTO_INCREMENT PRIMARY KEY,
    fk_usuario INT NOT NULL,
    fk_canal INT NOT NULL,
    situacao ENUM('ABERTA', 'ENCERRADA')
        NOT NULL DEFAULT 'ABERTA',
    data_inicio TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    data_fim TIMESTAMP NULL,

    FOREIGN KEY (fk_usuario)
        REFERENCES usuarios(id_usuario),

    FOREIGN KEY (fk_canal)
        REFERENCES canais(id_canal)
);


CREATE TABLE IF NOT EXISTS mensagens (
    id_mensagem INT AUTO_INCREMENT PRIMARY KEY,
    fk_conversa INT NOT NULL,
    tipo_remetente ENUM(
        'USUARIO',
        'ASSISTENTE',
        'SISTEMA'
    ) NOT NULL,
    conteudo TEXT NOT NULL,
    id_mensagem_externa VARCHAR(255) UNIQUE,
    data_envio TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (fk_conversa)
        REFERENCES conversas(id_conversa)
);


CREATE TABLE IF NOT EXISTS solicitacoes (
    id_solicitacao INT AUTO_INCREMENT PRIMARY KEY,
    fk_usuario INT NOT NULL,
    fk_conversa INT,
    titulo VARCHAR(200) NOT NULL,
    descricao TEXT,
    categoria VARCHAR(100),
    situacao ENUM(
        'PENDENTE',
        'EM_ANDAMENTO',
        'APROVADA',
        'REJEITADA',
        'CONCLUIDA'
    ) NOT NULL DEFAULT 'PENDENTE',
    data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (fk_usuario)
        REFERENCES usuarios(id_usuario),

    FOREIGN KEY (fk_conversa)
        REFERENCES conversas(id_conversa)
);


CREATE TABLE IF NOT EXISTS aprovacoes (
    id_aprovacao INT AUTO_INCREMENT PRIMARY KEY,
    fk_solicitacao INT NOT NULL,
    fk_aprovador INT NOT NULL,
    situacao ENUM(
        'PENDENTE',
        'APROVADA',
        'REJEITADA'
    ) NOT NULL DEFAULT 'PENDENTE',
    comentarios TEXT,
    data_decisao TIMESTAMP NULL,

    FOREIGN KEY (fk_solicitacao)
        REFERENCES solicitacoes(id_solicitacao),

    FOREIGN KEY (fk_aprovador)
        REFERENCES usuarios(id_usuario),

    UNIQUE (fk_solicitacao, fk_aprovador)
);

CREATE TABLE IF NOT EXISTS logs_automacoes (
    id_log_automacao INT AUTO_INCREMENT PRIMARY KEY,
    fk_solicitacao INT,
    nome_fluxo VARCHAR(150) NOT NULL,
    id_execucao VARCHAR(150),
    situacao ENUM(
        'PENDENTE',
        'SUCESSO',
        'FALHA'
    ) NOT NULL DEFAULT 'PENDENTE',
    mensagem_erro TEXT,
    data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (fk_solicitacao)
        REFERENCES solicitacoes(id_solicitacao)
);


CREATE TABLE IF NOT EXISTS logs_auditoria (
    id_log_auditoria INT AUTO_INCREMENT PRIMARY KEY,
    fk_usuario INT,
    acao VARCHAR(150) NOT NULL,
    tipo_entidade VARCHAR(100) NOT NULL,
    id_entidade INT,
    data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (fk_usuario)
        REFERENCES usuarios(id_usuario)
);

SELECT * FROM usuarios;


INSERT INTO empresas (
    razao_social,
    nome_fantasia,
    cnpj,
    email,
    telefone
)
VALUES (
    'Empresa Exemplo Tecnologia Ltda',
    'Empresa Exemplo',
    '12345678000190',
    'contato@empresaexemplo.com',
    '11999999999'
);

ALTER TABLE usuarios
ADD COLUMN fk_empresa INT NULL;

ALTER TABLE usuarios
ADD CONSTRAINT fk_usuarios_empresa
FOREIGN KEY (fk_empresa)
REFERENCES empresas(id_empresa);

UPDATE usuarios
SET fk_empresa = 1
WHERE fk_empresa IS NULL;
