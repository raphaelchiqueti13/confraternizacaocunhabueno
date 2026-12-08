#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const db = require('./db');

function separarLinhaCSV(linha, delimitador = ';') {
  const campos = [];
  let atual = '';
  let entreAspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (entreAspas && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else {
        entreAspas = !entreAspas;
      }
    } else if (c === delimitador && !entreAspas) {
      campos.push(atual);
      atual = '';
    } else {
      atual += c;
    }
  }
  campos.push(atual);
  return campos;
}

async function main() {
  const arquivo = process.argv[2];
  if (!arquivo) {
    console.error('Uso: node --env-file=.env importar-csv.js caminho/para/arquivo.csv');
    process.exit(1);
  }

  const conteudo = fs.readFileSync(path.resolve(arquivo), 'utf8').replace(/^\uFEFF/, '');
  const linhas = conteudo.split(/\r?\n/).filter((linha) => linha.trim());
  if (linhas.length < 2) {
    console.log('O CSV não contém respostas para importar.');
    return;
  }

  const cabecalhos = separarLinhaCSV(linhas.shift()).map((v) => v.trim());
  const indice = (nome) => cabecalhos.indexOf(nome);
  const iNome = indice('Nome');
  const iResposta = indice('Resposta');
  const iPago = indice('Pix pago');
  if (iNome < 0 || iResposta < 0) {
    throw new Error('CSV inválido. Use o arquivo exportado pelo painel da confraternização.');
  }

  await db.inicializar();
  let importadas = 0;
  for (const linha of linhas) {
    const campos = separarLinhaCSV(linha);
    const nome = (campos[iNome] || '').trim();
    const resposta = (campos[iResposta] || '').trim();
    const pago = iPago >= 0 && (campos[iPago] || '').trim().toLowerCase() === 'sim';
    if (!nome || !['Sim', 'Não'].includes(resposta)) continue;
    await db.importarResposta(nome, resposta, pago);
    importadas++;
  }

  console.log(`${importadas} resposta(s) importada(s) para o banco remoto.`);
}

main().catch((erro) => {
  console.error('Falha ao importar CSV:', erro.message);
  process.exit(1);
});
