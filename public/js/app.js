'use strict';
const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
};
const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- enfeites da guirlanda (luzes e bolas sobre o ramo) ---------- */
(function () {
  const ramo = $('ramo'), grupo = $('enfeites');
  const L = ramo.getTotalLength();
  const cores = ['#ff3b3b', '#ffd23f', '#3ddc84', '#4aa8ff', '#ff7ac8'];
  const N = 26;
  for (let i = 0; i < N; i++) {
    const p = ramo.getPointAtLength((L * (i + 0.5)) / N);
    const cor = cores[i % cores.length];
    const g = el('g');
    if (i % 5 === 2) {
      // bola de Natal
      const cor2 = i % 10 === 2 ? '#d7263d' : '#f6bf45';
      g.setAttribute('class', 'bola');
      g.appendChild(el('rect', { x: p.x - 3, y: p.y + 6, width: 6, height: 5, rx: 1, fill: '#b8860b' }));
      g.appendChild(el('circle', { cx: p.x, cy: p.y + 21, r: 11, fill: cor2 }));
      g.appendChild(el('circle', { cx: p.x - 4, cy: p.y + 17, r: 3, fill: '#fff', opacity: '.55' }));
    } else {
      // lâmpada piscando
      g.appendChild(el('path', { class: 'fio-luz', d: `M${p.x} ${p.y} q 2 8 0 12` }));
      const l = el('ellipse', { class: 'luz', cx: p.x, cy: p.y + 17, rx: 4.6, ry: 6.4, fill: cor });
      l.style.color = cor;
      g.appendChild(l);
    }
    grupo.appendChild(g);
  }
})();

/* ---------- pinheiros no chão ---------- */
(function () {
  const g = $('pinheiros');
  const arvores = [[60, .95], [170, .7], [300, 1.05], [455, .75], [590, 1], [720, .8]];
  const enfeite = ['#ff3b3b', '#ffd23f', '#4aa8ff', '#ff7ac8'];
  arvores.forEach(([x, s], idx) => {
    const t = el('g', { transform: `translate(${x} 156) scale(${s})` });
    t.appendChild(el('rect', { x: -6, y: -8, width: 12, height: 16, fill: '#4a2615' }));
    [[-42, -14, 42, 0], [-34, -52, 34, 0], [-24, -88, 24, 0]].forEach(([x1, y1, x2], k) => {
      t.appendChild(el('polygon', { points: `0,${y1 - 40 + k * 0} ${x1},${y1 + 14} ${x2},${y1 + 14}`, fill: '#175a31' }));
      t.appendChild(el('polygon', { points: `0,${y1 - 40} ${x1 * .45},${y1 - 14} ${x2 * .45},${y1 - 14}`, fill: '#fff', opacity: '.85' }));
    });
    t.appendChild(el('polygon', { points: '0,-136 5,-124 18,-124 8,-116 12,-103 0,-111 -12,-103 -8,-116 -18,-124 -5,-124', fill: '#ffd23f' }));
    [[-14, -30], [16, -34], [-22, -62], [10, -70], [-6, -100], [14, -56]].forEach(([bx, by], k) => {
      const b = el('circle', { cx: bx, cy: by, r: 3.6, fill: enfeite[(k + idx) % enfeite.length] });
      b.style.filter = 'drop-shadow(0 0 3px currentColor)';
      t.appendChild(b);
    });
    g.appendChild(t);
  });
})();

/* ---------- neve caindo ---------- */
(function () {
  if (reduzir) return;
  const c = $('neve'), ctx = c.getContext('2d');
  let w, h, dpr;
  const flocos = [];
  function ajustar() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    c.width = w * dpr; c.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  ajustar(); addEventListener('resize', ajustar);
  const total = innerWidth < 500 ? 55 : 95;
  for (let i = 0; i < total; i++) {
    flocos.push({ x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2.8, v: .35 + Math.random() * .9, f: Math.random() * 6.28, a: .4 + Math.random() * .5 });
  }
  let t = 0;
  (function quadro() {
    ctx.clearRect(0, 0, w, h);
    t += .01;
    for (const f of flocos) {
      f.y += f.v; f.x += Math.sin(t + f.f) * .5;
      if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
      ctx.beginPath();
      ctx.fillStyle = `rgba(255,255,255,${f.a})`;
      ctx.arc(f.x, f.y, f.r, 0, 6.283);
      ctx.fill();
    }
    requestAnimationFrame(quadro);
  })();
})();

/* ---------- contagem regressiva ---------- */
function contagem() {
  const alvo = new Date(new Date().getFullYear(), 11, 18, 12, 0, 0);
  const ms = alvo - new Date();
  if (ms <= 0) { $('contaT').textContent = 'É hoje ou já passou. Bom proveito! 🎉'; $('conta').style.display = 'none'; return; }
  $('cd').textContent = Math.floor(ms / 864e5);
  $('ch').textContent = Math.floor((ms % 864e5) / 36e5);
  $('cm').textContent = Math.floor((ms % 36e5) / 6e4);
}
contagem(); setInterval(contagem, 30000);

/* ---------- quantos já confirmaram ---------- */
async function carregarResumo() {
  try {
    const r = await fetch('/api/resumo');
    const { confirmados } = await r.json();
    if (confirmados > 0) {
      $('social').hidden = false;
      $('social').textContent = confirmados === 1 ? '🎉 1 pessoa já confirmou presença!' : `🎉 ${confirmados} pessoas já confirmaram presença!`;
    }
  } catch (e) { /* silencioso */ }
}
carregarResumo();

/* ---------- copiar Pix ---------- */
$('copiar').onclick = async () => {
  const t = $('chavePix').textContent;
  try { await navigator.clipboard.writeText(t); }
  catch (e) {
    const r = document.createRange(); r.selectNodeContents($('chavePix'));
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('copy');
  }
  $('copiar').textContent = 'Copiado ✓';
  setTimeout(() => ($('copiar').textContent = 'Copiar'), 2000);
};

/* ---------- formulário ---------- */
document.querySelectorAll('input[name=resp]').forEach((r) =>
  r.addEventListener('change', () => {
    $('avisoPix').classList.toggle('on', r.value === 'Sim' && r.checked);
    $('erro').classList.remove('on');
  })
);
function mostrarErro(txt, campo) {
  const e = $('erro'); e.textContent = txt; e.classList.add('on');
  $('nome').classList.toggle('erro-campo', campo === 'nome');
  if (campo === 'nome') $('nome').focus();
}
$('nome').addEventListener('input', () => $('nome').classList.remove('erro-campo'));

$('form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const nome = $('nome').value.trim().replace(/\s+/g, ' ');
  const sel = document.querySelector('input[name=resp]:checked');
  if (nome.split(' ').length < 2) return mostrarErro('Digite seu nome e sobrenome.', 'nome');
  if (!sel) return mostrarErro('Escolha se você vai ou não participar.');

  $('btn').disabled = true; $('btn').textContent = 'Enviando...';
  try {
    const r = await fetch('/api/respostas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome, resposta: sel.value }),
    });
    const dados = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(dados.erro || 'Não foi possível enviar. Tente de novo.');

    const vai = dados.resposta === 'Sim';
    $('pEmoji').textContent = vai ? '🎉' : '💛';
    $('pTitulo').textContent = dados.atualizado ? 'Resposta atualizada!' : vai ? 'Você está na lista!' : 'Resposta registrada';
    $('pNome').textContent = dados.nome;
    $('pTexto').textContent = '';
    if (vai) {
      $('pTexto').append('Nos vemos no dia ', Object.assign(document.createElement('b'), { textContent: '18/12' }), '.');
      $('pTexto').append(document.createElement('br'), 'Faça o Pix até ',
        Object.assign(document.createElement('b'), { textContent: '10/12' }), ' e envie o comprovante.');
    } else {
      $('pTexto').textContent = 'Obrigado por avisar. Sentiremos sua falta!';
    }
    $('areaForm').hidden = true; $('areaForm').style.display = 'none';
    $('pronto').hidden = false;
    $('convite').scrollIntoView({ behavior: 'smooth', block: 'center' });
    carregarResumo();
  } catch (e) {
    mostrarErro(e.message || 'Verifique a internet e tente de novo.');
  }
  $('btn').disabled = false; $('btn').textContent = 'Enviar minha resposta';
});

$('outra').onclick = () => {
  $('form').reset(); $('avisoPix').classList.remove('on'); $('erro').classList.remove('on');
  $('pronto').hidden = true;
  $('areaForm').hidden = false; $('areaForm').style.display = 'block';
  $('nome').focus();
};
