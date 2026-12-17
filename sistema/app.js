/* Telas do sistema LAMIT. Os dados vem de window.Dados (dados.js). */
{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const D = window.Dados;

let EU = null, P = null, MEMBROS = [], logado = false, recuperando = false, relogio = null;

/* ---------- formatos ---------- */
const TIPOS = { evento: 'Evento', capacitacao: 'Capacitação', hackathon: 'Hackathon', reuniao: 'Reunião', postagem: 'Postagem' };
const STATUS = { a_fazer: 'A fazer', fazendo: 'Fazendo', feito: 'Feito' };
const dirNome = d => d == null ? 'Geral' : DIRETORIAS[d];
const nomeDe = id => MEMBROS.find(m => m.id === id)?.nome || '—';
const primeiro = n => String(n || '').replace(/^(Prof\.ª|Prof\.|Dra?\.)\s+/, '').split(' ')[0];
const iniciais = n => String(n || '?').replace(/^(Prof\.ª|Prof\.|Dra?\.)\s+/, '').split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase();
const reais = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const hojeISO = () => new Date().toLocaleDateString('sv');
const dataCurta = d => new Date(d.length === 10 ? d + 'T12:00' : d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
const hora = d => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const paraInput = d => { if (!d) return ''; const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
function centavos(txt) {
  const s = String(txt).replace(/[R$\s]/g, '');
  const n = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const v = Math.round(parseFloat(n) * 100);
  return Number.isFinite(v) ? v : NaN;
}
const cargoDe = m => {
  const v = m.vinculo;
  if (!v) return 'Sem vínculo';
  const c = CARGOS[v.cargo];
  return v.cargo === 'diretor' ? `${c} de ${DIRETORIAS[v.diretoria_id] || '—'}` : v.cargo === 'ligante' ? `${c} · ${DIRETORIAS[v.diretoria_id] || '—'}` : c;
};

/* ---------- quem pode o que (o banco confere de novo; aqui so escondemos botoes) ---------- */
function permissoes(eu) {
  const v = eu.vinculo || {}, c = v.cargo, d = v.diretoria_id ?? null;
  const presidencia = ['presidente', 'vice', 'orientador'].includes(c);
  const diretor = ['diretor', 'presidente', 'vice'].includes(c);
  const editar = x => presidencia || (diretor && (x ?? 4) === d);
  return {
    c, d, presidencia, diretor, editar,
    vejoTudo: !!c && c !== 'ligante',
    ve: x => x.diretoria_id == null || (!!c && c !== 'ligante') || x.diretoria_id === d,
    // postagens: so a presidencia e a Comunicacao veem (o banco faz a mesma regra)
    vePostagens: presidencia || d === 3,
    veEvento: x => (x.diretoria_id == null || (!!c && c !== 'ligante') || x.diretoria_id === d) && (x.tipo !== 'postagem' || presidencia || d === 3),
    criaEm: [null, 1, 2, 3, 4, 5].filter(editar),
    financas: d === 2,
    vice: c === 'vice',
    confirma: d === 2 && (c === 'vice' || !!v.pode_confirmar),
    convida: presidencia || d === 1,
    cargosConvite: presidencia ? Object.keys(CARGOS) : ['ligante'],
    mexeVinculos: presidencia
  };
}

/* ---------- avisos e janelas ---------- */
let toastT;
function aviso(msg, ruim) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast mostra' + (ruim ? ' ruim' : '');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.className = 'toast', 3200);
}

// abre a janela com um formulario; "salvar" recebe os campos e pode dar erro (mostrado na propria janela)
function janela(titulo, corpo, salvar, rotulo = 'Salvar') {
  const dlg = $('#janela'), f = $('#janela-form'), err = $('.erro', f);
  $('#janela-titulo').textContent = titulo;
  $('#janela-corpo').innerHTML = corpo;
  $('#janela-ok').textContent = rotulo;
  $('#janela-ok').hidden = !salvar;
  $('#janela-cancelar').textContent = salvar ? 'Cancelar' : 'Fechar';
  err.textContent = '';
  f.onsubmit = async ev => {
    ev.preventDefault();
    const b = $('#janela-ok');
    b.disabled = true;
    try {
      await salvar(Object.fromEntries(new FormData(f)), f);
      dlg.close();
    } catch (e) { err.textContent = e.message; }
    b.disabled = false;
  };
  $('#janela-cancelar').onclick = () => dlg.close();
  dlg.showModal();
  if (salvar) $('input,select,textarea', f)?.focus();
}

// Coruja de "carregando": so quando a tela esta vazia (trocando de aba), e so se a espera
// passar de 0,3 s, para nao piscar quando e rapido.
// No computador, as duas corujas (troca de aba e troca de filtro) ficam no mesmo ponto:
// no meio do espaco entre a altura dos filtros e o fim da tela.
const ALTURA_FILTROS = 163;                         // do fim da barra de cima ate o fim dos filtros
function alturaCoruja() {
  document.documentElement.style.setProperty('--topo-coruja', Math.round($('.barra').getBoundingClientRect().bottom + ALTURA_FILTROS) + 'px');
}

// A coruja so aparece se a espera passar de 0,6 s; e, quando aparece, fica pelo menos 0,8 s,
// para nao dar aquela piscada que parece defeito.
const CORUJA_DEPOIS = 600, CORUJA_MINIMO = 800;
const pausa = ms => new Promise(r => setTimeout(r, ms));
const faltaCoruja = desde => desde ? Math.max(0, CORUJA_MINIMO - (performance.now() - desde)) : 0;

let vezEspera = 0;
async function comEspera(fn) {
  const vez = ++vezEspera;
  let desde = 0;
  const t = setTimeout(() => { if ($('#carregando').hidden) { alturaCoruja(); $('#esperando').hidden = false; desde = performance.now(); } }, CORUJA_DEPOIS);
  try { return await fn(); }
  finally {
    clearTimeout(t);
    await pausa(faltaCoruja(desde));              // a tela nova continua invisivel enquanto isso
    if (vez === vezEspera) $('#esperando').hidden = true;   // so a espera mais nova tira a coruja
  }
}

// Troca de filtro ou de visao dentro da mesma aba: reage na hora (o botao muda de cor e os
// blocos somem); o titulo e os filtros ficam, e a coruja ocupa o espaco ate os novos blocos chegarem.
async function trocarVisao(botao, aplicar) {
  if (botao.getAttribute('aria-pressed') === 'true') return;            // ja esta nesse
  $$('[aria-pressed]', botao.parentElement).forEach(b => b.setAttribute('aria-pressed', b === botao));
  const corujaLocal = () => `<div class="espera-local">${$('#esperando').innerHTML}</div>`;
  const corpo = $('#conteudo .corpo-tela');
  if (corpo) { corpo.innerHTML = corujaLocal(); alturaCoruja(); }
  let desde = 0;
  const t = setTimeout(() => { const el = $('#conteudo .espera-local'); if (el) { el.classList.add('visivel'); desde = performance.now(); } }, CORUJA_DEPOIS);
  aplicar();
  await desenhar();
  clearTimeout(t);
  // os blocos chegaram, mas a coruja apareceu ha pouco: ela fica por cima mais um instante
  const falta = faltaCoruja(desde), novo = $('#conteudo .corpo-tela');
  if (!falta || !novo) return;
  const blocos = [...novo.children];
  blocos.forEach(b => b.style.visibility = 'hidden');
  novo.insertAdjacentHTML('afterbegin', corujaLocal());
  const el = novo.firstElementChild;
  el.classList.add('visivel', 'ja');
  if (innerWidth <= 700) blocos.forEach(b => b.style.display = 'none');   // no celular a coruja ocupa o lugar deles
  await pausa(falta);
  el.remove();
  blocos.forEach(b => { b.style.visibility = ''; b.style.display = ''; });
}

async function acao(botao, fn, ok) {
  if (botao) botao.disabled = true;
  try { await fn(); if (ok) aviso(ok); await desenhar(); }
  catch (e) { aviso(e.message, true); if (botao) botao.disabled = false; }
}

/* ---------- rotas ---------- */
const TELAS_ACESSO = ['entrar', 'cadastro', 'esqueci', 'nova-senha', 'aviso'];
const ABAS = [
  { id: 'agenda', nome: 'Agenda', ic: '<path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/>' },
  { id: 'tarefas', nome: 'Tarefas', ic: '<path d="M9 11l2 2 4-4M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/>' },
  { id: 'financas', nome: 'Finanças', ic: '<path d="M4 7h16v12H4zM4 7l2-3h12l2 3M16 13h2"/>', mostra: () => P.financas || P.c === 'presidente' || P.c === 'orientador' || P.vice },
  { id: 'membros', nome: 'Membros', ic: '<path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14c2 .7 3 2.8 3 6"/>' },
  { id: 'perfil', nome: 'Perfil', ic: '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>' }
];
const rota = () => location.hash.slice(1);

function mostrarAcesso(tela) {
  telaAtual = null;
  $('#app').hidden = true;
  $('#acesso').hidden = false;
  $$('[data-tela]').forEach(f => f.hidden = f.dataset.tela !== tela);
  $$('.erro', $('#acesso')).forEach(e => e.textContent = '');
  const f = $(`[data-tela="${tela}"]`);
  $('input', f)?.focus({ preventScroll: true });
}

function telaAviso(titulo, texto) {
  $('#aviso').innerHTML = `<h1>${esc(titulo)}</h1><p class="sub">${esc(texto)}</p><a class="btn primario" href="#entrar">Voltar para entrar</a>`;
  mostrarAcesso('aviso');
}

let vezDesenho = 0, vezPronta = 0;                 // numera cada desenho, para respostas atrasadas nao valerem
async function desenhar() {
  const vez = ++vezDesenho;
  let r = rota();
  if (recuperando) { if (r !== 'nova-senha') history.replaceState(null, '', '#nova-senha'); mostrarAcesso('nova-senha'); return; }
  if (!logado) {
    if (!TELAS_ACESSO.includes(r) || r === 'nova-senha' || r === 'aviso') { r = 'entrar'; history.replaceState(null, '', '#entrar'); }
    mostrarAcesso(r);
    return;
  }
  const abas = ABAS.filter(a => !a.mostra || a.mostra());
  if (!abas.some(a => a.id === r)) { r = 'agenda'; history.replaceState(null, '', '#agenda'); }
  $('#acesso').hidden = true;
  $('#app').hidden = false;
  $('#abas').innerHTML = abas.map(a => `<a href="#${a.id}"${a.id === r ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${a.ic}</svg><span>${a.nome}</span></a>`).join('');
  $('#quem-nome').innerHTML = `<b>${esc(primeiro(EU.nome))}</b><small>${esc(cargoDe(EU))}</small>`;
  clearTimeout(relogio);
  const c = $('#conteudo');
  // trocou de aba: a tela antiga some de leve enquanto a nova carrega, e a nova entra deslizando
  const trocou = r !== telaAtual;
  telaAtual = r;
  if (trocou) c.classList.add('saindo');
  try { await (trocou ? comEspera(() => TELAS[r](c)) : TELAS[r](c)); }
  catch (e) { c.innerHTML = `<div class="vazio"><h2>Não deu para carregar</h2><p>${esc(e.message)}</p><button class="btn primario" type="button" id="denovo">Tentar de novo</button></div>`; $('#denovo').onclick = desenhar; }
  // com internet lenta, a resposta de uma aba antiga pode chegar depois da nova e desenhar por cima:
  // se a mais nova ja terminou, desenha de novo a tela certa
  if (vez !== vezDesenho) { if (vezPronta === vezDesenho) desenhar(); return; }
  vezPronta = vez;
  if (trocou && telaAtual === r) {
    scrollTo(0, 0);
    c.classList.remove('saindo', 'entra');
    void c.offsetWidth;            // reinicia a animacao
    c.classList.add('entra');
  }
}
let telaAtual = null;

/* ======================================================================= AGENDA */
let filtroTipo = '', modoAgenda = 'lista', mesCal = null, porDiaAtual = {};
const diaDe = d => new Date(d).toLocaleDateString('sv');            // AAAA-MM-DD no fuso local
const TIPOS_DE = () => Object.entries(TIPOS).filter(([k]) => k !== 'postagem' || P.vePostagens);

function cartaoEvento(e) {
  const minha = e.presencas?.find(r => r.perfil_id === EU.id)?.resposta;
  const vao = (e.presencas || []).filter(r => r.resposta === 'vou');
  const quando = new Date(e.inicio);
  const fim = e.fim ? (new Date(e.fim).toDateString() === quando.toDateString() ? ' – ' + hora(e.fim) : ' até ' + dataCurta(e.fim)) : '';
  return `<article class="evento t-${e.tipo}" data-ver="${e.id}">
    <div class="data"><b>${quando.getDate()}</b><span>${quando.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span></div>
    <div class="info">
      <p class="chips"><span class="chip tipo">${TIPOS[e.tipo]}</span><span class="chip">${esc(dirNome(e.diretoria_id))}</span>${e.tipo !== 'postagem' ? `<span class="chip ${e.papel}">${e.papel === 'organizacao' ? 'Nós organizamos' : 'Somos convidados'}</span>` : ''}</p>
      <h3><button type="button" class="titulo-ev" data-ver="${e.id}">${esc(e.titulo)}</button></h3>
      <p class="meta">${hora(e.inicio)}${fim}${e.local ? ' · ' + esc(e.local) : ''}${e.apresentador_id ? ' · Apresenta: <b>' + esc(nomeDe(e.apresentador_id)) + '</b>' : ''}</p>
      ${e.descricao ? `<p class="desc">${esc(e.descricao)}</p>` : ''}
      <div class="rodape">
        ${e.pede_presenca ? `<div class="rsvp" role="group" aria-label="Sua presença">
          <button type="button" class="${minha === 'vou' ? 'sim' : ''}" data-rsvp="${e.id}" data-r="vou" aria-pressed="${minha === 'vou'}">Vou</button>
          <button type="button" class="${minha === 'nao_vou' ? 'nao' : ''}" data-rsvp="${e.id}" data-r="nao_vou" aria-pressed="${minha === 'nao_vou'}">Não vou</button>
        </div>
        <details class="quem-vai"><summary>${vao.length} ${vao.length === 1 ? 'confirmado' : 'confirmados'}</summary><p>${vao.map(r => esc(nomeDe(r.perfil_id))).join(', ') || 'Ninguém ainda.'}</p></details>` : ''}
        ${P.editar(e.diretoria_id) ? `<span class="gestao"><button type="button" class="btn fantasma pequeno" data-editar="${e.id}">Editar</button><button type="button" class="btn fantasma pequeno perigo" data-apagar="${e.id}">Apagar</button></span>` : ''}
      </div>
    </div>
  </article>`;
}

// calendario do mes: cada dia mostra os eventos daquele dia; clicar mostra a lista embaixo
function calendario(eventos) {
  const hoje = new Date();
  mesCal ||= new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const ano = mesCal.getFullYear(), mes = mesCal.getMonth();
  const inicio = new Date(ano, mes, 1 - new Date(ano, mes, 1).getDay());   // domingo antes do dia 1
  const porDia = {};
  eventos.forEach(e => {
    const a = new Date(e.inicio), b = e.fim ? new Date(e.fim) : a;
    for (const d = new Date(a.getFullYear(), a.getMonth(), a.getDate()); d <= b; d.setDate(d.getDate() + 1)) (porDia[diaDe(d)] ||= []).push(e);
  });
  const semanas = Math.ceil((new Date(ano, mes + 1, 0).getDate() + new Date(ano, mes, 1).getDay()) / 7);
  const dias = Array.from({ length: semanas * 7 }, (_, i) => new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i));
  const chaveHoje = diaDe(hoje);
  let titulo = mesCal.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  titulo = titulo[0].toUpperCase() + titulo.slice(1);
  porDiaAtual = porDia;
  return `<div class="painel calendario">
      <div class="cal-topo">
        <button type="button" class="btn fantasma pequeno" id="mes-ant" aria-label="Mês anterior">‹</button>
        <h2>${esc(titulo)}</h2>
        <button type="button" class="btn fantasma pequeno" id="mes-prox" aria-label="Próximo mês">›</button>
      </div>
      <div class="cal-grade" id="cal-grade">
        ${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map(d => `<span class="cal-sem">${d}</span>`).join('')}
        ${dias.map(d => {
          const k = diaDe(d), l = porDia[k] || [];
          return `<button type="button" class="dia${d.getMonth() !== mes ? ' fora' : ''}${k === chaveHoje ? ' hoje' : ''}" data-dia="${k}" aria-label="${d.getDate()}${l.length ? ', ' + l.length + (l.length === 1 ? ' evento' : ' eventos') : ''}" aria-haspopup="dialog">
            <span class="num">${d.getDate()}</span>
            ${l.slice(0, 3).map(e => `<span class="item t-${e.tipo}">${esc(e.titulo)}</span>`).join('')}${l.length > 3 ? `<span class="mais">+${l.length - 3}</span>` : ''}
          </button>`;
        }).join('')}
        <div class="cal-pop" id="cal-pop" role="dialog" aria-label="Eventos do dia" hidden></div>
      </div>
      ${inicio < new Date(Date.now() - DIAS_PASSADOS * 864e5) ? `<p class="cal-nota">Eventos de antes de ${new Date(Date.now() - DIAS_PASSADOS * 864e5).toLocaleDateString('pt-BR')} não aparecem aqui.</p>` : ''}
    </div>`;
}

// balao com os eventos do dia, aberto em cima do dia clicado
function abrirDia(botao) {
  const grade = $('#cal-grade'), pop = $('#cal-pop'), k = botao.dataset.dia, l = porDiaAtual[k] || [];
  $$('.dia.sel', grade).forEach(d => d.classList.remove('sel'));
  botao.classList.add('sel');
  let nome = new Date(k + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  nome = nome[0].toUpperCase() + nome.slice(1);
  const lista = `${l.map(e => `<button type="button" class="pop-ev t-${e.tipo}" data-ver="${e.id}">
      <span class="chip tipo">${TIPOS[e.tipo]}</span>
      <b>${esc(e.titulo)}</b>
      <small>${hora(e.inicio)}${e.local ? ' · ' + esc(e.local.replace(/^https?:\/\//, '')) : ''}</small>
    </button>`).join('') || '<p class="pop-vazio">Nada marcado neste dia.</p>'}
    ${P.criaEm.length ? `<button type="button" class="btn fantasma pequeno" data-novo-dia="${k}">+ Novo neste dia</button>` : ''}`;
  const ligar = caixa => {
    $$('[data-ver]', caixa).forEach(b => b.onclick = () => detalhesEvento(+b.dataset.ver));
    $('[data-novo-dia]', caixa)?.addEventListener('click', () => { fecharDia(); if ($('#janela').open) $('#janela').close(); formEvento({ inicio: new Date(k + 'T19:00').toISOString() }); });
  };
  // no celular, os eventos do dia abrem no meio da tela, numa janela que rola
  if (matchMedia('(max-width:700px)').matches) {
    janela(nome, `<div class="dia-lista">${lista}</div>`, null);
    ligar($('#janela-corpo'));
    $$('.dia.sel', grade).forEach(d => d.classList.remove('sel'));
    return;
  }
  pop.innerHTML = `<div class="pop-topo"><b>${esc(nome)}</b><button type="button" class="pop-fechar" aria-label="Fechar">×</button></div>${lista}`;
  pop.hidden = false;
  // posiciona logo abaixo do dia (ou acima, se nao couber), sem sair da grade
  const gw = grade.clientWidth, pw = Math.min(320, gw);
  pop.style.width = pw + 'px';
  const x = Math.max(0, Math.min(botao.offsetLeft + botao.offsetWidth / 2 - pw / 2, gw - pw));
  let y = botao.offsetTop + botao.offsetHeight + 6;
  if (y + pop.offsetHeight > grade.clientHeight && botao.offsetTop - pop.offsetHeight - 6 > 0) y = botao.offsetTop - pop.offsetHeight - 6;
  pop.style.left = x + 'px';
  pop.style.top = y + 'px';
  $('.pop-fechar', pop).onclick = fecharDia;
  ligar(pop);
  $('.pop-fechar', pop).focus({ preventScroll: true });
  pop.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function fecharDia() {
  const pop = $('#cal-pop');
  if (!pop || pop.hidden) return;
  pop.hidden = true;
  $$('.dia.sel').forEach(d => { d.classList.remove('sel'); });
}
document.addEventListener('click', ev => { if (!ev.target.closest('#cal-pop, .dia')) fecharDia(); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') fecharDia(); });

// detalhes do evento: descricao, link, quem apresenta e presenca
let eventosAtuais = [];
function detalhesEvento(id) {
  const e = eventosAtuais.find(x => x.id === id);
  if (!e) return;
  fecharDia();
  const minha = e.presencas?.find(r => r.perfil_id === EU.id)?.resposta;
  const vao = (e.presencas || []).filter(r => r.resposta === 'vou'), naoVao = (e.presencas || []).filter(r => r.resposta === 'nao_vou');
  const a = new Date(e.inicio);
  let quando = a.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + hora(e.inicio);
  if (e.fim) quando += new Date(e.fim).toDateString() === a.toDateString() ? ' às ' + hora(e.fim) : ' até ' + new Date(e.fim).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }) + ', ' + hora(e.fim);
  const link = /^https?:\/\/\S+$/i.test(e.local || '');
  janela(e.titulo, `
    <p class="chips"><span class="chip tipo">${TIPOS[e.tipo]}</span><span class="chip">${esc(dirNome(e.diretoria_id))}</span>${e.tipo !== 'postagem' ? `<span class="chip ${e.papel}">${e.papel === 'organizacao' ? 'Nós organizamos' : 'Somos convidados'}</span>` : ''}</p>
    <dl class="ficha">
      <dt>Quando</dt><dd>${esc(quando[0].toUpperCase() + quando.slice(1))}</dd>
      ${e.local ? `<dt>${link ? 'Link' : 'Onde'}</dt><dd>${link ? `<a class="btn secundario pequeno" href="${esc(e.local)}" target="_blank" rel="noopener">Entrar na reunião ↗</a><small class="link-txt">${esc(e.local)}</small>` : esc(e.local)}</dd>` : ''}
      ${e.apresentador_id ? `<dt>Apresenta</dt><dd>${esc(nomeDe(e.apresentador_id))}</dd>` : ''}
    </dl>
    <p class="sobre">${e.descricao ? esc(e.descricao) : 'Sem descrição.'}</p>
    ${e.pede_presenca ? `<div class="presenca-det">
      <b>Sua presença</b>
      <div class="rsvp" role="group" aria-label="Sua presença">
        <button type="button" class="${minha === 'vou' ? 'sim' : ''}" data-r="vou" aria-pressed="${minha === 'vou'}">Vou</button>
        <button type="button" class="${minha === 'nao_vou' ? 'nao' : ''}" data-r="nao_vou" aria-pressed="${minha === 'nao_vou'}">Não vou</button>
      </div>
      <p><b>${vao.length}</b> ${vao.length === 1 ? 'vai' : 'vão'}${vao.length ? ': ' + vao.map(r => esc(nomeDe(r.perfil_id))).join(', ') : ''}</p>
      ${naoVao.length ? `<p><b>${naoVao.length}</b> não ${naoVao.length === 1 ? 'vai' : 'vão'}: ${naoVao.map(r => esc(nomeDe(r.perfil_id))).join(', ')}</p>` : ''}
    </div>` : ''}
    ${P.editar(e.diretoria_id) ? '<button type="button" class="btn fantasma pequeno" id="det-editar">Editar evento</button>' : ''}`, null);
  $$('.presenca-det [data-r]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try {
      await D.responder(e.id, EU.id, minha === b.dataset.r ? null : b.dataset.r);
      eventosAtuais = (await D.eventos()).filter(P.veEvento);
      detalhesEvento(e.id);
      if (rota() === 'agenda' && modoAgenda === 'lista') desenhar();
    } catch (err) { aviso(err.message, true); b.disabled = false; }
  });
  $('#det-editar')?.addEventListener('click', () => { $('#janela').close(); formEvento(e); });
}

async function telaAgenda(c, jaTenho = false) {
  const eventos = jaTenho ? eventosAtuais : (await D.eventos()).filter(P.veEvento);
  eventosAtuais = eventos;
  const filtrados = eventos.filter(e => !filtroTipo || e.tipo === filtroTipo);
  const ontem = Date.now() - 864e5;

  let corpo;
  if (modoAgenda === 'calendario') corpo = calendario(filtrados);
  else {
    const porMes = {};
    filtrados.filter(e => new Date(e.fim || e.inicio) >= ontem).forEach(e => {
      let m = new Date(e.inicio).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); m = m[0].toUpperCase() + m.slice(1);
      (porMes[m] ||= []).push(e);
    });
    corpo = Object.entries(porMes).map(([m, l]) => `<h2 class="mes">${esc(m)}</h2><div class="eventos">${l.map(cartaoEvento).join('')}</div>`).join('') || '<div class="vazio"><p>Nada marcado por enquanto.</p></div>';
  }

  c.innerHTML = `<div class="topo"><div><h1>Agenda</h1><p class="sub">Eventos, capacitações, hackathons e reuniões da liga.</p></div>
      <div class="topo-acoes">
        <div class="alternar" role="group" aria-label="Ver como">
          <button type="button" data-modo="lista" aria-pressed="${modoAgenda === 'lista'}">Lista</button>
          <button type="button" data-modo="calendario" aria-pressed="${modoAgenda === 'calendario'}">Calendário</button>
        </div>
        ${P.criaEm.length ? '<button class="btn novo" type="button" id="novo">+ Novo</button>' : ''}
      </div></div>
    <div class="filtros" role="group" aria-label="Filtrar por tipo">${[['', 'Tudo'], ...TIPOS_DE()].map(([k, v]) => `<button type="button" data-tipo="${k}" aria-pressed="${filtroTipo === k}">${v}</button>`).join('')}</div>
    <div class="corpo-tela">${corpo}</div>`;

  $$('[data-modo]', c).forEach(b => b.onclick = () => trocarVisao(b, () => modoAgenda = b.dataset.modo));
  ajustarFiltros(c, 'agenda');
  $$('[data-tipo]', c).forEach(b => b.onclick = () => trocarVisao(b, () => filtroTipo = b.dataset.tipo));
  $$('[data-dia]', c).forEach(b => b.onclick = () => {
    const d = new Date(b.dataset.dia + 'T12:00');
    if (d.getMonth() !== mesCal.getMonth()) { mesCal = new Date(d.getFullYear(), d.getMonth(), 1); telaAgenda(c, true).then(() => abrirDia($(`[data-dia="${b.dataset.dia}"]`))); return; }
    if (b.classList.contains('sel')) fecharDia(); else abrirDia(b);
  });
  // clicar no cartao (fora dos botoes) abre os detalhes
  $$('.evento[data-ver]', c).forEach(a => a.onclick = ev => {
    if (ev.target.closest('button:not(.titulo-ev), a, summary, details')) return;
    detalhesEvento(+a.dataset.ver);
  });
  // trocar de mes usa os eventos que ja estao aqui: e instantaneo, sem esperar a internet
  $('#mes-ant', c)?.addEventListener('click', () => { mesCal = new Date(mesCal.getFullYear(), mesCal.getMonth() - 1, 1); telaAgenda(c, true); });
  $('#mes-prox', c)?.addEventListener('click', () => { mesCal = new Date(mesCal.getFullYear(), mesCal.getMonth() + 1, 1); telaAgenda(c, true); });
  $$('[data-rsvp]', c).forEach(b => b.onclick = () => {
    const id = +b.dataset.rsvp, ev = eventos.find(e => e.id === id);
    const ja = ev.presencas?.find(r => r.perfil_id === EU.id)?.resposta;
    acao(b, () => D.responder(id, EU.id, ja === b.dataset.r ? null : b.dataset.r));
  });
  $$('[data-editar]', c).forEach(b => b.onclick = () => formEvento(eventos.find(e => e.id === +b.dataset.editar)));
  $$('[data-apagar]', c).forEach(b => b.onclick = () => {
    const e = eventos.find(x => x.id === +b.dataset.apagar);
    janela('Apagar evento?', `<p>“${esc(e.titulo)}” e as respostas de presença serão apagados.</p>`, () => D.apagarEvento(e.id).then(() => { aviso('Evento apagado'); desenhar(); }), 'Apagar');
  });
  $('#novo', c)?.addEventListener('click', () => formEvento());
}

const opcoesDir = (sel, lista = P.criaEm) => lista.map(d => `<option value="${d ?? ''}"${(sel ?? null) === d ? ' selected' : ''}>${d == null ? 'Geral (liga toda)' : DIRETORIAS[d]}</option>`).join('');
const opcoesMembros = (sel, vazio) => `<option value="">${vazio}</option>` + MEMBROS.filter(m => m.vinculo?.ativo).map(m => `<option value="${m.id}"${m.id === sel ? ' selected' : ''}>${esc(m.nome)}</option>`).join('');

function formEvento(e = {}) {
  const dirs = e.id && !P.criaEm.includes(e.diretoria_id ?? null) ? [...P.criaEm, e.diretoria_id] : P.criaEm;
  janela(e.id ? 'Editar evento' : 'Novo evento', `
    <label>Título <input name="titulo" required minlength="2" maxlength="150" value="${esc(e.titulo)}"></label>
    <div class="duas">
      <label>Tipo <select name="tipo">${TIPOS_DE().map(([k, v]) => `<option value="${k}"${e.tipo === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
      <label>Diretoria <select name="diretoria_id">${opcoesDir(e.diretoria_id ?? (P.d && P.criaEm.includes(P.d) ? P.d : P.criaEm[0]), dirs)}</select></label>
    </div>
    <div class="duas">
      <label>Começa <input name="inicio" type="datetime-local" required value="${paraInput(e.inicio)}"></label>
      <label>Termina <input name="fim" type="datetime-local" value="${paraInput(e.fim)}"></label>
    </div>
    <label>Local <input name="local" maxlength="150" value="${esc(e.local)}" placeholder="Sala, endereço ou link"></label>
    <label>Descrição <textarea name="descricao" rows="3">${esc(e.descricao)}</textarea></label>
    <div class="duas">
      <label>A liga vai como <select name="papel"><option value="organizacao">Organização</option><option value="convidado"${e.papel === 'convidado' ? ' selected' : ''}>Convidada</option></select></label>
      <label>Quem apresenta <select name="apresentador_id">${opcoesMembros(e.apresentador_id, 'Ninguém')}</select></label>
    </div>
    <label class="check"><input type="checkbox" name="pede_presenca"${e.pede_presenca !== false ? ' checked' : ''}> Pedir confirmação de presença</label>`,
  async v => {
    const fim = v.fim ? new Date(v.fim).toISOString() : null, inicio = new Date(v.inicio).toISOString();
    if (fim && fim < inicio) throw new Error('O fim precisa ser depois do começo.');
    await D.salvarEvento({ ...(e.id ? { id: e.id } : {}), titulo: v.titulo.trim(), tipo: v.tipo, diretoria_id: v.diretoria_id ? +v.diretoria_id : null, inicio, fim, local: v.local.trim() || null, descricao: v.descricao.trim() || null, papel: v.papel, apresentador_id: v.apresentador_id || null, pede_presenca: !!v.pede_presenca });
    aviso(e.id ? 'Evento atualizado' : 'Evento criado');
    desenhar();
  });
}

/* ======================================================================= TAREFAS */
let filtroTarefas = 'tudo';
async function telaTarefas(c) {
  const todas = (await D.tarefas()).filter(P.ve);
  const dirsVisiveis = [...new Set(todas.map(t => t.diretoria_id ?? null))].sort((a, b) => (a ?? 0) - (b ?? 0));
  const lista = todas.filter(t => filtroTarefas === 'tudo' ? true : filtroTarefas === 'minhas' ? t.responsavel_id === EU.id : filtroTarefas === 'livres' ? !t.responsavel_id : String(t.diretoria_id ?? 'geral') === filtroTarefas);
  const hoje = hojeISO();

  const podePegar = t => !t.responsavel_id && (P.editar(t.diretoria_id) || ((t.diretoria_id == null || t.diretoria_id === P.d) && (!t.so_diretores || P.diretor)));
  const mexe = t => P.editar(t.diretoria_id) || t.responsavel_id === EU.id;
  const cartao = t => {
    const atrasada = t.prazo && t.prazo < hoje && t.status !== 'feito';
    const i = Object.keys(STATUS).indexOf(t.status);
    return `<article class="tarefa${t.responsavel_id === EU.id ? ' minha' : ''}">
      <p class="chips"><span class="chip">${esc(dirNome(t.diretoria_id))}</span>${t.so_diretores ? '<span class="chip ouro">Só diretores</span>' : ''}${t.prazo ? `<span class="chip${atrasada ? ' atraso' : ''}">${atrasada ? 'Atrasada · ' : ''}${dataCurta(t.prazo)}</span>` : ''}</p>
      <h3>${esc(t.titulo)}</h3>
      ${t.descricao ? `<p class="desc">${esc(t.descricao)}</p>` : ''}
      <p class="resp">${t.responsavel_id ? `<span class="av">${esc(iniciais(nomeDe(t.responsavel_id)))}</span>${esc(t.responsavel_id === EU.id ? 'Você' : nomeDe(t.responsavel_id))}` : '<span class="livre">Livre</span>'}</p>
      <div class="rodape">
        ${podePegar(t) ? `<button type="button" class="btn primario pequeno" data-pegar="${t.id}">Pegar</button>` : ''}
        ${mexe(t) && t.responsavel_id && i > 0 ? `<button type="button" class="btn fantasma pequeno" data-mover="${t.id}" data-para="${Object.keys(STATUS)[i - 1]}" aria-label="Voltar para ${STATUS[Object.keys(STATUS)[i - 1]]}">←</button>` : ''}
        ${mexe(t) && t.responsavel_id && i < 2 ? `<button type="button" class="btn secundario pequeno" data-mover="${t.id}" data-para="${Object.keys(STATUS)[i + 1]}">${i === 0 ? 'Começar' : 'Concluir'}</button>` : ''}
        ${t.responsavel_id === EU.id && t.status !== 'feito' && !P.editar(t.diretoria_id) ? `<button type="button" class="btn fantasma pequeno" data-largar="${t.id}">Largar</button>` : ''}
        ${P.editar(t.diretoria_id) ? `<button type="button" class="btn fantasma pequeno" data-editar="${t.id}">Editar</button>` : ''}
      </div>
    </article>`;
  };

  c.innerHTML = `<div class="topo"><div><h1>Tarefas</h1><p class="sub">Pegue uma tarefa livre ou acompanhe as suas.</p></div>
      ${P.criaEm.length ? '<button class="btn novo" type="button" id="nova">+ Nova tarefa</button>' : ''}</div>
    <div class="filtros" role="group" aria-label="Filtrar tarefas">${[['tudo', 'Todas'], ['minhas', 'Minhas'], ['livres', 'Livres'], ...dirsVisiveis.map(d => [String(d ?? 'geral'), dirNome(d)])].map(([k, v]) => `<button type="button" data-f="${k}" aria-pressed="${filtroTarefas === k}">${esc(v)}</button>`).join('')}</div>
    <div class="corpo-tela"><div class="quadro">${Object.entries(STATUS).map(([k, v]) => { const l = lista.filter(t => t.status === k); return `<section class="coluna c-${k}"><h2>${v} <span>${l.length}</span></h2>${l.map(cartao).join('') || '<p class="nada">Nenhuma</p>'}</section>`; }).join('')}</div></div>`;

  ajustarFiltros(c, 'tarefas');
  $$('[data-f]', c).forEach(b => b.onclick = () => trocarVisao(b, () => filtroTarefas = b.dataset.f));
  $$('[data-pegar]', c).forEach(b => b.onclick = () => acao(b, () => D.salvarTarefa({ id: +b.dataset.pegar, responsavel_id: EU.id }), 'A tarefa é sua!'));
  // largar: primeiro volta o status (so quem esta com a tarefa pode), depois solta
  $$('[data-largar]', c).forEach(b => b.onclick = () => acao(b, async () => {
    const t = todas.find(x => x.id === +b.dataset.largar);
    if (t.status !== 'a_fazer') await D.salvarTarefa({ id: t.id, status: 'a_fazer' });
    await D.salvarTarefa({ id: t.id, responsavel_id: null });
  }, 'Tarefa liberada'));
  $$('[data-mover]', c).forEach(b => b.onclick = () => acao(b, () => D.salvarTarefa({ id: +b.dataset.mover, status: b.dataset.para }), b.dataset.para === 'feito' ? 'Concluída!' : null));
  $$('[data-editar]', c).forEach(b => b.onclick = () => formTarefa(todas.find(t => t.id === +b.dataset.editar)));
  $('#nova', c)?.addEventListener('click', () => formTarefa());
}

async function formTarefa(t = {}) {
  const eventos = (await D.eventos()).filter(P.veEvento);
  janela(t.id ? 'Editar tarefa' : 'Nova tarefa', `
    <label>Título <input name="titulo" required minlength="2" maxlength="150" value="${esc(t.titulo)}"></label>
    <label>Detalhes <textarea name="descricao" rows="2">${esc(t.descricao)}</textarea></label>
    <div class="duas">
      <label>Diretoria <select name="diretoria_id">${opcoesDir(t.id ? t.diretoria_id : (P.criaEm.includes(P.d) ? P.d : P.criaEm[0]))}</select></label>
      <label>Prazo <input name="prazo" type="date" value="${esc(t.prazo)}"></label>
    </div>
    <label>Responsável <select name="responsavel_id">${opcoesMembros(t.responsavel_id, 'Ninguém: fica livre para alguém pegar')}</select></label>
    <label>Ligada ao evento <select name="evento_id"><option value="">Nenhum</option>${eventos.map(e => `<option value="${e.id}"${e.id === t.evento_id ? ' selected' : ''}>${esc(e.titulo)}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" name="so_diretores"${t.so_diretores ? ' checked' : ''}> Só diretores podem pegar</label>
    ${t.id ? '<button type="button" class="btn fantasma pequeno perigo" id="apagar-tarefa">Apagar esta tarefa</button>' : ''}`,
  async v => {
    await D.salvarTarefa({ ...(t.id ? { id: t.id } : {}), titulo: v.titulo.trim(), descricao: v.descricao.trim() || null, diretoria_id: v.diretoria_id ? +v.diretoria_id : null, prazo: v.prazo || null, responsavel_id: v.responsavel_id || null, evento_id: v.evento_id ? +v.evento_id : null, so_diretores: !!v.so_diretores });
    aviso(t.id ? 'Tarefa atualizada' : 'Tarefa criada');
    desenhar();
  });
  $('#apagar-tarefa')?.addEventListener('click', async () => {
    try { await D.apagarTarefa(t.id); $('#janela').close(); aviso('Tarefa apagada'); desenhar(); }
    catch (e) { $('#janela .erro').textContent = e.message; }
  });
}

/* ======================================================================= FINANCAS */
async function telaFinancas(c) {
  const precisaPedido = P.c === 'orientador';
  const pedidos = (precisaPedido || P.vice) ? await D.pedidos() : [];
  const meus = pedidos.filter(p => p.solicitante_id === EU.id);
  const liberado = meus.find(p => p.status === 'aprovado' && new Date(p.valido_ate) > new Date());
  const pode = P.financas || P.c === 'presidente' || !!liberado;

  if (!pode) {
    const aberto = meus.find(p => p.status === 'pendente');
    c.innerHTML = `<div class="topo"><div><h1>Finanças</h1><p class="sub">Área restrita. O orientador vê as finanças com autorização do vice, por 7 dias.</p></div></div>
      <div class="painel estreito">
        ${aberto ? `<h2>Pedido enviado</h2><p>Seu pedido está esperando a decisão do vice.</p><p class="citacao">“${esc(aberto.motivo)}”</p>`
        : `<h2>Pedir acesso</h2><form id="pedir"><label>Por que você precisa ver as finanças? <textarea id="motivo" name="motivo" rows="3" required minlength="5" maxlength="300"></textarea></label><button class="btn primario">Enviar pedido ao vice</button></form>`}
        ${meus.length ? `<h3>Seus pedidos</h3><ul class="lista">${meus.map(p => `<li><span class="chip ${p.status}">${{ pendente: 'Pendente', aprovado: 'Aprovado', recusado: 'Recusado' }[p.status]}</span> ${esc(p.motivo)}${p.valido_ate ? ` <small>· até ${dataCurta(p.valido_ate)}</small>` : ''}</li>`).join('')}</ul>` : ''}
      </div>`;
    $('#pedir', c)?.addEventListener('submit', ev => { ev.preventDefault(); acao(ev.submitter, () => D.pedirAcesso($('#motivo').value.trim()), 'Pedido enviado ao vice'); });
    return;
  }

  // a senha precisa ter sido digitada ha pouco (o banco confere a mesma coisa)
  const ate = await D.senhaValidaAte();
  if (ate <= Date.now()) {
    c.innerHTML = `<div class="topo"><div><h1>Finanças</h1></div></div>
      <form class="painel estreito cadeado" id="senha">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3"/></svg>
        <h2>Confirme sua senha</h2>
        <p>Para ver as finanças, digite sua senha de novo. Ela vale por ${MINUTOS_SENHA} minutos.</p>
        <label>Senha <input id="senha-fin" type="password" autocomplete="current-password" required></label>
        <p class="erro" role="alert"></p>
        <button class="btn primario">Abrir finanças</button>
      </form>`;
    $('#senha', c).onsubmit = async ev => {
      ev.preventDefault();
      ev.submitter.disabled = true;
      try { await D.confirmarSenha($('#senha-fin').value); desenhar(); }
      catch (e) { $('.erro', c).textContent = e.message; ev.submitter.disabled = false; }
    };
    $('#senha-fin').focus();
    return;
  }
  relogio = setTimeout(() => { if (rota() === 'financas') desenhar(); }, ate - Date.now() + 500);

  const tr = await D.transacoes();
  const conf = tr.filter(t => t.status === 'confirmada');
  const soma = (l, tipo) => l.filter(t => t.tipo === tipo).reduce((s, t) => s + t.valor_centavos, 0);
  const saldo = soma(conf, 'entrada') - soma(conf, 'saida');
  const mes = hojeISO().slice(0, 7);
  const doMes = conf.filter(t => t.data.startsWith(mes));
  const pend = tr.filter(t => t.status === 'pendente');
  const estornados = new Set(tr.filter(t => t.estorno_de && t.status !== 'recusada').map(t => t.estorno_de));
  const minutos = Math.max(1, Math.round((ate - Date.now()) / 6e4));
  const ST = { pendente: 'A conferir', confirmada: 'Confirmado', recusada: 'Recusado' };

  const linha = t => `<tr class="${t.status}">
      <td>${dataCurta(t.data)}</td>
      <td><b>${esc(t.descricao)}</b><small>${esc(t.categoria)}${t.estorno_de ? ' · estorno' : ''}</small></td>
      <td class="valor ${t.tipo}">${t.tipo === 'saida' ? '−' : '+'} ${reais(t.valor_centavos)}</td>
      <td><span class="chip ${t.status}">${ST[t.status]}</span></td>
      <td><small>Lançou: ${esc(primeiro(nomeDe(t.lancado_por)))}${t.confirmado_por ? '<br>Conferiu: ' + esc(primeiro(nomeDe(t.confirmado_por))) : ''}</small></td>
      <td>${t.status === 'pendente' && P.confirma && t.lancado_por !== EU.id ? `<span class="decidir"><button type="button" class="btn secundario pequeno" data-ok="${t.id}">Confirmar</button><button type="button" class="btn fantasma pequeno perigo" data-nao="${t.id}">Recusar</button></span>`
        : t.status === 'pendente' && t.lancado_por === EU.id ? '<small>Outra pessoa confere</small>'
        : t.status === 'confirmada' && P.financas && !t.estorno_de && !estornados.has(t.id) ? `<button type="button" class="btn fantasma pequeno" data-estorno="${t.id}">Estornar</button>` : ''}</td>
    </tr>`;

  c.innerHTML = `<div class="topo"><div><h1>Finanças</h1><p class="sub">Acesso liberado por mais ${minutos} min. ${P.financas ? 'Todo lançamento precisa ser conferido por outra pessoa.' : 'Você vê tudo, mas só a diretoria de Finanças lança e confere.'}</p></div>
      ${P.financas ? '<button class="btn novo" type="button" id="lancar">+ Lançamento</button>' : ''}</div>
    <div class="numeros">
      <div class="destaque"><span>Saldo em caixa</span><b>${reais(saldo)}</b><small>só lançamentos conferidos</small></div>
      <div><span>Entradas no mês</span><b class="entrada">${reais(soma(doMes, 'entrada'))}</b></div>
      <div><span>Saídas no mês</span><b class="saida">${reais(soma(doMes, 'saida'))}</b></div>
      <div><span>A conferir</span><b>${pend.length}</b><small>${reais(pend.reduce((s, t) => s + (t.tipo === 'saida' ? -1 : 1) * t.valor_centavos, 0))}</small></div>
    </div>
    ${P.vice && pedidos.some(p => p.status === 'pendente') ? `<div class="painel forte alerta"><h2>Pedidos de acesso</h2>${pedidos.filter(p => p.status === 'pendente').map(p => `<div class="pedido"><p><b>${esc(nomeDe(p.solicitante_id))}</b> pediu para ver as finanças: “${esc(p.motivo)}”</p><span><button type="button" class="btn secundario pequeno" data-aprovar="${p.id}">Aprovar por 7 dias</button><button type="button" class="btn fantasma pequeno perigo" data-recusar="${p.id}">Recusar</button></span></div>`).join('')}</div>` : ''}
    <div class="painel forte">
      <h2>Lançamentos</h2>
      <div class="scroll"><table class="tabela">
        <thead><tr><th>Data</th><th>Descrição</th><th>Valor</th><th>Situação</th><th>Quem</th><th></th></tr></thead>
        <tbody>${tr.map(linha).join('') || '<tr><td colspan="6" class="nada">Nenhum lançamento ainda.</td></tr>'}</tbody>
      </table></div>
    </div>`;

  $('#lancar', c)?.addEventListener('click', formLancamento);
  $$('[data-ok]', c).forEach(b => b.onclick = () => acao(b, () => D.decidir(+b.dataset.ok, 'confirmada'), 'Lançamento confirmado'));
  $$('[data-nao]', c).forEach(b => b.onclick = () => acao(b, () => D.decidir(+b.dataset.nao, 'recusada'), 'Lançamento recusado'));
  $$('[data-aprovar]', c).forEach(b => b.onclick = () => acao(b, () => D.decidirPedido(+b.dataset.aprovar, 'aprovado'), 'Acesso liberado por 7 dias'));
  $$('[data-recusar]', c).forEach(b => b.onclick = () => acao(b, () => D.decidirPedido(+b.dataset.recusar, 'recusado'), 'Pedido recusado'));
  $$('[data-estorno]', c).forEach(b => b.onclick = () => {
    const t = tr.find(x => x.id === +b.dataset.estorno);
    janela('Estornar lançamento', `<p>Lançamentos nunca são apagados. O estorno cria um lançamento contrário de <b>${reais(t.valor_centavos)}</b> que anula “${esc(t.descricao)}” quando for conferido.</p>
      <label>Motivo <input name="motivo" required minlength="2" maxlength="200"></label>`,
    async v => {
      await D.lancar({ tipo: t.tipo === 'entrada' ? 'saida' : 'entrada', valor_centavos: t.valor_centavos, categoria: 'Estorno', descricao: `Estorno de “${t.descricao}”: ${v.motivo.trim()}`.slice(0, 300), data: hojeISO(), estorno_de: t.id });
      aviso('Estorno lançado. Agora outra pessoa precisa conferir.');
      desenhar();
    }, 'Lançar estorno');
  });
}

function formLancamento() {
  const categorias = ['Patrocínio', 'Mensalidades', 'Inscrições', 'Doações', 'Materiais', 'Alimentação', 'Transporte', 'Divulgação', 'Reembolso', 'Outros'];
  janela('Novo lançamento', `
    <div class="tipo-fin" role="radiogroup" aria-label="Tipo">
      <label><input type="radio" name="tipo" value="entrada" required> Entrada</label>
      <label><input type="radio" name="tipo" value="saida"> Saída</label>
    </div>
    <div class="duas">
      <label>Valor (R$) <input name="valor" inputmode="decimal" required placeholder="0,00"></label>
      <label>Data <input name="data" type="date" required value="${hojeISO()}" max="${hojeISO()}"></label>
    </div>
    <label>Categoria <select name="categoria" required><option value="" disabled selected>Escolha…</option>${categorias.map(x => `<option>${x}</option>`).join('')}</select></label>
    <label>Descrição <input name="descricao" required minlength="2" maxlength="300" placeholder="Ex.: impressão dos banners da capacitação"></label>
    <p class="nota">O lançamento fica <b>a conferir</b> até outra pessoa autorizada confirmar. Depois de conferido, não dá para editar: só estornar.</p>`,
  async v => {
    const valor = centavos(v.valor);
    if (!(valor > 0)) throw new Error('Digite um valor maior que zero, como 25,90.');
    await D.lancar({ tipo: v.tipo, valor_centavos: valor, categoria: v.categoria, descricao: v.descricao.trim(), data: v.data });
    aviso('Lançado! Agora outra pessoa precisa conferir.');
    desenhar();
  }, 'Lançar');
}

/* ======================================================================= MEMBROS */
async function telaMembros(c) {
  const convites = P.convida ? await D.convites() : [];
  const ativos = MEMBROS.filter(m => m.vinculo?.ativo), inativos = MEMBROS.filter(m => !m.vinculo?.ativo);
  // presidente e vice aparecem na presidencia e tambem na diretoria que dirigem
  const PRES = ['presidente', 'vice', 'orientador'];
  const ordem = m => ['presidente', 'vice', 'orientador', 'diretor', 'ligante'].indexOf(m.vinculo.cargo);
  const grupos = [['presidencia', 'Presidência e orientação', ativos.filter(m => PRES.includes(m.vinculo.cargo))],
    ...Object.entries(DIRETORIAS).map(([id, n]) => ['d' + id, n, ativos.filter(m => m.vinculo.diretoria_id === +id).sort((a, b) => ordem(a) - ordem(b))])];
  const DIRIGE = { 1: 'a Administração', 2: 'as Finanças', 3: 'a Comunicação', 4: 'os Eventos', 5: 'os Projetos' };
  const pessoa = (m, grupo) => `<li class="membro${m.vinculo?.ativo ? '' : ' inativo'}">
      <span class="av">${esc(iniciais(m.nome))}</span>
      <div><b>${esc(m.nome)}${m.id === EU.id ? ' <small>(você)</small>' : ''}</b><small>${esc(grupo && grupo !== 'presidencia' && PRES.includes(m.vinculo?.cargo) ? `${CARGOS[m.vinculo.cargo]} · dirige ${DIRIGE[m.vinculo.diretoria_id]}` : cargoDe(m))}${m.curso ? ' · ' + esc(m.curso) + (m.periodo ? ` (${m.periodo}º)` : '') : ''}</small>
        ${m.vinculo?.pode_confirmar ? '<span class="chip ouro">Conferente de Finanças</span>' : ''}</div>
      ${(P.mexeVinculos || P.vice) && m.id !== EU.id ? `<button type="button" class="btn fantasma pequeno" data-vinculo="${m.id}">Editar</button>` : ''}
    </li>`;

  c.innerHTML = `<div class="topo"><div><h1>Membros</h1><p class="sub">${ativos.length} membros ativos.</p></div></div>
    ${P.convida ? `<div class="painel forte">
      <h2>Convidar alguém</h2>
      <p class="nota">A pessoa só consegue criar conta com o e-mail convidado. O cargo e a diretoria vêm do convite.</p>
      <form id="convidar" class="convite">
        <label>E-mail <input id="cv-email" type="email" required placeholder="nome@email.com"></label>
        <label>Diretoria <select id="cv-dir">${Object.entries(DIRETORIAS).map(([k, v]) => `<option value="${k}"${+k === P.d ? ' selected' : ''}>${v}</option>`).join('')}${P.presidencia ? '<option value="">Nenhuma (orientação)</option>' : ''}</select></label>
        <label>Cargo <select id="cv-cargo">${P.cargosConvite.map(k => `<option value="${k}">${CARGOS[k]}</option>`).join('')}</select></label>
        <button class="btn primario">Convidar</button>
      </form>
      ${convites.length ? `<ul class="lista convites">${convites.map(v => `<li><span class="chip ${v.usado_em ? 'confirmada' : 'pendente'}">${v.usado_em ? 'Conta criada' : 'Aguardando'}</span> <b>${esc(v.email)}</b> <small>${esc(CARGOS[v.cargo])} · ${esc(DIRETORIAS[v.diretoria_id] || 'sem diretoria')}</small>${!v.usado_em ? `<button type="button" class="btn fantasma pequeno perigo" data-cancelar="${esc(v.email)}">Cancelar</button>` : ''}</li>`).join('')}</ul>` : ''}
    </div>` : ''}
    <div class="grupos">${grupos.filter(([, , l]) => l.length).map(([g, n, l]) => `<section class="painel grupo g-${g}"><h2>${esc(n)} <span>${l.length}</span></h2><ul class="membros">${l.map(m => pessoa(m, g)).join('')}</ul></section>`).join('')}</div>
    ${inativos.length && P.mexeVinculos ? `<details class="painel forte"><summary>Desativados (${inativos.length})</summary><ul class="membros">${inativos.map(m => pessoa(m)).join('')}</ul></details>` : ''}`;

  $('#convidar', c)?.addEventListener('submit', ev => {
    ev.preventDefault();
    const d = $('#cv-dir').value;
    acao(ev.submitter, () => D.criarConvite({ email: $('#cv-email').value.trim().toLowerCase(), diretoria_id: d ? +d : null, cargo: $('#cv-cargo').value }), 'Convite criado. Avise a pessoa para criar a conta.');
  });
  $$('[data-cancelar]', c).forEach(b => b.onclick = () => acao(b, () => D.apagarConvite(b.dataset.cancelar), 'Convite cancelado'));
  $$('[data-vinculo]', c).forEach(b => b.onclick = () => formVinculo(MEMBROS.find(m => m.id === b.dataset.vinculo)));
}

function formVinculo(m) {
  const v = m.vinculo;
  const conferivel = v.diretoria_id === 2 && v.cargo === 'ligante';
  janela(m.nome, `
    <p class="nota">Dados pessoais (nome, telefone, e-mail, senha) só a própria pessoa altera. Aqui muda só a relação com a liga, e tudo fica registrado.</p>
    ${P.mexeVinculos ? `<div class="duas">
      <label>Cargo <select name="cargo">${Object.entries(CARGOS).map(([k, n]) => `<option value="${k}"${v.cargo === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>Diretoria <select name="diretoria_id">${Object.entries(DIRETORIAS).map(([k, n]) => `<option value="${k}"${+k === v.diretoria_id ? ' selected' : ''}>${n}</option>`).join('')}<option value=""${v.diretoria_id == null ? ' selected' : ''}>Nenhuma</option></select></label>
    </div>
    <label class="check"><input type="checkbox" name="ativo"${v.ativo ? ' checked' : ''}> Membro ativo (desmarque quando a pessoa sair da liga)</label>` : ''}
    ${P.vice && conferivel ? `<label class="check"><input type="checkbox" name="pode_confirmar"${v.pode_confirmar ? ' checked' : ''}> Conferente de Finanças (confere lançamentos junto com o vice; só pode haver um)</label>` : ''}`,
  async f => {
    const d = {};
    if (P.mexeVinculos) Object.assign(d, { cargo: f.cargo, diretoria_id: f.diretoria_id ? +f.diretoria_id : null, ativo: !!f.ativo });
    if (P.vice && conferivel) d.pode_confirmar = !!f.pode_confirmar;
    if (d.pode_confirmar && d.cargo && (d.cargo !== 'ligante' || d.diretoria_id !== 2)) throw new Error('O conferente precisa continuar ligante de Finanças.');
    if (!Object.keys(d).length) return;
    // so o vice troca o conferente; se for ligar um novo, o anterior e desligado antes (so pode haver um)
    if (d.pode_confirmar && !v.pode_confirmar) {
      const atual = MEMBROS.find(x => x.vinculo?.pode_confirmar);
      if (atual) await D.salvarVinculo(atual.id, { pode_confirmar: false });
    }
    await D.salvarVinculo(m.id, d);
    MEMBROS = await D.membros();
    aviso('Alterações salvas');
    desenhar();
  });
}

/* ======================================================================= PERFIL */
async function telaPerfil(c) {
  c.innerHTML = `<div class="topo"><div><h1>Meu perfil</h1><p class="sub">${esc(cargoDe(EU))}${EU.vinculo?.desde ? ' · na liga desde ' + new Date(EU.vinculo.desde + 'T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : ''}</p></div></div>
    <div class="duas-colunas">
      <form class="painel" id="perfil">
        <h2>Seus dados</h2>
        <label>Nome <input id="p-nome" required minlength="2" maxlength="100" value="${esc(EU.nome)}"></label>
        <label>E-mail <input value="${esc(EU.email)}" disabled></label>
        <div class="duas">
          <label>Curso <input id="p-curso" maxlength="100" value="${esc(EU.curso)}"></label>
          <label>Período <input id="p-periodo" type="number" min="1" max="20" value="${esc(EU.periodo)}"></label>
        </div>
        <label>Telefone <input id="p-tel" type="tel" maxlength="20" value="${esc(EU.telefone)}"></label>
        <label>Sobre você <textarea id="p-bio" rows="3" maxlength="500">${esc(EU.bio)}</textarea></label>
        <button class="btn primario">Salvar</button>
      </form>
      <form class="painel" id="trocar">
        <h2>Trocar senha</h2>
        <p class="aviso-senha">Ninguém da liga vê sua senha, nem a presidência.</p>
        <label>Senha atual <input id="t-atual" type="password" autocomplete="current-password" required></label>
        <button type="button" class="link-btn" id="t-esqueci">Esqueci minha senha</button>
        <label>Nova senha <input id="t-senha" type="password" autocomplete="new-password" required minlength="8"></label>
        <label>Repita a nova senha <input id="t-senha2" type="password" autocomplete="new-password" required minlength="8"></label>
        <button class="btn secundario">Trocar senha</button>
      </form>
    </div>`;
  $('#perfil', c).onsubmit = ev => {
    ev.preventDefault();
    acao(ev.submitter, async () => {
      await D.salvarPerfil(EU.id, { nome: $('#p-nome').value.trim(), curso: $('#p-curso').value.trim() || null, periodo: +$('#p-periodo').value || null, telefone: $('#p-tel').value.trim() || null, bio: $('#p-bio').value.trim() || null });
      EU = await D.eu();
      MEMBROS = await D.membros();
    }, 'Perfil salvo');
  };
  $('#trocar', c).onsubmit = ev => {
    ev.preventDefault();
    if ($('#t-senha').value !== $('#t-senha2').value) { aviso('As duas senhas não são iguais.', true); return; }
    if ($('#t-senha').value === $('#t-atual').value) { aviso('A nova senha precisa ser diferente da atual.', true); return; }
    acao(ev.submitter, () => D.trocarSenha($('#t-atual').value, $('#t-senha').value), 'Senha trocada');
  };
  $('#t-esqueci', c).onclick = () => janela('Esqueceu a senha?', `<p>Vamos mandar um link para <b>${esc(EU.email)}</b>. Abrindo o link, você cria uma senha nova.</p>`,
    async () => { await D.esqueci(EU.email); aviso('Link enviado. Confira seu e-mail.'); }, 'Enviar link');
}

const rolagemFiltros = {};
function ajustarFiltros(c, chave) {
  const f = $('.filtros', c);
  if (!f) return;
  const ativo = $('[aria-pressed="true"]', f);
  f.scrollLeft = rolagemFiltros[chave] || 0;                 // volta de onde a pessoa estava
  if (ativo) {
    const alvo = Math.max(0, ativo.offsetLeft - (f.clientWidth - ativo.offsetWidth) / 2);
    f.scrollTo({ left: alvo, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  f.addEventListener('scroll', () => { rolagemFiltros[chave] = f.scrollLeft; }, { passive: true });
}

const TELAS = { agenda: telaAgenda, tarefas: telaTarefas, financas: telaFinancas, membros: telaMembros, perfil: telaPerfil };

/* ======================================================================= ACESSO */
function formAcesso(id, fn) {
  const f = $(id);
  f.addEventListener('submit', async ev => {
    ev.preventDefault();
    const b = $('button', f), err = $('.erro', f);
    b.disabled = true; err.textContent = '';
    try { await fn(); } catch (e) { err.textContent = e.message; }
    b.disabled = false;
  });
}
formAcesso('#f-entrar', () => D.entrar($('#e-email').value, $('#e-senha').value, $('#e-manter').checked));
formAcesso('#f-cadastro', async () => {
  const r = await D.cadastrar($('#c-nome').value.trim(), $('#c-email').value, $('#c-senha').value);
  if (r.precisaConfirmar) telaAviso('Confira seu e-mail', 'Mandamos um link de confirmação. Clique nele para ativar sua conta e depois entre aqui. Se não chegar em alguns minutos, olhe o spam.');
});
formAcesso('#f-esqueci', async () => {
  await D.esqueci($('#s-email').value);
  telaAviso('Link enviado', 'Se esse e-mail tiver uma conta, ele vai receber um link para criar uma senha nova. Abra o link neste mesmo aparelho.');
});
formAcesso('#f-nova-senha', async () => {
  await D.novaSenha($('#n-senha').value);
  recuperando = false;
  aviso('Senha nova salva!');
  history.replaceState(null, '', '#agenda');
  await carregar();
});
$('#sair').onclick = () => janela('Sair da conta?', '<p>Você vai precisar do e-mail e da senha para entrar de novo.</p>', () => D.sair(), 'Sair');

/* tema claro e escuro: segue o aparelho ate a pessoa escolher */
const LUA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
const SOL = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
function aplicarTema(t) {
  document.documentElement.dataset.tema = t;
  $$('.tema').forEach(b => { b.innerHTML = t === 'escuro' ? SOL : LUA; b.setAttribute('aria-label', t === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'); b.title = b.getAttribute('aria-label'); });
}
aplicarTema(document.documentElement.dataset.tema || 'claro');
$$('.tema').forEach(b => b.onclick = () => {
  const t = document.documentElement.dataset.tema === 'escuro' ? 'claro' : 'escuro';
  try { localStorage.setItem('lamit-tema', t); } catch {}
  aplicarTema(t);
});

async function carregar() {
  $('#carregando').hidden = false;
  $('#esperando').hidden = true;                      // so uma coruja na tela
  try {
    EU = logado ? await D.eu() : null;
    if (logado && (!EU?.vinculo || !EU.vinculo.ativo)) {
      $('#carregando').hidden = true;
      $('#app').hidden = true;
      telaAviso('Acesso desativado', 'Sua conta existe, mas não está ativa na liga. Se isso for um engano, fale com a presidência.');
      $('#aviso a').onclick = ev => { ev.preventDefault(); D.sair(); };
      $('#aviso a').textContent = 'Sair';
      return;
    }
    if (EU) { P = permissoes(EU); MEMBROS = await D.membros(); }
    await desenhar();
  } catch (e) { aviso(e.message, true); }
  $('#carregando').hidden = true;
}

addEventListener('hashchange', desenhar);

(async () => {
  if (D.demo) {
    $('#demo').hidden = false;
    document.body.classList.add('em-demo');
    const sel = $('#persona');
    sel.innerHTML = D.personas().map(p => `<option value="${p.id}">${esc(p.nome)} · ${esc(CARGOS[p.cargo])}${p.diretoria_id && p.cargo !== 'orientador' ? ' · ' + DIRETORIAS[p.diretoria_id] : ''}</option>`).join('');
    sel.onchange = () => D.verComo(sel.value);
  }
  logado = await D.iniciar((evento, temSessao) => {
    if (evento === 'PASSWORD_RECOVERY') { recuperando = true; logado = temSessao; desenhar(); return; }
    if (evento === 'INITIAL_SESSION' || evento === 'TOKEN_REFRESHED' || evento === 'USER_UPDATED') return;
    // ja logado (ex.: confirmou a senha de Financas, ou voltou para a aba): nada a recarregar
    if (evento === 'SIGNED_IN' && logado && temSessao && EU && !D.demo) return;
    logado = temSessao;
    if (evento === 'SIGNED_OUT') { EU = null; history.replaceState(null, '', '#entrar'); }
    carregar();
  });
  carregar();
})();
}
