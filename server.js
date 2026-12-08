'use strict';
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const db = require('./db');

const PORT = process.env.PORT || 3000;
const PROD = process.env.NODE_ENV === 'production';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSAO_MS = 12 * 60 * 60 * 1000; // 12 horas

if (!ADMIN_PASSWORD) {
  console.warn('[aviso] ADMIN_PASSWORD não definida: a área /admin ficará bloqueada.');
}
if (!process.env.SESSION_SECRET) {
  console.warn('[aviso] SESSION_SECRET não definida: o login do admin cai a cada reinício do servidor.');
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

/* ---------- cabeçalhos de segurança ---------- */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
      "font-src https://fonts.gstatic.com; img-src 'self' data:; script-src 'self'; " +
      "connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  );
  next();
});

app.use(express.json({ limit: '5kb' }));

/* ---------- limitador simples por IP ---------- */
function limitador(max, janelaMs) {
  const mapa = new Map();
  setInterval(() => {
    const agora = Date.now();
    for (const [k, v] of mapa) if (v.fim < agora) mapa.delete(k);
  }, 60 * 1000).unref();
  return (req, res, next) => {
    const agora = Date.now();
    let e = mapa.get(req.ip);
    if (!e || e.fim < agora) {
      e = { n: 0, fim: agora + janelaMs };
      mapa.set(req.ip, e);
    }
    if (++e.n > max) {
      return res.status(429).json({ erro: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' });
    }
    next();
  };
}

/* ---------- sessão do admin (cookie assinado) ---------- */
function assinar(payload) {
  const corpo = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(corpo).digest('base64url');
  return `${corpo}.${sig}`;
}
function verificar(token) {
  if (!token) return null;
  const [corpo, sig] = token.split('.');
  if (!corpo || !sig) return null;
  const esperado = crypto.createHmac('sha256', SECRET).update(corpo).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(esperado);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(corpo, 'base64url').toString());
    return p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}
function lerCookie(req, nome) {
  for (const parte of (req.headers.cookie || '').split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nome) return decodeURIComponent(v.join('='));
  }
  return null;
}
function senhaCorreta(tentativa) {
  if (!ADMIN_PASSWORD) return false;
  const a = crypto.createHash('sha256').update(String(tentativa)).digest();
  const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}
function exigirAdmin(req, res, next) {
  if (verificar(lerCookie(req, 'adm'))) return next();
  res.status(401).json({ erro: 'Não autorizado.' });
}
function cookieAdmin(valor, maxAgeSeg) {
  return `adm=${valor}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSeg}${PROD ? '; Secure' : ''}`;
}

/* ---------- API pública ---------- */
function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

app.get('/api/resumo', asyncHandler(async (req, res) => {
  res.json({ confirmados: await db.confirmados() });
}));

const NOME_OK = /^[\p{L}][\p{L}\p{M}'’. -]*$/u;

app.post('/api/respostas', limitador(30, 10 * 60 * 1000), asyncHandler(async (req, res) => {
  const nome = String((req.body && req.body.nome) || '').trim().replace(/\s+/g, ' ');
  let resposta = String((req.body && req.body.resposta) || '').trim();
  if (resposta === 'Nao') resposta = 'Não';

  if (nome.length < 5 || nome.length > 80 || nome.split(' ').length < 2 || !NOME_OK.test(nome)) {
    return res.status(400).json({ erro: 'Digite seu nome e sobrenome.' });
  }
  if (resposta !== 'Sim' && resposta !== 'Não') {
    return res.status(400).json({ erro: 'Escolha se você vai ou não participar.' });
  }
  const { atualizado } = await db.salvarResposta(nome, resposta);
  res.status(atualizado ? 200 : 201).json({ ok: true, atualizado, nome, resposta });
}));

/* ---------- API da organização ---------- */
app.post('/api/admin/login', limitador(8, 15 * 60 * 1000), (req, res) => {
  if (!senhaCorreta(req.body && req.body.senha)) {
    return res.status(401).json({ erro: 'Senha incorreta.' });
  }
  const token = assinar({ exp: Date.now() + SESSAO_MS });
  res.setHeader('Set-Cookie', cookieAdmin(token, SESSAO_MS / 1000));
  res.json({ ok: true });
});

app.post('/api/admin/logout', (req, res) => {
  res.setHeader('Set-Cookie', cookieAdmin('', 0));
  res.json({ ok: true });
});

app.get('/api/admin/me', exigirAdmin, (req, res) => res.json({ ok: true }));

app.get('/api/admin/respostas', exigirAdmin, asyncHandler(async (req, res) => {
  res.json({ respostas: await db.listar() });
}));

app.patch('/api/admin/respostas/:id', exigirAdmin, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const linha = Number.isInteger(id) ? await db.pegar(id) : null;
  if (!linha) return res.status(404).json({ erro: 'Resposta não encontrada.' });
  const pago = !!(req.body && req.body.pago);
  if (pago && linha.resposta !== 'Sim') {
    return res.status(400).json({ erro: 'Só quem vai participar tem pagamento.' });
  }
  await db.marcarPago(id, pago);
  res.json({ ok: true });
}));

app.delete('/api/admin/respostas/:id', exigirAdmin, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || !(await db.apagar(id))) {
    return res.status(404).json({ erro: 'Resposta não encontrada.' });
  }
  res.json({ ok: true });
}));

app.get('/api/admin/exportar.csv', exigirAdmin, asyncHandler(async (req, res) => {
  const celula = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita fórmulas em planilhas
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const data = (s) =>
    new Date(s.replace(' ', 'T') + 'Z').toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const respostas = await db.listar();
  const linhas = respostas.map((r) =>
    [r.nome, r.resposta, r.resposta === 'Sim' ? (r.pago ? 'Sim' : 'Não') : '', data(r.criado_em), data(r.atualizado_em)]
      .map(celula)
      .join(';')
  );
  const csv = '\ufeff' + ['Nome', 'Resposta', 'Pix pago', 'Registrado em', 'Atualizado em'].map(celula).join(';') + '\n' + linhas.join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="confraternizacao-cunha-bueno.csv"');
  res.send(csv);
}));

/* ---------- arquivos do site ---------- */
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], maxAge: PROD ? '1h' : 0 }));

app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ erro: 'Requisição inválida.' });
  console.error(err);
  res.status(500).json({ erro: 'Erro interno.' });
});

async function iniciar() {
  await db.inicializar();
  app.listen(PORT, () => console.log(`Confraternização no ar: http://localhost:${PORT}`));
}

iniciar().catch((erro) => {
  console.error('Não foi possível iniciar o servidor ou conectar ao banco Turso:', erro);
  process.exit(1);
});
