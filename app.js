/* MACSEG Campo — app de campo para certificados de válvulas de segurança
   Dados ficam no aparelho (IndexedDB). PDF gerado localmente. Envio ao Google Drive quando houver internet. */
'use strict';

/* ======================= Banco de dados local ======================= */
const DB = (() => {
  let dbp;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('macseg-campo', 2);
      r.onupgradeneeded = () => {
        const d = r.result, has = n => d.objectStoreNames.contains(n);
        if (!has('kv')) d.createObjectStore('kv');
        if (!has('clientes')) d.createObjectStore('clientes', { keyPath: 'id' });
        if (!has('padroes')) d.createObjectStore('padroes', { keyPath: 'id' });
        if (!has('certs')) d.createObjectStore('certs', { keyPath: 'id' });
        if (!has('pdfs')) d.createObjectStore('pdfs');
        if (!has('servicos')) d.createObjectStore('servicos', { keyPath: 'id' }); // v2: lotes de serviço (ART + período)
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const s = t.objectStore(store);
      let out;
      Promise.resolve(fn(s)).then(v => { out = v; });
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
    });
  }
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return {
    all: store => tx(store, 'readonly', s => req(s.getAll())),
    get: (store, key) => tx(store, 'readonly', s => req(s.get(key))),
    put: (store, val, key) => tx(store, 'readwrite', s => req(key === undefined ? s.put(val) : s.put(val, key))),
    del: (store, key) => tx(store, 'readwrite', s => req(s.delete(key))),
    clear: store => tx(store, 'readwrite', s => req(s.clear())),
  };
})();

/* ======================= Utilidades ======================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(String(v).replace(/\s/g, '').replace(',', '.')); return isNaN(n) ? null : n; };
const fmtN = (v, d = 2) => v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const dBR = iso => iso ? iso.split('-').reverse().join('/') : '';
const addYears = (iso, n) => { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); const dt = new Date(Date.UTC(y + n, m - 1, d)); return dt.toISOString().slice(0, 10); };
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach(k => { if (a[k] == null) a[k] = /^\d+$/.test(k) ? [] : {}; a = a[k]; }); a[ks[ks.length - 1]] = v; };
function toast(msg, ms = 2600) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
const fileToDataURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
const blobToB64 = b => fileToDataURL(b).then(s => s.split(',')[1]);
async function urlToDataURL(url) { const b = await (await fetch(url)).blob(); return fileToDataURL(b); }
const safeName = s => String(s || '').replace(/[\\/:*?"<>|#&']/g, '-').replace(/\s+/g, ' ').trim();

/* ======================= Configuração padrão ======================= */
const DEFAULTS = {
  resp: { nome: 'Marcius Antônio Cândido dos Santos', cargo: 'Engenheiro Mecânico e de Segurança do Trabalho', crea: '1018639292' },
  prefixo: 'CMT-VS',
  seq: { ano: new Date().getFullYear(), prox: 1 },
  rodape: 'MACSEG Inspeções e Calibrações',
  googleClientId: '',
  googleConta: 'macsegengenharia@gmail.com',
  backupFolder: '',
  subpasta: '{ANO}/CCV',
  assinatura: '',
  textoProcedimento: 'Procedimento interno baseado na 1ª Emenda da Norma PETROBRAS N-2368 REV. D "Inspeção, Manutenção, Calibração e Teste de Válvula de Segurança e/ou Alívio" e no Guia Nº 10 do Instituto Brasileiro de Petróleo.',
  etapas: [
    'Inspeção visual externa conforme Guia nº 10 do IBP;',
    'Teste de recepção;',
    'Desmontagem total e limpeza da válvula de acordo com os prazos definidos para inspeção interna (se necessário);',
    'Inspeção visual dos componentes com controle de materiais e dimensões;',
    'Verificação de folgas, desgastes, trincas, empenamento e corrosão;',
    'Lapidação e polimento das superfícies de assentamento do bocal e disco com pasta diamantada (se necessário);',
    'Montagem, ajuste, Teste de Abertura e verificação de repetitividade (3 aberturas consecutivas);',
    'Teste de vedação conforme item 6.7 do Guia IBP nº 10;',
    'Pintura com tinta Alumínio 250° (se necessário);',
    'Lacre com placa de alumínio;',
    'Comissionamento e verificação da válvula após instalação no equipamento.',
    'Emissão de Certificado de Ensaio, Inspeção e Manutenção em Válvulas de Segurança;'
  ],
  recomendacoes: [
    'Todas as válvulas de segurança e/ou alívio devem fazer parte de um programa de inspeção que estabeleça a frequência de inspeção e informe as datas da última e próxima inspeção, tipo de inspeção efetuada e o responsável pela atualização dos dados.',
    'O presente relatório refere-se exclusivamente ao instrumento ensaiado, não sendo extensivo a qualquer outro, ainda que similar;',
    'Este relatório somente pode ser produzido em sua forma integral. A reprodução parcial ou ainda a utilização para quaisquer outros fins, depende da prévia autorização formal da MACSEG Engenharia, Inspeção e Consultoria em Segurança do Trabalho LTDA.'
  ],
  vedacaoPct: 90
};

let CFG = null;
async function loadCfg() {
  const c = await DB.get('kv', 'cfg');
  CFG = Object.assign(structuredClone(DEFAULTS), c || {});
  // completa cidade/UF de clientes antigos a partir do endereço ("…, CIDADE-UF")
  for (const k of await DB.all('clientes')) {
    if (!k.cidade && k.endereco) {
      const m = k.endereco.match(/,\s*([^,]+?)\s*[-\/]\s*([A-Za-z]{2})\s*$/);
      if (m) { k.cidade = m[1].toUpperCase(); k.uf = m[2].toUpperCase(); await DB.put('clientes', k); }
    }
  }
  // v2: certificados antigos sem serviço vão para um serviço criado com a ART que estava no cliente
  const semServ = (await DB.all('certs')).filter(x => !x.servicoId);
  if (semServ.length) {
    const porCli = {};
    semServ.forEach(x => (porCli[x.clienteId || ''] = porCli[x.clienteId || ''] || []).push(x));
    for (const [cid, lst] of Object.entries(porCli)) {
      const k = cid ? await DB.get('clientes', cid) : null;
      const ds = lst.map(x => x.dataCalibracao).filter(Boolean).sort();
      const sv = { id: uid(), clienteId: cid, art: (k && k.art) || lst.find(x => x.art)?.art || '', inicio: ds[0] || today(), fim: ds.length && ds[ds.length - 1] !== ds[0] ? ds[ds.length - 1] : '', descricao: 'Certificados anteriores', criadoEm: new Date().toISOString() };
      await DB.put('servicos', sv);
      for (const x of lst) { x.servicoId = sv.id; await DB.put('certs', x); }
    }
  }
  if (!c) {
    await DB.put('kv', CFG, 'cfg');
    // dados iniciais retirados da planilha atual
    await DB.put('padroes', { id: uid(), apelido: 'Zurich 0-25', instrumento: 'Manômetro Padrão Analógico', fabricante: 'Zurich', tipo: 'Analógico', serie: 'A33072 / 05 / 2024', faixaMin: 0, faixaMax: 25, resolucao: '0,1', classe: 'A3', certificado: '307089/26', validade: '2027-04-19', ativo: true });
    const cid = uid();
    await DB.put('clientes', { id: cid, nome: 'BOI BRASIL - ARAGUAÍNA', cidade: 'ARAGUAÍNA', uf: 'TO', cnpj: '', endereco: 'ROD BR 153 KM 137 A DIREITA, EST DA AGUA AMARELA, ZONA RURAL, CEP: 77.834-899, ARAGUAÍNA-TO', sigla: 'BBARA', pastaDrive: '', logo: '' });
    await DB.put('servicos', { id: uid(), clienteId: cid, art: 'TO20260644588', inicio: '2026-12-03', fim: '', descricao: 'Calibração anual 2026', criadoEm: new Date().toISOString() });
  }
  return CFG;
}
const saveCfg = () => DB.put('kv', CFG, 'cfg');

/* ======================= Navegação ======================= */
const main = () => $('#main');
function setTitle(t, nav) {
  $('#title').textContent = t;
  $$('nav a').forEach(a => a.classList.toggle('on', a.dataset.nav === nav));
}
const routes = [
  [/^#?\/?$/, viewHome],
  [/^#\/pasta\/(.+)$/, viewPasta],
  [/^#\/servico\/(.+)$/, viewServico],
  [/^#\/servico-editar\/(.+)$/, viewServicoEdit],
  [/^#\/cert\/(.+)$/, viewCert],
  [/^#\/clientes$/, viewClientes],
  [/^#\/cliente\/(.+)$/, viewCliente],
  [/^#\/padroes$/, viewPadroes],
  [/^#\/padrao\/(.+)$/, viewPadrao],
  [/^#\/config$/, viewConfig],
];
async function router() {
  const h = location.hash || '#/';
  for (const [re, fn] of routes) {
    const m = h.match(re);
    if (m) {
      const old = $('#main'), fresh = old.cloneNode(false); old.replaceWith(fresh); // remove ouvintes da tela anterior
      window.scrollTo(0, 0); await fn(...m.slice(1)); return;
    }
  }
  location.hash = '#/';
}
window.addEventListener('hashchange', router);

function updateNet() { const on = navigator.onLine; const n = $('#net'); n.textContent = on ? 'online' : 'offline'; n.classList.toggle('off', !on); }
window.addEventListener('online', () => { updateNet(); Drive.syncPending(true); });
window.addEventListener('offline', updateNet);

/* ======================= Início: busca de clientes ======================= */
function statusTag(c) {
  if (c.status !== 'emitido') return '<span class="tag draft">Rascunho</span>';
  const d = c.drive?.status;
  if (d === 'enviado') return '<span class="tag ok">No Drive</span>';
  if (d === 'erro') return '<span class="tag err">Erro envio</span>';
  return '<span class="tag pend">Envio pendente</span>';
}
const onlyDigits = v => String(v || '').replace(/\D/g, '');
function clienteMatch(k, q) {
  if (!q) return true;
  const txt = [k.nome, k.cidade, k.uf, k.cnpj, k.endereco, k.sigla, k.contato, ...(k._arts || [])].join(' ').toLowerCase();
  const nq = q.toLowerCase().trim();
  if (txt.includes(nq)) return true;
  const dq = onlyDigits(q);
  return dq.length >= 3 && onlyDigits(k.cnpj).includes(dq);
}
function clienteCard(k, stats) {
  const st = stats[k.id] || { total: 0, rasc: 0, pend: 0, ult: '' };
  return `<div class="list-item" data-id="${k.id}"><div class="grow">
    <b>${esc(k.nome)}</b>
    <small>${esc([k.cidade, k.uf].filter(Boolean).join(' - ') || k.endereco || '')}${k.cnpj ? ' · CNPJ ' + esc(k.cnpj) : ''}</small>
    <small>${k._nserv || 0} serviço(s) · ${st.total} válvula(s) · ${st.rasc} rascunho(s)${st.pend ? ' · <span style="color:#7a5a00">' + st.pend + ' p/ enviar</span>' : ''}${st.ult ? ' · última calibração ' + dBR(st.ult) : ''}</small>
  </div><span style="font-size:22px;color:var(--muted)">›</span></div>`;
}
async function certStats() {
  const certs = await DB.all('certs'); const st = {};
  certs.forEach(c => {
    const s = st[c.clienteId] || (st[c.clienteId] = { total: 0, rasc: 0, pend: 0, ult: '' });
    s.total++; if (c.status !== 'emitido') s.rasc++; else if (c.drive?.status !== 'enviado') s.pend++;
    if ((c.dataCalibracao || '') > s.ult) s.ult = c.dataCalibracao;
  });
  return { certs, st };
}
async function withArts(clientes) {
  const sv = await DB.all('servicos');
  clientes.forEach(k => { k._arts = sv.filter(x => x.clienteId === k.id).map(x => x.art).filter(Boolean); k._nserv = sv.filter(x => x.clienteId === k.id).length; });
  return clientes;
}
async function viewHome() {
  setTitle('Início', 'home');
  const [clientes, { certs, st }] = await Promise.all([DB.all('clientes').then(withArts), certStats()]);
  clientes.sort((a, b) => a.nome.localeCompare(b.nome));
  const pend = certs.filter(c => c.status === 'emitido' && c.drive?.status !== 'enviado').length;
  main().innerHTML = `
    ${pend ? `<div class="alert warn" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <span>${pend} certificado(s) aguardando envio ao Drive.</span><button class="btn sm" id="syncNow">Enviar agora</button></div>` : ''}
    <div class="card"><h2>Abrir pasta de trabalho</h2>
      <label>🔍 Buscar cliente<input id="q" type="search" placeholder="Nome, cidade, CNPJ, ART…"></label>
      <label>ou selecione na lista<select id="sel"><option value="">Selecione o cliente…</option>
        ${clientes.map(k => `<option value="${k.id}">${esc(k.nome)}</option>`).join('')}</select></label>
      <button class="btn yel block" id="novoCli">＋ Novo cliente</button>
    </div>
    <div id="list"></div>`;
  const draw = () => {
    const q = $('#q').value;
    const rows = clientes.filter(k => clienteMatch(k, q));
    $('#list').innerHTML = rows.length ? rows.map(k => clienteCard(k, st)).join('') : '<p class="muted">Nenhum cliente encontrado.</p>';
  };
  $('#q').addEventListener('input', draw);
  $('#sel').onchange = e => { if (e.target.value) location.hash = '#/pasta/' + e.target.value; };
  $('#list').onclick = e => { const it = e.target.closest('.list-item'); if (it) location.hash = '#/pasta/' + it.dataset.id; };
  $('#novoCli').onclick = () => { location.hash = '#/cliente/novo'; };
  if ($('#syncNow')) $('#syncNow').onclick = () => Drive.syncPending(false).then(() => router());
  draw();
}

/* ======================= Pasta de trabalho do cliente ======================= */
function periodo(sv) {
  if (!sv) return '';
  if (!sv.fim || sv.fim === sv.inicio) return dBR(sv.inicio);
  return `${dBR(sv.inicio)} a ${dBR(sv.fim)}`;
}
function servicoTitulo(sv) { return sv ? (sv.art ? 'ART ' + sv.art : (sv.descricao || 'Serviço ' + dBR(sv.inicio))) : 'Serviço'; }

/* ======================= Pasta do cliente: lotes de serviço ======================= */
async function viewPasta(cliId) {
  const cli = await DB.get('clientes', cliId);
  if (!cli) { location.hash = '#/'; return; }
  setTitle(cli.nome, 'home');
  const [servs, certs] = await Promise.all([DB.all('servicos'), DB.all('certs')]);
  const lst = servs.filter(x => x.clienteId === cliId).sort((a, b) => (b.inicio || '').localeCompare(a.inicio || ''));
  const cc = certs.filter(c => c.clienteId === cliId);
  const cnt = id => { const l = cc.filter(c => c.servicoId === id); return { t: l.length, r: l.filter(c => c.status !== 'emitido').length, p: l.filter(c => c.status === 'emitido' && c.drive?.status !== 'enviado').length, rep: l.filter(c => c.aprovada === 'NÃO').length }; };
  main().innerHTML = `
    <a class="backlink" href="#/">‹ Início</a>
    <div class="card" style="padding:12px 14px">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
        <div><b style="font-size:16px">${esc(cli.nome)}</b>
          <div class="muted" style="font-size:13px">${esc([cli.cidade, cli.uf].filter(Boolean).join(' - '))}${cli.cnpj ? ' · CNPJ ' + esc(cli.cnpj) : ''}</div></div>
        <a class="btn sec sm" href="#/cliente/${cli.id}">Editar</a>
      </div>
    </div>
    <button class="btn yel block" id="novoServ" style="margin-bottom:12px">＋ Novo serviço</button>
    <div id="list">${lst.length ? lst.map(sv => { const n = cnt(sv.id); return `
      <div class="list-item" data-id="${sv.id}"><div class="grow">
        <b>${sv.art ? 'ART ' + esc(sv.art) : '<span style="color:var(--muted)">Sem ART</span>'}</b>
        <small>${esc(periodo(sv))}${sv.descricao ? ' · ' + esc(sv.descricao) : ''}</small>
        <small>${n.t} certificado(s) · ${n.r} rascunho(s)${n.rep ? ' · <span style="color:var(--bad)">' + n.rep + ' reprovada(s)</span>' : ''}${n.p ? ' · <span style="color:#7a5a00">' + n.p + ' p/ enviar</span>' : ''}</small>
      </div><span style="font-size:22px;color:var(--muted)">›</span></div>`; }).join('') : '<p class="muted">Nenhum serviço cadastrado. Toque em “Novo serviço” para informar a ART e o período e começar a cadastrar as válvulas.</p>'}</div>
    ${cc.length ? `<a class="btn sec block" href="#/servico/todos-${cli.id}" style="margin-top:6px">🔍 Buscar em todos os certificados do cliente (${cc.length})</a>` : ''}`;
  $('#novoServ').onclick = () => { location.hash = '#/servico-editar/novo-' + cliId; };
  $('#list').onclick = e => { const it = e.target.closest('.list-item'); if (it) location.hash = '#/servico/' + it.dataset.id; };
}

async function viewServicoEdit(id) {
  const isNew = id.startsWith('novo-');
  const sv = isNew ? { id: uid(), clienteId: id.slice(5), art: '', inicio: today(), fim: '', descricao: '', criadoEm: new Date().toISOString() } : await DB.get('servicos', id);
  if (!sv) { location.hash = '#/'; return; }
  const cli = await DB.get('clientes', sv.clienteId);
  if (!cli) { location.hash = '#/'; return; }
  setTitle(isNew ? 'Novo serviço' : 'Serviço', 'home');
  const certs = (await DB.all('certs')).filter(c => c.servicoId === sv.id);
  const emitidos = certs.filter(c => c.status === 'emitido').length;
  main().innerHTML = `
    <a class="backlink" href="${isNew ? '#/pasta/' + cli.id : '#/servico/' + sv.id}">‹ Voltar</a>
    <div class="card"><h2>${esc(cli.nome)}</h2>
      <label>Nº da ART (deixe em branco se não houver)<input id="art" value="${esc(sv.art)}" autocapitalize="characters"></label>
      <div class="row">
        <label>Data de execução / início *<input id="ini" type="date" value="${esc(sv.inicio)}"></label>
        <label>Término (se for período)<input id="fim" type="date" value="${esc(sv.fim)}"></label>
      </div>
      <label>Descrição (opcional)<input id="desc" value="${esc(sv.descricao)}" placeholder="Ex.: Calibração anual 2026"></label>
      ${emitidos ? `<div class="hint">${emitidos} certificado(s) já emitido(s) neste serviço. Alterar a ART vale para os próximos; os já emitidos mantêm a ART impressa, a menos que sejam corrigidos (revisão).</div>` : ''}
    </div>
    <div class="actions"><button class="btn block" id="save">${isNew ? 'Criar serviço' : 'Salvar'}</button>
      ${!isNew ? `<button class="btn danger sm" id="del">Excluir serviço</button>` : ''}</div>`;
  $('#save').onclick = async () => {
    sv.art = $('#art').value.trim().toUpperCase(); sv.inicio = $('#ini').value; sv.fim = $('#fim').value; sv.descricao = $('#desc').value.trim();
    if (!sv.inicio) { alert('Informe a data de execução ou de início do serviço.'); return; }
    if (sv.fim && sv.fim < sv.inicio) { alert('O término não pode ser anterior ao início.'); return; }
    if (sv.fim === sv.inicio) sv.fim = '';
    await DB.put('servicos', sv);
    // rascunhos do serviço passam a usar a ART atualizada
    for (const c of certs) if (c.status !== 'emitido') { c.art = sv.art; await DB.put('certs', c); }
    toast(isNew ? 'Serviço criado.' : 'Serviço salvo.');
    location.hash = '#/servico/' + sv.id;
  };
  if ($('#del')) $('#del').onclick = async () => {
    if (certs.length) { alert(`Este serviço tem ${certs.length} certificado(s). Exclua ou mova os certificados antes de excluir o serviço.`); return; }
    if (confirm('Excluir este serviço?')) { await DB.del('servicos', sv.id); location.hash = '#/pasta/' + cli.id; }
  };
}

const pastaState = {}; // filtros e seleção por serviço, mantidos ao voltar de um certificado
// scope = id do serviço, ou "todos-<idCliente>" para todos os certificados do cliente
async function viewServico(scope) {
  const todos = scope.startsWith('todos-');
  const sv = todos ? null : await DB.get('servicos', scope);
  const cliId = todos ? scope.slice(6) : sv?.clienteId;
  const cli = cliId ? await DB.get('clientes', cliId) : null;
  if (!cli) { location.hash = '#/'; return; }
  setTitle(todos ? cli.nome : servicoTitulo(sv), 'home');
  const S = pastaState[scope] || (pastaState[scope] = { q: '', data: '', st: '', sel: new Set() });
  const load = async () => (await DB.all('certs')).filter(c => todos ? c.clienteId === cliId : c.servicoId === scope);
  let certs = await load();
  const svMap = Object.fromEntries((await DB.all('servicos')).map(x => [x.id, x]));
  main().innerHTML = `
    <a class="backlink" href="#/pasta/${cli.id}">‹ ${esc(cli.nome)}</a>
    <div class="card" style="padding:12px 14px">
      ${todos ? `<b style="font-size:16px">Todos os certificados do cliente</b><div class="muted" style="font-size:13px">${esc(cli.nome)}</div>` : `
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
        <div><b style="font-size:16px">${esc(sv.descricao || 'Serviço')}</b>
          <div class="muted" style="font-size:13px">${sv.art ? 'ART ' + esc(sv.art) : 'Sem ART'} · ${esc(periodo(sv))}</div></div>
        <a class="btn sec sm" href="#/servico-editar/${sv.id}">Editar</a>
      </div>`}
    </div>
    <div class="card"><h2>Buscar certificado</h2>
      <label>🔍 Equipamento, TAG do equipamento, TAG da válvula, fluido ou setor<input id="q" type="search" value="${esc(S.q)}"></label>
      <div class="row">
        <label>Data da calibração<input id="fData" type="date" value="${esc(S.data)}"></label>
        <label>Situação<select id="fSt">
          <option value="">Todos</option><option value="rascunho">Rascunhos</option><option value="emitido">Emitidos</option>
          <option value="pend">Envio pendente</option><option value="SIM">Aprovadas</option><option value="NÃO">Reprovadas</option></select></label>
      </div>
      <button class="btn sec sm" id="limpar">Limpar filtros</button>
    </div>
    <div class="selbar">
      <label class="chk" style="border:0;padding:0;flex:1"><input type="checkbox" id="selAll"> <span id="selInfo">Selecionar todos</span></label>
    </div>
    <div id="list"></div>
    <div class="bulk" id="bulk">
      <div class="bulk-info" id="bulkInfo"></div>
      <div class="bulk-acts">
        <button class="btn sm yel" data-act="emitir">Emitir</button>
        <button class="btn sm" data-act="drive">Salvar no Drive</button>
        <button class="btn sm" data-act="share">Compartilhar</button>
        <button class="btn sm" data-act="zip">Exportar PDFs</button>
        <button class="btn sm" data-act="xlsx">Lista Excel</button>
        <button class="btn sm danger" data-act="del">Excluir</button>
      </div>
    </div>
    ${todos ? '' : '<button class="btn yel fab" id="novo">＋ Nova válvula</button>'}`;
  $('#fSt').value = S.st;

  let visible = [];
  const filt = c => {
    if (S.data && c.dataCalibracao !== S.data) return false;
    if (S.st === 'rascunho' && c.status === 'emitido') return false;
    if (S.st === 'emitido' && c.status !== 'emitido') return false;
    if (S.st === 'pend' && !(c.status === 'emitido' && c.drive?.status !== 'enviado')) return false;
    if ((S.st === 'SIM' || S.st === 'NÃO') && c.aprovada !== S.st) return false;
    if (!S.q) return true;
    const q = S.q.toLowerCase().trim();
    return [c.equipamento, c.tagEquip, c.tag, c.fluido, c.setor, c.numero, c.serie].join(' ').toLowerCase().includes(q);
  };
  function draw() {
    // remove da seleção o que não existe mais
    S.sel.forEach(id => { if (!certs.find(c => c.id === id)) S.sel.delete(id); });
    visible = certs.filter(filt).sort((a, b) =>
      (a.equipamento || '').localeCompare(b.equipamento || '') || (a.tagEquip || '').localeCompare(b.tagEquip || '') || (a.tag || '').localeCompare(b.tag || ''));
    $('#list').innerHTML = visible.length ? visible.map(c => `
      <div class="vcard ${S.sel.has(c.id) ? 'sel' : ''}" data-id="${c.id}">
        <input type="checkbox" class="vchk" ${S.sel.has(c.id) ? 'checked' : ''} aria-label="Selecionar">
        <div class="grow">
          <div class="l1">${esc(c.equipamento || 'Equipamento não informado')}${c.tagEquip ? ' · ' + esc(c.tagEquip) : ''}</div>
          <div class="l2">${esc(c.tag || 'Sem TAG')} · ${c.ajuste !== '' && c.ajuste != null ? fmtN(num(c.ajuste)) + ' kgf/cm²' : 'ajuste não informado'}</div>
          <div class="l2">${esc(c.fluido || 'Fluido não informado')} · ${dBR(c.dataCalibracao) || 'sem data'}</div>
          <div class="l3">${c.numero ? esc(c.numero) + ' ' : ''}${statusTag(c)}${todos && svMap[c.servicoId] ? ' <span>· ' + esc(svMap[c.servicoId].art ? 'ART ' + svMap[c.servicoId].art : periodo(svMap[c.servicoId])) + '</span>' : ''}</div>
        </div>
        <span class="dot ${c.aprovada === 'NÃO' ? 'bad' : 'ok'}" title="Aprovada? ${esc(c.aprovada || '')}"></span>
      </div>`).join('') : `<p class="muted">${certs.length ? 'Nenhum certificado com esses filtros.' : 'Nenhuma válvula cadastrada. Toque em “Nova válvula”.'}</p>`;
    updBulk();
  }
  function updBulk() {
    const n = S.sel.size, selC = certs.filter(c => S.sel.has(c.id));
    const rasc = selC.filter(c => c.status !== 'emitido').length, emit = n - rasc;
    $('#bulk').classList.toggle('on', n > 0);
    $('#bulkInfo').textContent = `${n} selecionado(s): ${emit} emitido(s), ${rasc} rascunho(s)`;
    $('[data-act="emitir"]').disabled = !rasc;
    ['drive', 'share', 'zip'].forEach(a => $(`[data-act="${a}"]`).disabled = !emit);
    const visSel = visible.filter(c => S.sel.has(c.id)).length;
    $('#selAll').checked = visible.length > 0 && visSel === visible.length;
    $('#selAll').indeterminate = visSel > 0 && visSel < visible.length;
    $('#selInfo').textContent = visible.length ? `Selecionar todos (${visible.length})` : 'Selecionar todos';
  }
  $('#q').addEventListener('input', e => { S.q = e.target.value; draw(); });
  $('#fData').addEventListener('input', e => { S.data = e.target.value; draw(); });
  $('#fSt').addEventListener('input', e => { S.st = e.target.value; draw(); });
  $('#limpar').onclick = () => { S.q = S.data = S.st = ''; $('#q').value = ''; $('#fData').value = ''; $('#fSt').value = ''; draw(); };
  $('#selAll').onchange = e => { visible.forEach(c => e.target.checked ? S.sel.add(c.id) : S.sel.delete(c.id)); draw(); };
  $('#list').addEventListener('click', e => {
    const card = e.target.closest('.vcard'); if (!card) return;
    if (e.target.classList.contains('vchk')) {
      e.target.checked ? S.sel.add(card.dataset.id) : S.sel.delete(card.dataset.id);
      card.classList.toggle('sel', e.target.checked); updBulk(); return;
    }
    location.hash = '#/cert/' + card.dataset.id;
  });
  if ($('#novo')) $('#novo').onclick = async () => {
    const c = newCert(); c.clienteId = cliId; c.servicoId = sv.id; c.art = sv.art || '';
    const d = today(); if (sv.inicio && (d < sv.inicio || (sv.fim && d > sv.fim))) { c.dataCalibracao = sv.inicio; c.proximaCalibracao = addYears(sv.inicio, 1); }
    await DB.put('certs', c); location.hash = '#/cert/' + c.id;
  };
  $('#bulk').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const selC = certs.filter(c => S.sel.has(c.id));
    const emitidos = selC.filter(c => c.status === 'emitido');
    const act = b.dataset.act;
    try {
      if (act === 'emitir') await bulkEmit(selC.filter(c => c.status !== 'emitido'));
      if (act === 'drive') await bulkDrive(emitidos);
      if (act === 'share') await bulkShare(emitidos);
      if (act === 'zip') await bulkZip(emitidos, cli, sv);
      if (act === 'xlsx') await exportXlsx(selC, cli, sv);
      if (act === 'del') { if (!(await bulkDelete(selC))) return; selC.forEach(c => S.sel.delete(c.id)); }
    } catch (err) { console.error(err); alert('Não foi possível concluir: ' + err.message); }
    certs = await load();
    draw();
  });
  draw();
}

/* ---------- ações em lote ---------- */
function busy(msg) {
  let el = $('#busy');
  if (!msg) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'busy'; el.className = 'busy'; document.body.appendChild(el); }
  el.textContent = msg;
}
async function bulkEmit(list) {
  if (!confirm(`Emitir ${list.length} certificado(s)? Cada um recebe o próximo número da sequência.`)) return;
  const ok = [], fail = [];
  for (let i = 0; i < list.length; i++) {
    busy(`Emitindo ${i + 1} de ${list.length}…`);
    const c = await DB.get('certs', list[i].id);
    const errs = await emitCore(c);
    (errs.length ? fail : ok).push(errs.length ? `${c.tag || c.equipamento || 'Sem TAG'}: ${errs.join(' ')}` : c.numero);
  }
  busy();
  alert(`${ok.length} emitido(s)${ok.length ? ': ' + ok.join(', ') : ''}.` + (fail.length ? `\n\n${fail.length} não emitido(s):\n• ${fail.join('\n• ')}` : ''));
  if (ok.length && navigator.onLine) Drive.syncPending(true);
}
async function bulkDrive(list) {
  let ok = 0;
  for (let i = 0; i < list.length; i++) {
    busy(`Enviando ao Drive ${i + 1} de ${list.length}…`);
    if (await Drive.upload(list[i].id, i > 0)) ok++; else if (i === 0) break; // se o primeiro falhar (login/rede), para
  }
  busy(); toast(`${ok} de ${list.length} enviado(s) ao Drive.`, 3500);
}
async function selFiles(list) {
  const files = [];
  for (const c of list) { const b = await getPdf(c); files.push(new File([b], c.arquivo || pdfName(c), { type: 'application/pdf' })); }
  return files;
}
async function bulkShare(list) {
  busy('Preparando arquivos…'); const files = await selFiles(list); busy();
  if (navigator.canShare && navigator.canShare({ files })) { try { await navigator.share({ files, title: `${files.length} certificado(s)` }); } catch (_) { } }
  else { toast('Este aparelho não permite compartilhar vários arquivos. Use “Exportar PDFs”.', 4000); }
}
function loadScript(src, globalName) {
  if (window[globalName]) return Promise.resolve();
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Falha ao carregar ' + src)); document.head.appendChild(s); });
}
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function bulkZip(list, cli, sv) {
  busy('Gerando arquivo .zip…');
  await loadScript('jszip.min.js', 'JSZip');
  const zip = new JSZip();
  for (const f of await selFiles(list)) zip.file(f.name, f);
  const blob = await zip.generateAsync({ type: 'blob' });
  busy(); download(blob, safeName(`Certificados - ${cli.nome}${sv && sv.art ? ' - ART ' + sv.art : ''} - ${today()}`) + '.zip');
}
async function bulkDelete(list) {
  const em = list.filter(c => c.status === 'emitido').length;
  let msg = `Excluir ${list.length} cadastro(s)?`;
  if (em) msg += `\n\nAtenção: ${em} já foi(ram) emitido(s). Os números não serão reutilizados e os PDFs já enviados ao Drive NÃO serão apagados de lá.`;
  if (!confirm(msg)) return false;
  for (const c of list) { await DB.del('certs', c.id); await DB.del('pdfs', c.id); }
  toast(`${list.length} cadastro(s) excluído(s).`);
  return true;
}

/* ---------- Lista Excel no layout da planilha "I" ---------- */
async function exportXlsx(list, cli, sv) {
  busy('Gerando planilha…');
  await loadScript('exceljs.min.js', 'ExcelJS');
  const rows = [...list].sort((a, b) => (a.numero || 'ZZZ').localeCompare(b.numero || 'ZZZ') || (a.equipamento || '').localeCompare(b.equipamento || ''));
  const wb = new ExcelJS.Workbook(); wb.creator = 'MACSEG Campo';
  const ws = wb.addWorksheet('I', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: 0.25, right: 0.25, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 }, printTitlesRow: '1:1' },
  });
  const widths = [13.11, 21.66, 37, 19, 36.33, 26.44, 18, 18.33, 7.89, 2.66, 7.89, 14.11, 21.55, 14.11];
  // a coluna A fica mais larga porque o número novo (CMT-VS-2026-001) é maior que o antigo
  widths[0] = 24;
  ws.columns = widths.map(w => ({ width: w }));
  const thin = { style: 'thin', color: { argb: 'FF000000' } }, med = { style: 'medium', color: { argb: 'FF000000' } };
  const head = ['Nº do Certif.', 'TAG PSV/\nPRV', 'Equipamento', 'TAG EQUIP.', 'Setor', 'Marca/Fabricante', 'Modelo', 'Nº Série', 'Dimensões', '', '', 'Pressão  de Ajuste (kgf/cm²)', 'Data do Ensaio', 'STATUS'];
  const h = ws.getRow(1); h.values = head; h.height = 57;
  ws.mergeCells('I1:K1');
  h.eachCell({ includeEmpty: true }, (cell, col) => {
    if (col > 14) return;
    cell.font = { name: 'Arial', size: col === 14 ? 12 : 14, bold: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
    cell.border = { top: med, bottom: thin, left: col === 1 ? med : thin, right: col === 14 ? med : thin };
  });
  rows.forEach((c, i) => {
    const r = ws.getRow(i + 2);
    const ni = v => (v && String(v).trim()) ? v : 'Não informado';
    const dt = c.dataCalibracao ? (([y, m, d]) => new Date(Date.UTC(y, m - 1, d)))(c.dataCalibracao.split('-').map(Number)) : '';
    r.values = [c.numero || 'Rascunho', c.tag || '', c.equipamento || '', c.tagEquip || '', c.setor || '', ni(c.fabricante), ni(c.modelo), ni(c.serie),
      c.entrada || '', (c.entrada || c.saida) ? 'x' : '', c.saida || '', num(c.ajuste) ?? '', dt, c.status !== 'emitido' ? 'Rascunho' : c.aprovada === 'NÃO' ? 'Reprovada' : 'Aprovada'];
    r.height = 24;
    for (let col = 1; col <= 14; col++) {
      const cell = r.getCell(col);
      cell.font = { name: 'Arial', size: 12, bold: col === 14, color: col === 14 && c.aprovada === 'NÃO' ? { argb: 'FFC00000' } : undefined };
      cell.alignment = { vertical: 'middle', horizontal: col === 9 || col === 10 ? 'right' : col === 11 ? 'left' : 'center', wrapText: col === 3 || col === 5 };
      const last = i === rows.length - 1;
      cell.border = {
        top: thin, bottom: last ? med : thin,
        left: col === 1 ? med : (col === 10 || col === 11) ? undefined : thin,
        right: col === 14 ? med : (col === 9 || col === 10) ? undefined : thin
      };
    }
    r.getCell(12).numFmt = '0.00';
    r.getCell(13).numFmt = 'dd/mm/yyyy';
  });
  ws.autoFilter = { from: 'A1', to: { row: Math.max(1, rows.length + 1), column: 14 } };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const buf = await wb.xlsx.writeBuffer();
  busy();
  download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    safeName(`Relacao de valvulas - ${cli.nome}${sv && sv.art ? ' - ART ' + sv.art : ''} - ${today()}`) + '.xlsx');
}

function newCert() {
  const d = today();
  return {
    id: uid(), status: 'rascunho', numero: '', rev: 0, clienteId: '', art: '',
    tag: '', equipamento: '', tagEquip: '', setor: '', fabricante: '', modelo: '', serie: '', entrada: '', saida: '', fluido: '',
    checklist: { corpo: 'A', lacre: 'A', obstrucao: 'A', pressaoLacre: 'A' },
    recepcao: { pressao: '', obs: '' },
    manutencao: { corpo: false, bocal: false, mola: false, guias: false, haste: false },
    ajuste: '', leituras: ['', '', ''], vedacao: '', vedacaoManual: false, aprovada: 'SIM', observacao: '',
    padraoId: '', dataCalibracao: d, proximaCalibracao: addYears(d, 1), dataEmissao: '',
    drive: { status: 'nao' }, criadoEm: new Date().toISOString(), atualizadoEm: new Date().toISOString()
  };
}

/* ======================= Formulário do certificado ======================= */
function padraoCheck(p, ajuste, data) {
  // retorna motivo de bloqueio ou '' se o padrão pode ser usado
  if (!p) return 'Padrão não encontrado';
  if (ajuste !== null && p.faixaMax !== null && ajuste > Number(p.faixaMax)) return `pressão de ajuste acima da escala (máx. ${fmtN(p.faixaMax, 1)})`;
  if (p.validade && data && p.validade < data) return `calibração vencida em ${dBR(p.validade)}`;
  return '';
}
function bestPadrao(padroes, ajuste, data) {
  const ok = padroes.filter(p => p.ativo !== false && !padraoCheck(p, ajuste, data));
  ok.sort((a, b) => Number(a.faixaMax) - Number(b.faixaMax)); // menor escala que atende = melhor leitura
  return ok[0] || null;
}

async function viewCert(id) {
  let c = await DB.get('certs', id);
  if (!c) { location.hash = '#/'; return; }
  const [clientes, padroes, certs, servs] = await Promise.all([DB.all('clientes'), DB.all('padroes'), DB.all('certs'), DB.all('servicos')]);
  const servsCli = servs.filter(x => x.clienteId === c.clienteId).sort((a, b) => (b.inicio || '').localeCompare(a.inicio || ''));
  const locked = c.status === 'emitido';
  setTitle(c.numero || 'Nova válvula', 'home');
  const back = c.servicoId ? '#/servico/' + c.servicoId : c.clienteId ? '#/pasta/' + c.clienteId : '#/';

  const inp = (path, label, attrs = '') => `<label>${label}<input name="${path}" value="${esc(getPath(c, path))}" ${attrs} ${locked ? 'disabled' : ''}></label>`;
  const numI = (path, label) => inp(path, label, 'inputmode="decimal" class="num" autocomplete="off"');
  const seg = (path, opts) => `<div class="seg" data-path="${path}">${opts.map(o => `<button type="button" data-val="${o}" class="${getPath(c, path) === o ? 'on' : ''}" ${locked ? 'disabled' : ''}>${o}</button>`).join('')}</div>`;
  const ckRow = (path, text) => `<div class="ck"><span>${text}</span>${seg(path, ['A', 'R'])}</div>`;
  const mt = (path, text) => `<label class="chk"><input type="checkbox" name="${path}" ${getPath(c, path) ? 'checked' : ''} ${locked ? 'disabled' : ''}> ${text}</label>`;
  const dl = (id, vals) => `<datalist id="${id}">${[...new Set(vals.filter(Boolean))].sort().map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
  const hist = k => certs.map(x => x[k]);

  main().innerHTML = `
    <a class="backlink" href="${back}">‹ Voltar ao serviço</a>
    ${locked ? `<div class="alert ${c.drive?.status === 'enviado' ? 'ok' : 'warn'}">Certificado emitido em ${dBR(c.dataEmissao)}${c.rev ? ' (rev. ' + c.rev + ')' : ''}. ${c.drive?.status === 'enviado' ? 'Arquivo no Drive.' : c.drive?.status === 'erro' ? 'Falha no envio: ' + esc(c.drive.msg || '') : 'Aguardando envio ao Drive.'}</div>` : ''}
    <div class="card"><h2>Solicitante</h2>
      <div style="font-weight:650;margin-bottom:8px">${esc(clientes.find(k => k.id === c.clienteId)?.nome || 'Cliente não definido')}</div>
      <label>Serviço (ART / período)<select name="servicoId" ${locked ? 'disabled' : ''}>
        ${servsCli.map(x => `<option value="${x.id}" ${x.id === c.servicoId ? 'selected' : ''}>${esc(x.art ? 'ART ' + x.art : 'Sem ART')} · ${esc(periodo(x))}${x.descricao ? ' · ' + esc(x.descricao) : ''}</option>`).join('')}</select></label>
      ${locked ? `<div class="hint">ART impressa no certificado: ${c.art ? esc(c.art) : 'nenhuma'}</div>` : ''}
    </div>

    <div class="card"><h2>Válvula e processo</h2>
      <div class="row">${inp('tag', 'TAG da válvula', 'list="dlTag" autocapitalize="characters"')}${inp('serie', 'Nº de série', 'list="dlSerie"')}</div>
      <div class="hint">Ao informar uma TAG ou nº de série já cadastrado, os dados da válvula são preenchidos com o último certificado.</div>
      <div class="row">${inp('fabricante', 'Fabricante', 'list="dlFab"')}${inp('modelo', 'Modelo', 'list="dlMod"')}</div>
      <div class="row">${inp('entrada', 'Entrada', 'list="dlDim" placeholder="1/2&quot;"')}${inp('saida', 'Saída', 'list="dlDim" placeholder="1&quot;"')}</div>
      ${inp('equipamento', 'Equipamento protegido', 'list="dlEq"')}
      <div class="row">${inp('tagEquip', 'TAG do equipamento', 'list="dlTagEq"')}${inp('setor', 'Setor', 'list="dlSetor"')}</div>
      ${inp('fluido', 'Fluido', 'list="dlFluido"')}
      ${dl('dlTag', hist('tag'))}${dl('dlSerie', hist('serie'))}${dl('dlFab', hist('fabricante'))}${dl('dlMod', hist('modelo'))}
      ${dl('dlDim', hist('entrada').concat(hist('saida'), ['1/4"', '1/2"', '3/4"', '1"', '1.1/4"', '1.1/2"', '2"']))}
      ${dl('dlEq', hist('equipamento'))}${dl('dlTagEq', hist('tagEquip'))}${dl('dlSetor', hist('setor'))}${dl('dlFluido', hist('fluido').concat(['AMÔNIA', 'VAPOR', 'AR COMPRIMIDO']))}
    </div>

    <div class="card"><h2>Checklist de inspeção externa</h2>
      ${ckRow('checklist.corpo', 'Avaliação externa do corpo, capuz, castelo')}
      ${ckRow('checklist.lacre', 'Válvula com lacre intacto da última inspeção')}
      ${ckRow('checklist.obstrucao', 'Sem obstruções no bocal de entrada e descarga')}
      ${ckRow('checklist.pressaoLacre', 'Pressão de abertura igual à indicada no lacre')}
    </div>

    <div class="card"><h2>Teste de recepção</h2>
      ${numI('recepcao.pressao', 'Pressão de abertura (kgf/cm²)')}
      <label>Obs. do teste de recepção<textarea name="recepcao.obs" ${locked ? 'disabled' : ''}>${esc(c.recepcao.obs)}</textarea></label>
    </div>

    <div class="card"><h2>Manutenção interna (quando realizada)</h2>
      ${mt('manutencao.corpo', 'Manutenção/limpeza do corpo, castelo e capuz')}
      ${mt('manutencao.bocal', 'Lapidação do bocal e do disco/troca de reparo vedação')}
      ${mt('manutencao.mola', 'Avaliação dimensional e limpeza da mola')}
      ${mt('manutencao.guias', 'Avaliação e limpeza dos suportes e guias do disco')}
      ${mt('manutencao.haste', 'Avaliação e limpeza da haste, parafusos, porcas e plugs')}
    </div>

    <div class="card"><h2>Testes finais e ensaio de vedação</h2>
      <div class="row">${numI('ajuste', 'Pressão de ajuste (kgf/cm²)')}${inp('dataCalibracao', 'Data da calibração', 'type="date"')}</div>
      <label>Manômetro padrão<select name="padraoId" id="padraoSel" ${locked ? 'disabled' : ''}></select></label>
      <div id="padraoMsg"></div>
      <div class="row3">${numI('leituras.0', '1º teste')}${numI('leituras.1', '2º teste')}${numI('leituras.2', '3º teste')}</div>
      <div id="desvio" class="hint"></div>
      <div class="row">${numI('vedacao', 'Pressão do teste de vedação')}
        <label>Aprovada?<br>${seg('aprovada', ['SIM', 'NÃO'])}</label></div>
      <div class="hint" id="vedHint"></div>
      <label>Observação<textarea name="observacao" placeholder="Não há." ${locked ? 'disabled' : ''}>${esc(c.observacao)}</textarea></label>
      ${inp('proximaCalibracao', 'Próxima calibração', 'type="date"')}
    </div>

    <div class="sticky-actions"><div class="actions" id="acts"></div></div>`;

  const padraoById = Object.fromEntries(padroes.map(p => [p.id, p]));
  const save = debounce(async () => { c.atualizadoEm = new Date().toISOString(); await DB.put('certs', c); }, 350);

  function renderPadroes() {
    const aj = num(c.ajuste), dt = c.dataCalibracao;
    if (!locked) {
      const cur = padraoById[c.padraoId];
      if (!cur || padraoCheck(cur, aj, dt)) { const b = bestPadrao(padroes, aj, dt); c.padraoId = b ? b.id : ''; }
    }
    const sel = $('#padraoSel');
    const list = locked && c.padraoSnapshot ? [c.padraoSnapshot] : padroes.filter(p => p.ativo !== false || p.id === c.padraoId);
    sel.innerHTML = '<option value="">Selecione…</option>' + list.map(p => {
      const why = locked ? '' : padraoCheck(p, aj, dt);
      return `<option value="${p.id}" ${p.id === c.padraoId ? 'selected' : ''} ${why ? 'disabled' : ''}>${esc(p.apelido || p.fabricante)} — ${fmtN(p.faixaMin, 0)} a ${fmtN(p.faixaMax, 0)} kgf/cm² · cert. ${esc(p.certificado)}${why ? ' (' + why + ')' : ''}</option>`;
    }).join('');
    const p = locked ? c.padraoSnapshot : padraoById[c.padraoId];
    let msg = '';
    if (!p && aj !== null) msg = '<div class="alert bad">Nenhum manômetro padrão cadastrado atende esta pressão de ajuste com calibração válida.</div>';
    else if (p && aj !== null && !locked) {
      const pct = aj / Number(p.faixaMax) * 100;
      if (pct < 25 || pct > 75) msg = `<div class="alert warn">Ajuste em ${fmtN(pct, 0)}% da escala do padrão. Boa prática: trabalhar entre 25% e 75% da escala.</div>`;
    }
    $('#padraoMsg').innerHTML = msg;
  }
  function renderCalc() {
    const aj = num(c.ajuste);
    if (!c.vedacaoManual && !locked) {
      c.vedacao = aj === null ? '' : Math.round(aj * (CFG.vedacaoPct / 100) * 100) / 100;
      const f = $('[name="vedacao"]'); if (f && document.activeElement !== f) f.value = c.vedacao === '' ? '' : String(c.vedacao).replace('.', ',');
    }
    $('#vedHint').textContent = c.vedacaoManual ? 'Valor informado manualmente.' : `Calculado automaticamente: ${CFG.vedacaoPct}% da pressão de ajuste.`;
    const L = c.leituras.map(num).filter(v => v !== null);
    if (aj && L.length) {
      const dev = Math.max(...L.map(v => Math.abs(v - aj) / aj * 100));
      $('#desvio').textContent = `Maior desvio das leituras em relação ao ajuste: ${fmtN(dev, 1)}%`;
    } else $('#desvio').textContent = '';
  }
  function renderActs() {
    const a = $('#acts');
    if (!locked) {
      a.innerHTML = `<button class="btn yel block" id="emit">Finalizar e gerar PDF</button>
        <button class="btn sec sm" id="dup">Duplicar</button>${c.numero ? '' : '<button class="btn danger sm" id="del">Excluir rascunho</button>'}`;
      $('#emit').onclick = () => emit(c);
      if ($('#del')) $('#del').onclick = async () => { if (confirm('Excluir este rascunho?')) { await DB.del('certs', c.id); location.hash = back; } };
    } else {
      a.innerHTML = `<button class="btn block" id="open">Abrir PDF</button>
        <button class="btn sec sm" id="share">Compartilhar</button>
        <button class="btn sec sm" id="send">${c.drive?.status === 'enviado' ? 'Reenviar ao Drive' : 'Enviar ao Drive'}</button>
        <button class="btn sec sm" id="dup">Duplicar p/ nova válvula</button>
        <button class="btn danger sm" id="reopen">Corrigir (gera revisão)</button>`;
      $('#open').onclick = () => openPdf(c);
      $('#share').onclick = () => sharePdf(c);
      $('#send').onclick = async () => { await Drive.upload(c.id, false); router(); };
      $('#reopen').onclick = async () => {
        if (!confirm('Reabrir para correção? O número será mantido e o PDF será substituído (revisão ' + ((c.rev || 0) + 1) + ').')) return;
        c.status = 'rascunho'; c.reabrindo = true; await DB.put('certs', c); router();
      };
    }
    $('#dup').onclick = async () => {
      const n = newCert();
      ['clienteId', 'servicoId', 'art', 'equipamento', 'tagEquip', 'setor', 'fabricante', 'modelo', 'entrada', 'saida', 'fluido', 'ajuste', 'padraoId', 'dataCalibracao', 'proximaCalibracao'].forEach(k => n[k] = c[k]);
      await DB.put('certs', n); location.hash = '#/cert/' + n.id; toast('Dados do equipamento copiados. Informe TAG, série e leituras.');
    };
  }

  function fillFromHistory(key, val) {
    if (!val) return;
    const prev = certs.filter(x => x.id !== c.id && x[key] && x[key].toUpperCase() === val.toUpperCase() && (!c.clienteId || x.clienteId === c.clienteId))
      .sort((a, b) => (b.atualizadoEm || '').localeCompare(a.atualizadoEm || ''))[0];
    if (!prev) return;
    const ks = ['tag', 'serie', 'fabricante', 'modelo', 'entrada', 'saida', 'equipamento', 'tagEquip', 'setor', 'fluido', 'ajuste'];
    let n = 0;
    ks.forEach(k => { if (!c[k] && prev[k]) { c[k] = prev[k]; const f = $(`[name="${k}"]`); if (f) f.value = prev[k]; n++; } });
    if (n) { toast(`Dados preenchidos a partir de ${prev.numero || 'cadastro anterior'}.`); renderPadroes(); renderCalc(); save(); }
  }

  main().addEventListener('input', e => {
    const f = e.target; if (!f.name || locked) return;
    let v = f.type === 'checkbox' ? f.checked : f.value;
    if (f.name === 'vedacao') c.vedacaoManual = v !== '';
    setPath(c, f.name, v);
    if (f.name === 'servicoId') { const x = servs.find(z => z.id === v); c.art = x ? x.art || '' : ''; }
    if (f.name === 'dataCalibracao') { c.proximaCalibracao = addYears(v, 1); $('[name="proximaCalibracao"]').value = c.proximaCalibracao; }
    if (['ajuste', 'dataCalibracao', 'padraoId'].includes(f.name)) renderPadroes();
    if (f.name === 'ajuste' || f.name.startsWith('leituras') || f.name === 'vedacao') renderCalc();
    save();
  });
  main().addEventListener('change', e => {
    const f = e.target; if (locked) return;
    if (f.name === 'tag' || f.name === 'serie') fillFromHistory(f.name, f.value.trim());
    if (f.name === 'tag' || f.name === 'tagEquip') { f.value = f.value.toUpperCase(); setPath(c, f.name, f.value); save(); }
  });
  $$('.seg').forEach(s => s.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || locked) return;
    setPath(c, s.dataset.path, b.dataset.val);
    $$('button', s).forEach(x => x.classList.toggle('on', x === b)); save();
  }));
  const p0 = c.padraoId;
  renderPadroes(); renderCalc(); renderActs();
  if (!locked && c.padraoId !== p0) save();
}

function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

/* ======================= Emissão ======================= */
function validate(c, cli, p) {
  const e = [];
  if (!cli) e.push('Selecione o cliente.');
  if (!c.equipamento) e.push('Informe o equipamento protegido.');
  if (num(c.ajuste) === null) e.push('Informe a pressão de ajuste.');
  if (c.leituras.some(v => num(v) === null)) e.push('Informe as 3 leituras do teste de abertura.');
  if (num(c.vedacao) === null) e.push('Informe a pressão do teste de vedação.');
  if (!c.dataCalibracao) e.push('Informe a data da calibração.');
  if (!p) e.push('Selecione o manômetro padrão.');
  else { const w = padraoCheck(p, num(c.ajuste), c.dataCalibracao); if (w) e.push('Manômetro padrão inválido: ' + w + '.'); }
  return e;
}

async function nextNumber() {
  const y = new Date().getFullYear();
  if (CFG.seq.ano !== y) CFG.seq = { ano: y, prox: 1 };
  const n = `${CFG.prefixo}-${CFG.seq.ano}-${String(CFG.seq.prox).padStart(3, '0')}`;
  CFG.seq.prox += 1; await saveCfg();
  return n;
}

let ASSETS = null;
async function assets() {
  if (ASSETS) return ASSETS;
  const [logo, reg, bold] = await Promise.all([
    urlToDataURL('logo-macseg.png'),
    fetch('fonts/LiberationSans-Regular.ttf').then(r => r.blob()).then(blobToB64),
    fetch('fonts/LiberationSans-Bold.ttf').then(r => r.blob()).then(blobToB64),
  ]);
  ASSETS = { logo, fonts: { regular: reg, bold } };
  return ASSETS;
}

async function buildPdf(c) {
  const a = await assets();
  const cli = c.clienteSnapshot;
  const data = Object.assign({}, c, {
    cliente: cli, padrao: c.padraoSnapshot,
    ajuste: num(c.ajuste), vedacao: num(c.vedacao), leituras: c.leituras.map(num),
    recepcao: Object.assign({}, c.recepcao, { pressao: num(c.recepcao.pressao) ?? '' }),
    padraoFaixa: null
  });
  const doc = CertPDF.build(window.jspdf.jsPDF, data, {
    logo: a.logo, fonts: a.fonts, resp: CFG.resp, assinatura: CFG.assinatura || '',
    textoProcedimento: CFG.textoProcedimento, etapas: CFG.etapas, recomendacoes: CFG.recomendacoes,
    rodape: CFG.rodape + (c.rev ? `  |  Revisão ${c.rev}` : '')
  });
  return doc.output('blob');
}

function pdfName(c) { return safeName(`${c.numero} - ${c.tag || c.serie || 'PSV'} - ${c.tagEquip || c.equipamento || ''}`).replace(/ - $/, '') + '.pdf'; }

// emite um rascunho: valida, numera, gera o PDF. Retorna lista de erros (vazia = emitido)
async function emitCore(c) {
  const [cli, padroes] = await Promise.all([c.clienteId ? DB.get('clientes', c.clienteId) : null, DB.all('padroes')]);
  let p = padroes.find(x => x.id === c.padraoId) || null;
  if (!p || padraoCheck(p, num(c.ajuste), c.dataCalibracao)) { const b = bestPadrao(padroes, num(c.ajuste), c.dataCalibracao); if (b) { p = b; c.padraoId = b.id; } }
  const sv = c.servicoId ? await DB.get('servicos', c.servicoId) : null;
  c.art = sv ? (sv.art || '') : (c.art || '');
  const errs = validate(c, cli, p);
  if (errs.length) return errs;
  if (!c.numero) c.numero = await nextNumber();
  if (c.reabrindo) { c.rev = (c.rev || 0) + 1; delete c.reabrindo; }
  c.clienteSnapshot = { nome: cli.nome, endereco: cli.endereco, logo: cli.logo || '' };
  c.padraoSnapshot = Object.assign({}, p);
  c.dataEmissao = today();
  c.status = 'emitido';
  c.drive = Object.assign({}, c.drive, { status: 'pendente', msg: '' });
  c.arquivo = pdfName(c);
  c.atualizadoEm = new Date().toISOString();
  try {
    const blob = await buildPdf(c);
    await DB.put('pdfs', blob, c.id);
  } catch (err) { console.error(err); c.status = 'rascunho'; await DB.put('certs', c); return ['Erro ao gerar o PDF: ' + err.message]; }
  await DB.put('certs', c);
  return [];
}
async function emit(c) {
  const errs = await emitCore(c);
  if (errs.length) { alert('Antes de finalizar:\n\n• ' + errs.join('\n• ')); return; }
  toast(`${c.numero} emitido.`);
  await router();
  if (navigator.onLine) Drive.upload(c.id, true).then(router);
}

async function getPdf(c) { let b = await DB.get('pdfs', c.id); if (!b) { b = await buildPdf(c); await DB.put('pdfs', b, c.id); } return b; }
async function openPdf(c) {
  const b = await getPdf(c); const url = URL.createObjectURL(b);
  const w = window.open(url, '_blank');
  if (!w) { const a = document.createElement('a'); a.href = url; a.download = c.arquivo || pdfName(c); a.click(); }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function sharePdf(c) {
  const b = await getPdf(c);
  const f = new File([b], c.arquivo || pdfName(c), { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: c.numero }); } catch (_) { } }
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f.name; a.click(); }
}

/* ======================= Google Drive ======================= */
const Drive = (() => {
  let token = null, exp = 0, gisLoaded = null, busy = false;
  const folderId = s => { if (!s) return ''; const m = String(s).match(/folders\/([\w-]+)/) || String(s).match(/[?&]id=([\w-]+)/); return m ? m[1] : String(s).trim(); };
  function loadGis() {
    if (gisLoaded) return gisLoaded;
    gisLoaded = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = res; s.onerror = () => { gisLoaded = null; rej(new Error('Não foi possível carregar o login do Google.')); };
      document.head.appendChild(s);
    });
    return gisLoaded;
  }
  async function getToken(silent) {
    if (token && Date.now() < exp - 60000) return token;
    if (!CFG.googleClientId) throw new Error('Configure o Client ID do Google em Config.');
    if (silent) throw Object.assign(new Error('Toque em “Enviar agora” para conectar ao Google.'), { soft: true });
    await loadGis();
    return new Promise((res, rej) => {
      const tc = google.accounts.oauth2.initTokenClient({
        client_id: CFG.googleClientId,
        scope: 'https://www.googleapis.com/auth/drive',
        prompt: silent ? '' : undefined,
        login_hint: CFG.googleConta || undefined,
        callback: r => {
          if (r.error) return rej(new Error(r.error_description || r.error));
          token = r.access_token; exp = Date.now() + (r.expires_in || 3600) * 1000; res(token);
        },
        error_callback: e => rej(new Error(e.message || e.type || 'Login cancelado'))
      });
      tc.requestAccessToken();
    });
  }
  async function api(url, opt = {}) {
    const r = await fetch(url, Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + token }, opt.headers || {}) }));
    if (!r.ok) { let m = r.status + ''; try { m = (await r.json()).error.message; } catch (_) { } throw new Error(m); }
    return r.json();
  }
  async function putFile(parent, name, blob, mime, existingId) {
    let id = existingId;
    if (!id) {
      const q = encodeURIComponent(`name='${name.replace(/'/g, "\\'")}' and '${parent}' in parents and trashed=false`);
      const f = await api(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&supportsAllDrives=true&includeItemsFromAllDrives=true`);
      id = f.files?.[0]?.id;
    }
    const meta = id ? { name } : { name, parents: [parent], mimeType: mime };
    const fd = new FormData();
    fd.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
    fd.append('file', blob);
    const url = id
      ? `https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink`
      : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink`;
    return api(url, { method: id ? 'PATCH' : 'POST', body: fd });
  }
  const folderCache = {};
  async function childFolder(parent, name) {
    const key = parent + '/' + name.toUpperCase();
    if (folderCache[key]) return folderCache[key];
    const q = encodeURIComponent(`'${parent}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    let pageToken = '', found = null;
    do {
      const r = await api(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(id,name)&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${pageToken ? '&pageToken=' + pageToken : ''}`);
      found = (r.files || []).find(f => f.name.trim().toUpperCase() === name.trim().toUpperCase());
      pageToken = found ? '' : (r.nextPageToken || '');
    } while (pageToken);
    if (!found) {
      found = await api('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: [parent] })
      });
    }
    return (folderCache[key] = found.id);
  }
  // pasta da empresa + subpastas configuradas (padrão: {ANO}/CCV), criadas se não existirem
  async function resolveTarget(base, c) {
    const ano = (c.dataCalibracao || today()).slice(0, 4);
    const segs = String(CFG.subpasta || '').replace(/\{ANO\}/gi, ano).split('/').map(x => x.trim()).filter(Boolean);
    let id = base;
    for (const sname of segs) id = await childFolder(id, sname);
    return id;
  }
  async function upload(certId, silent) {
    const c = await DB.get('certs', certId);
    if (!c || c.status !== 'emitido') return;
    const cli = await DB.get('clientes', c.clienteId);
    const parent = folderId(cli?.pastaDrive);
    try {
      if (!navigator.onLine) throw new Error('Sem internet. O envio fica pendente.');
      if (!parent) throw new Error('Cadastre a pasta do Drive do cliente “' + (cli?.nome || '') + '”.');
      await getToken(silent);
      const b = await getPdf(c);
      const target = await resolveTarget(parent, c);
      const r = await putFile(target, c.arquivo || pdfName(c), b, 'application/pdf', c.drive?.fileId);
      c.drive = { status: 'enviado', fileId: r.id, link: r.webViewLink || '', at: new Date().toISOString() };
      await DB.put('certs', c);
      if (!silent) toast('Enviado ao Drive.');
      backup(true).catch(() => { });
      return true;
    } catch (e) {
      c.drive = Object.assign({}, c.drive, { status: (e.soft || !navigator.onLine) ? 'pendente' : 'erro', msg: e.message });
      await DB.put('certs', c);
      if (!silent) toast('Envio não concluído: ' + e.message, 4500);
      return false;
    }
  }
  async function syncPending(silent) {
    if (busy || !navigator.onLine) return; busy = true;
    try {
      const all = (await DB.all('certs')).filter(c => c.status === 'emitido' && c.drive?.status !== 'enviado');
      let ok = 0;
      for (const c of all) { if (await upload(c.id, silent)) ok++; else if (silent) break; }
      if (all.length && !silent) toast(`${ok} de ${all.length} enviado(s).`);
    } finally { busy = false; }
  }
  async function backup(silent) {
    const parent = folderId(CFG.backupFolder);
    if (!parent) { if (!silent) toast('Informe a pasta de backup em Config.'); return; }
    await getToken(silent);
    const blob = new Blob([JSON.stringify(await exportData())], { type: 'application/json' });
    await putFile(parent, 'macseg-campo-backup.json', blob, 'application/json');
    if (!silent) toast('Backup enviado ao Drive.');
  }
  return { upload, syncPending, backup, folderId, connect: () => getToken(false) };
})();

/* ======================= Clientes ======================= */
async function viewClientes() {
  setTitle('Clientes', 'clientes');
  const [cs, { st }] = await Promise.all([DB.all('clientes').then(withArts), certStats()]);
  cs.sort((a, b) => a.nome.localeCompare(b.nome));
  main().innerHTML = `<input class="search" id="q" type="search" placeholder="🔍 Buscar por nome, cidade, CNPJ, endereço, ART…">
    <div id="list"></div><button class="btn yel fab" id="novo">＋ Cliente</button>`;
  const draw = () => {
    const rows = cs.filter(k => clienteMatch(k, $('#q').value));
    $('#list').innerHTML = rows.length ? rows.map(k => `<div class="list-item" data-id="${k.id}"><div class="grow"><b>${esc(k.nome)}</b>
      <small>${esc([k.cidade, k.uf].filter(Boolean).join(' - '))}${k.cnpj ? ' · CNPJ ' + esc(k.cnpj) : ''}</small>
      <small>${esc(k.endereco || '')}</small>
      <small>${(st[k.id]?.total || 0)} válvula(s) · ${k.pastaDrive ? 'Pasta do Drive configurada' : '<span style="color:var(--bad)">Sem pasta do Drive</span>'}</small></div>
      <span class="btn sec sm">Editar</span></div>`).join('') : '<p class="muted">Nenhum cliente encontrado.</p>';
  };
  $('#q').addEventListener('input', draw);
  $('#list').onclick = e => { const it = e.target.closest('.list-item'); if (it) location.hash = '#/cliente/' + it.dataset.id; };
  $('#novo').onclick = () => { location.hash = '#/cliente/novo'; };
  draw();
}
function fmtCnpj(v) {
  const d = onlyDigits(v);
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return v;
}
async function viewCliente(id) {
  setTitle(id === 'novo' ? 'Novo cliente' : 'Cliente', 'clientes');
  const isNew = id === 'novo';
  const c = isNew ? { id: uid(), nome: '', cnpj: '', cidade: '', uf: '', endereco: '', contato: '', art: '', sigla: '', pastaDrive: '', logo: '' } : await DB.get('clientes', id);
  if (!c) { location.hash = '#/clientes'; return; }
  const f = (k, l, a = '') => `<label>${l}<input name="${k}" value="${esc(c[k] || '')}" ${a}></label>`;
  main().innerHTML = `<div class="card">
    ${f('nome', 'Nome / razão social *')}
    <div class="row">${f('cnpj', 'CNPJ', 'inputmode="numeric"')}${f('sigla', 'Sigla (opcional)')}</div>
    <div class="row">${f('cidade', 'Cidade')}${f('uf', 'UF', 'maxlength="2" style="text-transform:uppercase"')}</div>
    <label>Endereço completo (sai no certificado)<textarea name="endereco">${esc(c.endereco)}</textarea></label>
    ${f('contato', 'Contato (nome / telefone)')}
    <label>Pasta da empresa no Google Drive (link da pasta dentro de EMPRESAS)<input name="pastaDrive" value="${esc(c.pastaDrive)}" placeholder="https://drive.google.com/drive/folders/…"></label>
    <div class="hint">Os PDFs vão para <b>esta pasta / ${esc((CFG.subpasta || '').replace(/\{ANO\}/gi, 'ano da calibração'))}</b>. Subpastas que não existirem são criadas.</div>
    <label>Logotipo do cliente (opcional, aparece no canto do certificado)<input type="file" accept="image/png,image/jpeg" id="logo"></label>
    ${c.logo ? `<img class="imgprev" src="${c.logo}"><button class="btn danger sm" id="rmLogo">Remover logotipo</button>` : ''}
  </div>
  <div class="actions"><button class="btn block" id="save">${isNew ? 'Salvar e abrir pasta de trabalho' : 'Salvar'}</button>
    ${isNew ? '' : `<a class="btn sec sm" href="#/pasta/${c.id}">Abrir pasta de trabalho</a><button class="btn danger sm" id="del">Excluir</button>`}</div>`;
  $('[name="cnpj"]').addEventListener('change', e => { e.target.value = fmtCnpj(e.target.value); });
  $('#logo').onchange = async e => { const file = e.target.files[0]; if (file) { c.logo = await shrinkImage(file, 400); toast('Logotipo carregado. Salve para manter.'); } };
  if ($('#rmLogo')) $('#rmLogo').onclick = () => { c.logo = ''; $('.imgprev').remove(); $('#rmLogo').remove(); };
  $('#save').onclick = async () => {
    $$('[name]', main()).forEach(x => c[x.name] = x.value.trim());
    c.uf = (c.uf || '').toUpperCase(); c.cnpj = fmtCnpj(c.cnpj);
    if (!c.nome) { alert('Informe o nome do cliente.'); return; }
    await DB.put('clientes', c); toast('Cliente salvo.');
    location.hash = isNew ? '#/pasta/' + c.id : '#/clientes';
  };
  if ($('#del')) $('#del').onclick = async () => {
    const used = (await DB.all('certs')).some(x => x.clienteId === c.id);
    if (used) { alert('Há certificados deste cliente. Não é possível excluir.'); return; }
    if (confirm('Excluir cliente?')) { await DB.del('clientes', c.id); location.hash = '#/clientes'; }
  };
}
function shrinkImage(file, max) {
  return new Promise(async res => {
    const url = await fileToDataURL(file); const im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height));
      const cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
      const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
      res(cv.toDataURL('image/png'));
    };
    im.src = url;
  });
}

/* ======================= Padrões ======================= */
async function viewPadroes() {
  setTitle('Manômetros padrão', 'padroes');
  const ps = (await DB.all('padroes')).sort((a, b) => Number(a.faixaMax) - Number(b.faixaMax));
  const t = today();
  main().innerHTML = `<p class="hint">O app sugere automaticamente o padrão de menor escala que cobre a pressão de ajuste e está com calibração válida. Padrões fora da escala ou vencidos ficam bloqueados.</p>
    <div id="list">${ps.map(p => {
      const venc = p.validade && p.validade < t;
      return `<div class="list-item" data-id="${p.id}"><div class="grow"><b>${esc(p.apelido || p.fabricante)} · ${fmtN(p.faixaMin, 0)} a ${fmtN(p.faixaMax, 0)} kgf/cm²</b>
      <small>${esc(p.fabricante)} · série ${esc(p.serie)} · classe ${esc(p.classe)}</small><small>Cert. ${esc(p.certificado)} · validade ${dBR(p.validade)}</small></div>
      ${p.ativo === false ? '<span class="tag draft">Inativo</span>' : venc ? '<span class="tag err">Vencido</span>' : '<span class="tag ok">Válido</span>'}</div>`;
    }).join('') || '<p class="muted">Nenhum padrão.</p>'}</div>
    <button class="btn yel fab" id="novo">＋ Padrão</button>`;
  $('#list').onclick = e => { const it = e.target.closest('.list-item'); if (it) location.hash = '#/padrao/' + it.dataset.id; };
  $('#novo').onclick = () => { location.hash = '#/padrao/novo'; };
}
async function viewPadrao(id) {
  setTitle('Manômetro padrão', 'padroes');
  const p = id === 'novo' ? { id: uid(), apelido: '', instrumento: 'Manômetro Padrão Analógico', fabricante: '', tipo: 'Analógico', serie: '', faixaMin: 0, faixaMax: '', resolucao: '', classe: '', certificado: '', validade: '', ativo: true } : await DB.get('padroes', id);
  if (!p) { location.hash = '#/padroes'; return; }
  const f = (k, l, a = '') => `<label>${l}<input name="${k}" value="${esc(p[k])}" ${a}></label>`;
  main().innerHTML = `<div class="card">
    ${f('apelido', 'Apelido (como aparece na lista)', 'placeholder="Ex.: Zurich 0-25"')}
    ${f('instrumento', 'Instrumento (texto do certificado)')}
    <div class="row">${f('fabricante', 'Fabricante')}${f('serie', 'Nº de série')}</div>
    <div class="row">${f('faixaMin', 'Faixa mínima (kgf/cm²)', 'inputmode="decimal"')}${f('faixaMax', 'Faixa máxima (kgf/cm²)', 'inputmode="decimal"')}</div>
    <div class="row">${f('resolucao', 'Resolução', 'inputmode="decimal"')}${f('classe', 'Classe de exatidão')}</div>
    <div class="row">${f('certificado', 'Nº do certificado de calibração')}${f('validade', 'Validade da calibração', 'type="date"')}</div>
    <label class="chk" style="border:0"><input type="checkbox" id="ativo" ${p.ativo !== false ? 'checked' : ''}> Ativo (disponível para seleção)</label>
  </div>
  <div class="actions"><button class="btn block" id="save">Salvar</button>${id !== 'novo' ? '<button class="btn danger sm" id="del">Excluir</button>' : ''}</div>`;
  $('#save').onclick = async () => {
    $$('[name]', main()).forEach(x => p[x.name] = x.value.trim());
    p.faixaMin = num(p.faixaMin) ?? 0; p.faixaMax = num(p.faixaMax); p.ativo = $('#ativo').checked;
    if (p.faixaMax === null || !p.certificado || !p.validade) { alert('Informe faixa máxima, nº do certificado e validade.'); return; }
    await DB.put('padroes', p); toast('Padrão salvo.'); location.hash = '#/padroes';
  };
  if ($('#del')) $('#del').onclick = async () => { if (confirm('Excluir este padrão? Certificados já emitidos mantêm os dados.')) { await DB.del('padroes', p.id); location.hash = '#/padroes'; } };
}

/* ======================= Configurações ======================= */
async function exportData() {
  const [clientes, padroes, certs, servicos] = await Promise.all([DB.all('clientes'), DB.all('padroes'), DB.all('certs'), DB.all('servicos')]);
  return { app: 'macseg-campo', versao: 2, exportadoEm: new Date().toISOString(), cfg: CFG, clientes, padroes, certs, servicos };
}
async function viewConfig() {
  setTitle('Configurações', 'config');
  main().innerHTML = `
  <div class="card"><h2>Responsável técnico</h2>
    <label>Nome<input id="rNome" value="${esc(CFG.resp.nome)}"></label>
    <label>Cargo<input id="rCargo" value="${esc(CFG.resp.cargo)}"></label>
    <label>RNP CREA<input id="rCrea" value="${esc(CFG.resp.crea)}"></label>
    <label>Assinatura digitalizada (opcional, PNG com fundo transparente)<input type="file" id="ass" accept="image/png,image/jpeg"></label>
    ${CFG.assinatura ? `<img class="imgprev" src="${CFG.assinatura}"><button class="btn danger sm" id="rmAss">Remover assinatura</button>` : ''}
  </div>
  <div class="card"><h2>Numeração</h2>
    <div class="row"><label>Prefixo<input id="pref" value="${esc(CFG.prefixo)}"></label>
    <label>Próximo nº em ${CFG.seq.ano}<input id="prox" inputmode="numeric" value="${CFG.seq.prox}"></label></div>
    <div class="hint">Próximo certificado: <b>${esc(CFG.prefixo)}-${CFG.seq.ano}-${String(CFG.seq.prox).padStart(3, '0')}</b>. A sequência reinicia em 001 na virada do ano.</div>
  </div>
  <div class="card"><h2>Google Drive</h2>
    <label>Client ID do Google (OAuth)<input id="gcid" value="${esc(CFG.googleClientId)}" placeholder="xxxxxxxx.apps.googleusercontent.com"></label>
    <label>Conta Google do Drive da empresa<input id="gconta" type="email" value="${esc(CFG.googleConta || '')}"></label>
    <div class="hint">O login do app vai direto para esta conta. Ela precisa estar cadastrada como usuário de teste no Google Cloud.</div>
    <label>Subpastas dentro da pasta da empresa<input id="subp" value="${esc(CFG.subpasta)}"></label>
    <div class="hint">Use {ANO} para o ano da calibração. Padrão: {ANO}/CCV → EMPRESAS/&lt;empresa&gt;/2026/CCV.</div>
    <label>Pasta de backup dos dados (link, opcional)<input id="bkp" value="${esc(CFG.backupFolder)}"></label>
    <div class="actions"><button class="btn sec sm" id="conn">Conectar ao Google</button><button class="btn sec sm" id="bkNow">Backup no Drive agora</button></div>
  </div>
  <div class="card"><h2>Textos do certificado</h2>
    <label>Procedimento<textarea id="tProc">${esc(CFG.textoProcedimento)}</textarea></label>
    <label>Etapas (uma por linha, 12 linhas)<textarea id="tEt" style="min-height:220px">${esc(CFG.etapas.join('\n'))}</textarea></label>
    <label>Informações e recomendações (uma por linha)<textarea id="tRec" style="min-height:180px">${esc(CFG.recomendacoes.join('\n'))}</textarea></label>
    <div class="row"><label>Teste de vedação (% do ajuste)<input id="ved" inputmode="decimal" value="${CFG.vedacaoPct}"></label>
    <label>Rodapé<input id="rod" value="${esc(CFG.rodape)}"></label></div>
  </div>
  <div class="actions" style="margin-bottom:16px"><button class="btn block" id="save">Salvar configurações</button></div>
  <div class="card"><h2>Cópia de segurança</h2>
    <p class="hint">Os dados ficam no aparelho. Exporte uma cópia periodicamente ou configure a pasta de backup no Drive (enviado a cada sincronização).</p>
    <div class="actions"><button class="btn sec sm" id="exp">Exportar dados (.json)</button>
    <label class="btn sec sm" style="margin:0">Importar dados<input type="file" id="imp" accept="application/json" hidden></label></div>
  </div>`;
  $('#ass').onchange = async e => { const f = e.target.files[0]; if (f) { CFG.assinatura = await shrinkImage(f, 600); await saveCfg(); toast('Assinatura salva.'); router(); } };
  if ($('#rmAss')) $('#rmAss').onclick = async () => { CFG.assinatura = ''; await saveCfg(); router(); };
  $('#save').onclick = async () => {
    const et = $('#tEt').value.split('\n').map(s => s.trim()).filter(Boolean);
    if (et.length !== 12) { alert(`As etapas precisam ter 12 linhas (há ${et.length}).`); return; }
    CFG.resp = { nome: $('#rNome').value.trim(), cargo: $('#rCargo').value.trim(), crea: $('#rCrea').value.trim() };
    CFG.prefixo = $('#pref').value.trim() || 'CMT-VS';
    CFG.seq.prox = Math.max(1, parseInt($('#prox').value, 10) || 1);
    CFG.googleClientId = $('#gcid').value.trim(); CFG.backupFolder = $('#bkp').value.trim(); CFG.subpasta = $('#subp').value.trim(); CFG.googleConta = $('#gconta').value.trim();
    CFG.textoProcedimento = $('#tProc').value.trim(); CFG.etapas = et;
    CFG.recomendacoes = $('#tRec').value.split('\n').map(s => s.trim()).filter(Boolean);
    CFG.vedacaoPct = num($('#ved').value) || 90; CFG.rodape = $('#rod').value.trim();
    await saveCfg(); toast('Configurações salvas.'); router();
  };
  $('#conn').onclick = async () => { try { CFG.googleClientId = $('#gcid').value.trim(); CFG.googleConta = $('#gconta').value.trim(); await saveCfg(); await Drive.connect(); toast('Conectado ao Google.'); } catch (e) { alert(e.message); } };
  $('#bkNow').onclick = async () => { try { CFG.backupFolder = $('#bkp').value.trim(); await saveCfg(); await Drive.backup(false); } catch (e) { alert(e.message); } };
  $('#exp').onclick = async () => {
    const blob = new Blob([JSON.stringify(await exportData(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `macseg-campo-backup-${today()}.json`; a.click();
  };
  $('#imp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== 'macseg-campo') throw new Error('Arquivo não reconhecido.');
      if (!confirm(`Importar ${d.certs.length} certificados, ${d.clientes.length} clientes e ${d.padroes.length} padrões? Registros com o mesmo ID serão substituídos.`)) return;
      for (const x of d.clientes) await DB.put('clientes', x);
      for (const x of d.padroes) await DB.put('padroes', x);
      for (const x of (d.servicos || [])) await DB.put('servicos', x);
      for (const x of d.certs) await DB.put('certs', x);
      if (d.cfg) { const keepSeq = CFG.seq.ano === d.cfg.seq?.ano ? Math.max(CFG.seq.prox, d.cfg.seq.prox) : CFG.seq.prox; CFG = Object.assign(CFG, d.cfg); CFG.seq.prox = keepSeq; await saveCfg(); }
      toast('Dados importados.'); router();
    } catch (err) { alert('Falha na importação: ' + err.message); }
  };
}

/* ======================= Início ======================= */
(async function init() {
  updateNet();
  await loadCfg();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
  await router();
  setTimeout(() => Drive.syncPending(true), 3000);
})();
