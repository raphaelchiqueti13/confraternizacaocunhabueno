'use strict';
const $ = (id) => document.getElementById(id);
const VALOR = 100;
let dados = [];
let filtro = 'todos';
let timer = null;

async function api(url, opcoes = {}) {
  const r = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...opcoes,
  });
  const corpo = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== '/api/admin/login') { mostrarLogin(); throw new Error('sessão'); }
  if (!r.ok) throw new Error(corpo.erro || 'Erro inesperado.');
  return corpo;
}

function mostrarLogin() {
  clearInterval(timer);
  $('telaPainel').hidden = true; $('telaLogin').hidden = false;
  $('senha').value = ''; $('senha').focus();
}
async function mostrarPainel() {
  $('telaLogin').hidden = true; $('telaPainel').hidden = false;
  await carregar();
  clearInterval(timer);
  timer = setInterval(() => carregar().catch(() => {}), 20000);
}

async function carregar() {
  const { respostas } = await api('/api/admin/respostas');
  dados = respostas;
  desenhar();
}

function desenhar() {
  const sim = dados.filter((r) => r.resposta === 'Sim');
  const pagos = sim.filter((r) => r.pago).length;
  $('nSim').textContent = sim.length;
  $('nNao').textContent = dados.length - sim.length;
  $('nPago').textContent = pagos;
  $('nFalta').textContent = sim.length - pagos;
  $('nGrana').textContent = 'R$ ' + (pagos * VALOR).toLocaleString('pt-BR') + ' de R$ ' + (sim.length * VALOR).toLocaleString('pt-BR');

  const q = $('busca').value.trim().toLowerCase();
  const lista = dados.filter((r) => {
    if (q && !r.nome.toLowerCase().includes(q)) return false;
    if (filtro === 'sim') return r.resposta === 'Sim';
    if (filtro === 'nao') return r.resposta === 'Não';
    if (filtro === 'falta') return r.resposta === 'Sim' && !r.pago;
    return true;
  });

  const tb = $('linhas');
  tb.textContent = '';
  if (!lista.length) {
    const tr = tb.insertRow(); const td = tr.insertCell();
    td.colSpan = 4; td.className = 'vazio'; td.textContent = 'Nenhuma resposta por aqui.';
  }
  for (const r of lista) {
    const tr = tb.insertRow();
    tr.insertCell().textContent = r.nome;

    const tdR = tr.insertCell();
    const tag = document.createElement('span');
    tag.className = 'tag ' + (r.resposta === 'Sim' ? 'sim' : 'nao');
    tag.textContent = r.resposta;
    tdR.appendChild(tag);

    const tdP = tr.insertCell();
    if (r.resposta === 'Sim') {
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.className = 'pago'; cb.checked = !!r.pago;
      cb.setAttribute('aria-label', 'Pix pago por ' + r.nome);
      cb.onchange = async () => {
        try { await api('/api/admin/respostas/' + r.id, { method: 'PATCH', body: JSON.stringify({ pago: cb.checked }) }); r.pago = cb.checked ? 1 : 0; desenhar(); }
        catch (e) { cb.checked = !cb.checked; alert(e.message); }
      };
      tdP.appendChild(cb);
    } else tdP.textContent = '–';

    const tdA = tr.insertCell();
    const bt = document.createElement('button');
    bt.className = 'apagar'; bt.type = 'button'; bt.title = 'Excluir pessoa da lista'; bt.textContent = '🗑️ Excluir';
    bt.setAttribute('aria-label', 'Remover ' + r.nome);
    bt.onclick = async () => {
      if (!confirm('Excluir "' + r.nome + '" da lista de confirmações? Essa ação não pode ser desfeita.')) return;
      try { await api('/api/admin/respostas/' + r.id, { method: 'DELETE' }); await carregar(); }
      catch (e) { alert(e.message); }
    };
    tdA.appendChild(bt);
  }
  $('contagemLista').textContent = lista.length + ' de ' + dados.length + ' respostas';
}

document.querySelectorAll('.aba').forEach((b) => (b.onclick = () => {
  document.querySelectorAll('.aba').forEach((x) => x.classList.remove('on'));
  b.classList.add('on'); filtro = b.dataset.f; desenhar();
}));
$('busca').addEventListener('input', desenhar);

$('formLogin').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('erroLogin').classList.remove('on');
  try {
    await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ senha: $('senha').value }) });
    await mostrarPainel();
  } catch (err) {
    $('erroLogin').textContent = err.message; $('erroLogin').classList.add('on');
  }
});
$('sair').onclick = async () => { await api('/api/admin/logout', { method: 'POST' }).catch(() => {}); mostrarLogin(); };

(async () => {
  try { await api('/api/admin/me'); await mostrarPainel(); }
  catch { mostrarLogin(); }
})();
