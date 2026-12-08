'use strict';

const { createClient } = require('@libsql/client');

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url || !authToken) {
  throw new Error('Configure TURSO_DATABASE_URL e TURSO_AUTH_TOKEN nas variáveis de ambiente.');
}

const db = createClient({ url, authToken });

async function inicializar() {
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS respostas (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      nome          TEXT    NOT NULL,
      nome_norm     TEXT    NOT NULL UNIQUE,
      resposta      TEXT    NOT NULL CHECK (resposta IN ('Sim','Não')),
      pago          INTEGER NOT NULL DEFAULT 0 CHECK (pago IN (0,1)),
      criado_em     TEXT    NOT NULL DEFAULT (datetime('now')),
      atualizado_em TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_respostas_resposta ON respostas (resposta);
  `);
}

/** Minúsculas, sem acentos e sem espaços repetidos. */
function normalizar(nome) {
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function numeroSeguro(valor) {
  return typeof valor === 'bigint' ? Number(valor) : Number(valor || 0);
}

function mapearResposta(r) {
  return {
    id: numeroSeguro(r.id),
    nome: String(r.nome),
    resposta: String(r.resposta),
    pago: numeroSeguro(r.pago),
    criado_em: String(r.criado_em),
    atualizado_em: String(r.atualizado_em),
  };
}

async function salvarResposta(nome, resposta) {
  const norm = normalizar(nome);
  const existente = await db.execute({
    sql: 'SELECT id FROM respostas WHERE nome_norm = ?',
    args: [norm],
  });

  await db.execute({
    sql: `
      INSERT INTO respostas (nome, nome_norm, resposta)
      VALUES (?, ?, ?)
      ON CONFLICT(nome_norm) DO UPDATE SET
        nome = excluded.nome,
        resposta = excluded.resposta,
        pago = CASE WHEN excluded.resposta = 'Não' THEN 0 ELSE respostas.pago END,
        atualizado_em = datetime('now')
    `,
    args: [nome, norm, resposta],
  });

  return { atualizado: existente.rows.length > 0 };
}

async function importarResposta(nome, resposta, pago) {
  const norm = normalizar(nome);
  const respostaOk = resposta === 'Não' ? 'Não' : 'Sim';
  await db.execute({
    sql: `
      INSERT INTO respostas (nome, nome_norm, resposta, pago)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(nome_norm) DO UPDATE SET
        nome = excluded.nome,
        resposta = excluded.resposta,
        pago = excluded.pago,
        atualizado_em = datetime('now')
    `,
    args: [nome, norm, respostaOk, respostaOk === 'Sim' && pago ? 1 : 0],
  });
}

async function listar() {
  const resultado = await db.execute(`
    SELECT id, nome, resposta, pago, criado_em, atualizado_em
    FROM respostas ORDER BY nome COLLATE NOCASE
  `);
  return resultado.rows.map(mapearResposta);
}

async function confirmados() {
  const resultado = await db.execute("SELECT COUNT(*) AS n FROM respostas WHERE resposta = 'Sim'");
  return numeroSeguro(resultado.rows[0]?.n);
}

async function pegar(id) {
  const resultado = await db.execute({
    sql: 'SELECT id, resposta FROM respostas WHERE id = ?',
    args: [id],
  });
  const linha = resultado.rows[0];
  return linha ? { id: numeroSeguro(linha.id), resposta: String(linha.resposta) } : null;
}

async function marcarPago(id, pago) {
  const resultado = await db.execute({
    sql: "UPDATE respostas SET pago = ?, atualizado_em = datetime('now') WHERE id = ?",
    args: [pago ? 1 : 0, id],
  });
  return numeroSeguro(resultado.rowsAffected);
}

async function apagar(id) {
  const resultado = await db.execute({
    sql: 'DELETE FROM respostas WHERE id = ?',
    args: [id],
  });
  return numeroSeguro(resultado.rowsAffected);
}

module.exports = { inicializar, normalizar, salvarResposta, importarResposta, listar, confirmados, pegar, marcarPago, apagar };
