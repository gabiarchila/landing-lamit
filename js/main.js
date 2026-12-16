(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const slug = n => n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const ic = { crown: '<svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>', medal: '<svg viewBox="0 0 24 24"><path d="M7 2h4l1 5 1-5h4l-3 8a6 6 0 1 1-4 0z"/><circle cx="12" cy="16" r="3" fill="#2D3A91"/></svg>' };
  const av = (nome, bd) => `<span class="avw"><span class="av"><img src="assets/team/${slug(nome)}.webp" alt="${nome}" loading="lazy"></span>${bd ? `<span class="bd ${bd}">${ic[bd]}</span>` : ''}</span>`;

  /* Numeros */
  $('#nm').innerHTML = [['10', 'hackathons'], ['6', 'capacitações'], ['1', 'imersão']]
    .map(s => `<div><b data-n="${s[0]}" data-p="">${s[0]}</b><span>${s[1]}</span></div>`).join('');
  const counters = document.querySelectorAll('#nm [data-n], .numeros b[data-n]');
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    io.disconnect();
    counters.forEach(b => {
      const t = +b.dataset.n, p = b.dataset.p;
      let start = null;
      const step = ts => {
        start = start || ts;
        const k = Math.min((ts - start) / 1600, 1);
        b.textContent = p + Math.round(t * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }), { threshold: .4 });
  io.observe($('.numeros'));

  /* Transicao coruja */
  const bo = $('#boom'), so = $('#soco'), rg = $('.ring'), ex = document.querySelector('.explosao');
  const easeOut = t => 1 - Math.pow(1 - t, 3), easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const BASE = 4.6; // a coruja e desenhada no tamanho maximo e so reduzida: fica nitida e a placa de video so move a imagem pronta
  let alvo = 0, atual = 0, ultimo = 0, rodando = false;
  function lerAlvo() {
    const r = bo.getBoundingClientRect(), H = Math.max(bo.offsetHeight - innerHeight, 1);
    alvo = Math.min(Math.max(-r.top / H, 0), 1);
  }
  function desenhar(p) {
    let sc, op = 1, rs = 0, ro = 0;
    if (p < .5) sc = 1.2 + .8 * easeInOut(p / .5);                       // cresce ate 2x
    else if (p < .6) sc = 2 - .12 * Math.sin((p - .5) / .1 * Math.PI);  // recua de leve, como quem prepara o soco
    else if (p < .9) { const k = easeOut((p - .6) / .3); sc = 2 + 2.6 * k; op = 1 - k; rs = 3 * k; ro = Math.sin(k * Math.PI); }
    else { sc = 4.6; op = 0; rs = 3; }
    so.style.transform = `translate(-50%,-50%) scale(${(sc / BASE).toFixed(4)})`;
    so.style.opacity = op.toFixed(3);
    rg.style.transform = `scale(${rs.toFixed(4)})`;
    rg.style.opacity = ro.toFixed(3);
    if (ex) {                                    // a explosao do fundo cresce junto e some no estouro
      const ke = p < .6 ? p / .6 : 1, kb = p < .6 ? 0 : Math.min((p - .6) / .3, 1);
      ex.style.transform = `scale(${(.55 + .35 * easeInOut(ke) + .9 * easeOut(kb)).toFixed(4)})`;
      ex.style.opacity = (1 - .6 * kb).toFixed(3);
    }
  }
  function quadro(ts) {
    const dt = Math.min(ts - (ultimo || ts), 64); ultimo = ts;
    atual += (alvo - atual) * (1 - Math.exp(-dt / 110)); // segue a rolagem suavemente, sem degraus
    if (Math.abs(alvo - atual) < .0005) atual = alvo;
    desenhar(atual);
    if (atual !== alvo) requestAnimationFrame(quadro); else { rodando = false; ultimo = 0; }
  }
  function boomSc() {
    lerAlvo();
    if (!rodando && atual !== alvo) { rodando = true; requestAnimationFrame(quadro); }
  }
  addEventListener('scroll', boomSc, { passive: true });
  addEventListener('resize', boomSc);
  lerAlvo(); atual = alvo; desenhar(atual);

  /* Trajetoria: a faixa fica presa na tela e a rolagem vertical move a linha do tempo para o lado.
     Rolar para baixo avanca (esquerda -> direita), rolar para cima volta. Parada, ela anda sozinha.
     O foguete desacelera ao chegar em cada foto, quase para em cima dela e sai devagar, sem trancos. */
  const E = [['11/04', 'Abertura LAMIT', 'abertura'], ['16/05', '1º processo seletivo', 'prosel-1'], ['11/07', 'Imersão LAMIT', 'imersao'], ['15/07', 'Visita à Ford', 'ford'], ['02/08', 'Hackathon+Mineração', 'hackathon-mineracao'], ['29/09', '2º processo seletivo', 'prosel-2'], ['10/10', 'AWS Community Day', 'aws-community-day'], ['24/10', 'OCEAN Hackathon', 'ocean-hackathon'], ['15/11', 'Hackathon NASA', 'hackathon-nasa'], ['28/11', 'Lançamento NEXUPP', 'nexupp'], ['13/12', 'Confra LAMIT', 'confra']];
  const GAP = 300, N = E.length, ALTURA = 640;
  const L = 260;           // px de rolagem por trecho (de um marco ao proximo)
  const T_TRECHO = 1.7;    // segundos de uma foto ate a proxima no passeio automatico
  const LENTO = .8;        // quanto ele desacelera perto de cada foto (0 = nada, 1 = chega a parar)
  const SUAVE = 110;       // ms de suavizacao ao seguir a rolagem da pessoa (tira os saltos da roda do mouse)
  const PAUSA = 600;       // ms sem rolar ate o passeio automatico voltar
  const FIM = 300;         // px extras de rolagem segurando a ultima foto antes da pagina seguir
  const INICIO = 200;      // px de rolagem segurando o comeco (travadinha ao subir de volta)
  const CHEGADA = .2;      // o passeio comeca quando o topo da faixa esta a 20% do alto da tela
  const REVELA = 80;       // a foto comeca a surgir quando o foguete esta a esta distancia (px) da bolinha
  let X0 = 0, TW = 0, Wt = 0, k = 1, DIST = 1, topo = 0, front = -2, xs = 0, prog = null, desenhado = null;
  const tl = $('#tl'), w = $('#tlw'), pin = $('#tlpin');
  tl.innerHTML = E.map((e, i) => `<div class="n ${i % 2 ? 'dn' : 'up'}"><div class="stem"></div><div class="dot" data-i="${i}"></div><div class="tc"><img src="assets/timeline/${e[2]}.webp" alt="${e[1]}" loading="lazy"><div><b>${e[0]}</b><span>${e[1]}</span></div></div></div>`).join('')
    + '<div class="rk" id="rk"><img src="assets/brand/coruja-pitch-foguete.png" alt="Coruja no foguete"></div>';
  const rk = $('#rk'), ns = [...tl.querySelectorAll('.n')];
  const fotos = ns.map(n => [n.querySelector('.tc'), n.querySelector('.stem')]), opac = ns.map(() => -1);
  const nx = i => X0 + i * GAP;

  function lay() {
    k = Math.min(1, Math.max(.6, (innerHeight - 200) / ALTURA)); // encolhe em telas baixas
    Wt = innerWidth / k;
    X0 = Math.round(Wt / 2);                       // a primeira bolinha fica no centro da tela
    xs = Math.min(Math.max(.25 * Wt, 140), X0 - 40); // ponto de partida do foguete, mais a esquerda
    TW = nx(N - 1) + Math.round(Wt / 2) + 40;
    DIST = N * L + FIM;
    tl.style.width = TW + 'px';
    w.style.height = ALTURA * k + 'px';
    ns.forEach((n, i) => n.style.left = nx(i) + 'px');
    pin.style.height = innerHeight + INICIO + DIST + 'px';
    topo = pin.getBoundingClientRect().top + scrollY + INICIO; // ponto da rolagem em que o foguete comeca a andar
    if (prog === null) prog = scrollY - topo;
    desenhado = null; tlDesenhar();
  }

  // posicao do foguete no trecho: devagar perto das fotos, mais rapido no meio, sem paradas bruscas
  const curva = t => t - LENTO * Math.sin(2 * Math.PI * t) / (2 * Math.PI);
  function tlDesenhar() {
    const v = Math.min(Math.max(prog, 0), DIST);
    if (v === desenhado) return; desenhado = v;
    const seg = Math.min(Math.floor(v / L), N - 1), t = Math.min((v - seg * L) / L, 1);
    const de = seg === 0 ? xs : nx(seg - 1);
    const rx = de + (nx(seg) - de) * curva(t);     // posicao do foguete na linha
    const cam = seg === 0 ? 0 : rx - Wt / 2;       // no 1o trecho so o foguete anda; depois a tela o mantem no centro
    tl.style.transform = `scale(${k}) translateX(${(-cam).toFixed(2)}px)`;
    rk.style.transform = `translateX(${rx.toFixed(2)}px)`;
    // fotos ja abertas continuam abertas ao voltar; so fecham quando a pessoa volta ao inicio
    let f = -1;
    while (f + 1 < N && rx >= nx(f + 1) - 10) f++; // abre a foto assim que o foguete encosta na bolinha
    f = v <= 0 ? -1 : Math.max(f, front);
    if (f !== front) { front = f; ns.forEach((n, i) => n.classList.toggle('on', i <= f)); }
    // a foto surge junto com a chegada do foguete: comeca a aparecer perto da bolinha e esta inteira quando ele encosta
    ns.forEach((n, i) => {
      let o = i <= front ? 1 : Math.min(Math.max((rx - (nx(i) - REVELA)) / (REVELA - 10), 0), 1);
      if (v <= 0) o = 0;
      o = Math.round(o * o * (3 - 2 * o) * 1000) / 1000;
      if (o !== opac[i]) { opac[i] = o; fotos[i].forEach(el => el.style.opacity = o); }
    });
  }

  /* passeio automatico: anda para frente sozinho; pausa enquanto a pessoa mexe e volta quando ela para.
     A rolagem e sempre livre: o passeio automatico so anda quando a pessoa para de rolar por um instante. */
  let ultimoToque = 0, antes = 0, abertura = false, armada = null, navegando = 0, concluido = false;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mexeu = () => { ultimoToque = performance.now(); abertura = false; };
  ['wheel', 'touchmove', 'touchstart', 'keydown'].forEach(t => addEventListener(t, mexeu, { passive: true }));
  // rolagem que nao fomos nos que fizemos (inclusive o embalo do dedo depois de soltar) conta como a pessoa mexendo
  let nossoY = -1;
  addEventListener('scroll', () => { if (Math.abs(scrollY - nossoY) > 2) ultimoToque = performance.now(); }, { passive: true });
  addEventListener('pointerdown', () => { ultimoToque = performance.now(); }, { passive: true });
  // clique no menu: deixa a rolagem suave chegar ao destino sem o passeio interferir
  document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', () => { navegando = performance.now() + 1500; abertura = false; }));

  function tlQuadro(ts) {
    requestAnimationFrame(tlQuadro);
    const dt = Math.min(ts - (antes || ts), 50); antes = ts;
    const real = scrollY - topo;
    const chegou = real >= -INICIO - innerHeight * CHEGADA, perto = real >= -INICIO - innerHeight * .25;
    if (armada === null) armada = !chegou;                     // ao carregar ja no meio da secao, nao faz abertura
    let auto = false;
    if (ts < navegando || calmo) armada = false;
    else {
      if (!perto) armada = true;                               // saiu por cima: a abertura vale de novo na volta
      if (armada && chegou && real < DIST) {                   // a faixa acabou de chegar
        armada = false;
        prog = real < -INICIO ? real : 0;                      // ainda chegando: segue dali; ja dentro: volta ao comeco
      }
      // depois que o foguete chega na ultima foto, o passeio nao volta sozinho enquanto a pessoa revê as fotos;
      // so religa quando ela volta ao inicio (as fotos fecham)
      if (front === N - 1) concluido = true;
      if (real <= 0) concluido = false;
      auto = abertura || (perto && !concluido && real < N * L && ts - ultimoToque > PAUSA);
    }
    if (auto) {
      if (!abertura && Math.abs(prog - real) > 2) prog = real;
      if (prog >= -INICIO && prog < 0) prog = 0;               // folga do comeco: pula direto (nada muda na tela)
      prog = Math.min(prog + L / T_TRECHO * dt / 1000, N * L);
      if (abertura && prog >= L) { abertura = false; ultimoToque = 0; } // mostrou a primeira foto: libera
      nossoY = Math.round(topo + prog);
      scrollTo({ top: nossoY, behavior: 'instant' });
    } else {
      prog += (real - prog) * (1 - Math.exp(-dt / SUAVE));    // segue a rolagem da pessoa, suavizando os saltos
      if (Math.abs(real - prog) < .3) prog = real;
    }
    tlDesenhar();
  }
  requestAnimationFrame(tlQuadro);

  ns.forEach((n, i) => n.querySelector('.dot').addEventListener('click', () => {
    scrollTo({ top: topo + (i + 1) * L, behavior: 'smooth' });
  }));
  addEventListener('resize', lay);
  addEventListener('load', lay);
  lay();

  /* Equipe */
  $('#pod').innerHTML = [['Guilherme Mota', 'Vice-presidente', 170], ['Fernanda Velame', 'Presidente', 240], ['Luan Galvão', 'Professor-orientador', 120]]
    .map(p => `<div class="pc">${av(p[0], 'crown')}<h4>${p[0]}</h4><div class="bar" style="--h:${p[2]}px"><span>${p[1]}</span></div></div>`).join('');

  const D = [
    ['Administração', 'Fernanda Velame', ['Luis Humberto', 'Gabriel Andrade', 'Sarah Ramos', 'PH Fonseca']],
    ['Finanças', 'Guilherme Mota', ['PH Passos', 'PH Santos', 'João Vitor', 'Rodrigo Andrade']],
    ['Comunicação', 'Gabriel Maia', ['Maria Clara', 'Antony Rafael', 'Cauã Souza', 'Gabriela Munoz', 'João Galindo', 'Maria Eduarda']],
    ['Eventos', 'Kezia Carneiro', ['Davi Amaral', 'Stephanie', 'Guilherme Bulhões', 'Yuri', 'Alisson', 'Tharsyla']],
    ['Projetos', 'Marcelo Vinicius', ['Luís Fílipe Naegel', 'Antônio Maia', 'Maycon Andrade', 'Bernardo Megale', 'Cauã Moraes']]
  ];
  $('#dirs').innerHTML = D.map(d => `<div class="rv dirrow"><div class="dir"><div class="head">${av(d[1], 'crown')}<h3>${d[1]}</h3></div><div><small class="dl">Diretoria de ${d[0]}</small><div class="lg">${d[2].map(n => `<figure>${av(n, 'medal')}${n}</figure>`).join('')}</div></div></div></div>`).join('');

  // Animacoes do time, calculadas pela posicao na tela (funciona tambem dentro de outra pagina)
  // podio: anima quando chega perto do centro; so anima de novo depois que a pessoa volta ao topo do site
  // diretorias: cada parte tem um ponto da rolagem em que liga. Passou do ponto, ela aparece inteira (com animacao);
  // nunca fica pela metade. Ordem: diretor, nome da diretoria, ligantes. Rolando para cima, somem.
  const ETAPAS = [.74, .66, .58];  // altura do meio da diretoria na tela (fracao) em que cada parte liga: tudo pronto antes dela ficar no centro
  const VOLTA = .06;              // folga para desligar ao subir (evita piscar)
  const INTERVALO = 280;          // ms minimos entre uma parte e a proxima, se a pessoa rolar rapido
  const pod = $('#pod'), dirs = [...document.querySelectorAll('.dirrow')].map(d => ({ d, on: 0, ult: 0 }));
  // podio: professor (3a coluna), vice (1a), presidente (2a). Cada um: sobe o degrau, depois foto e nome
  const cols = [...pod.children];
  const PASSOS = [[2, 'sobe', 0], [2, 'mostra', 750], [0, 'sobe', 1100], [0, 'mostra', 1850], [1, 'sobe', 2200], [1, 'mostra', 2950]];
  let podLigado = false, podTimers = [];
  function podTocar() {
    podLigado = true;
    pod.classList.add('in');
    podTimers = PASSOS.map(([c, cls, ms]) => setTimeout(() => cols[c].classList.add(cls), ms));
  }
  function podZerar() {
    if (!podLigado) return;
    podLigado = false;
    podTimers.forEach(clearTimeout); podTimers = [];
    pod.classList.remove('in');
    cols.forEach(c => c.classList.remove('sobe', 'mostra'));
  }
  let pedido = false;
  function revelar() {
    pedido = false;
    const H = innerHeight, r = pod.getBoundingClientRect();
    if (scrollY < H * .5) podZerar();
    else if (!podLigado && r.top + r.height / 2 < H * .6 && r.bottom > 0) podTocar();
    const agora = performance.now();
    let falta = false;
    dirs.forEach(o => {
      const rr = o.d.getBoundingClientRect();
      const top = Math.min(rr.top + rr.height / 2, rr.top + H * .35) / H;   // meio da diretoria (ou perto do topo, se for mais alta que a tela)
      let alvo = 0;
      ETAPAS.forEach((e, i) => { if (top < e || (i < o.on && top < e + VOLTA)) alvo = i + 1; });
      if (alvo < o.on) o.on = alvo;
      else if (alvo > o.on) { if (agora - o.ult >= INTERVALO) { o.on++; o.ult = agora; } if (alvo > o.on) falta = true; }
      ETAPAS.forEach((e, i) => o.d.classList.toggle('f' + (i + 1), i < o.on));
    });
    if (falta && !pedido) { pedido = true; requestAnimationFrame(revelar); }
  }
  addEventListener('scroll', () => { if (!pedido) { pedido = true; requestAnimationFrame(revelar); } }, { passive: true });
  addEventListener('resize', revelar);
  revelar();
})();

/* navegacao: sublinhado desliza ate a secao atual. No celular a lista mostra so itens inteiros,
   o item ativo vai para a esquerda e uma seta indica que ha mais itens */
(() => {
  const nav = document.querySelector('.top nav');
  if (!nav) return;
  const barra = nav.parentElement;
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const secoes = links.map(a => document.querySelector(a.getAttribute('href')));
  const traco = document.createElement('span');
  traco.className = 'nav-pilula';
  nav.append(traco);
  const seta = document.createElement('button');
  seta.type = 'button';
  seta.className = 'nav-seta';
  barra.insertBefore(seta, nav.nextSibling);
  const entrar = barra.querySelector('.conta');
  // menu de tres tracos: entrar, primeiro acesso, esqueci a senha
  if (entrar) {
    const botao = entrar.querySelector('button'), menu = entrar.querySelector('.conta-menu');
    const abrir = sim => { menu.hidden = !sim; botao.setAttribute('aria-expanded', sim); entrar.classList.toggle('aberto', sim); };
    botao.addEventListener('click', ev => { ev.stopPropagation(); abrir(menu.hidden); });
    document.addEventListener('click', ev => { if (!entrar.contains(ev.target)) abrir(false); });
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !menu.hidden) { abrir(false); botao.focus(); } });
  }
  const celular = matchMedia('(max-width:600px)');
  let atual = null, travado = false, espera, ajuste;

  function posicionar() {
    if (!atual) return;
    const pad = parseFloat(getComputedStyle(atual).paddingLeft) || 0;
    traco.style.width = (atual.offsetWidth - 2 * pad) + 'px';
    traco.style.transform = `translateX(${atual.offsetLeft + pad}px)`;
    traco.style.opacity = 1;
  }

  // celular: a lista mostra so itens inteiros. A janela comeca no item pedido; perto do fim ela recua
  // para continuar cheia (nunca fica mais estreita que o necessario nem corta palavras)
  const livre = () => {
    const cs = getComputedStyle(barra), gap = parseFloat(cs.columnGap) || 0;
    return innerWidth - 32 - (nav.getBoundingClientRect().left - barra.getBoundingClientRect().left) - parseFloat(cs.paddingRight) - 32 - gap - (entrar ? entrar.offsetWidth + gap : 0);
  };
  const ate = (a, b) => links[b].offsetLeft + links[b].offsetWidth - links[a].offsetLeft;   // largura do item a ao b
  function janela(ini) {
    const L = livre() - 4;                            // folga para a fonte nao estourar por 1px
    let fim = ini;
    while (fim + 1 < links.length && ate(ini, fim + 1) <= L) fim++;
    while (fim === links.length - 1 && ini > 0 && ate(ini - 1, fim) <= L) ini--;      // no fim, puxa itens anteriores
    return [ini, fim];
  }
  let iniAtual = 0;
  function aplicar(ini, suave) {
    if (!celular.matches) { nav.style.width = ''; seta.hidden = true; return; }
    const [a, b] = janela(ini);
    iniAtual = a;
    nav.style.width = ate(a, b) + 'px';
    nav.scrollTo({ left: links[a].offsetLeft, behavior: suave ? 'smooth' : 'instant' });
    const temMais = b < links.length - 1;
    seta.hidden = !temMais && a === 0;
    seta.textContent = temMais ? '›' : '‹';
    seta.setAttribute('aria-label', temMais ? 'Ver mais itens do menu' : 'Voltar ao início do menu');
  }
  // depois de arrastar com o dedo: encaixa no item mais proximo do comeco
  function ajustar() {
    if (!celular.matches) { aplicar(0); return; }
    let ini = 0, d = Infinity;
    links.forEach((a, i) => { const x = Math.abs(a.offsetLeft - nav.scrollLeft); if (x < d) { d = x; ini = i; } });
    aplicar(ini, false);
  }
  let rolandoPorNos = 0;
  function ajustarDepois() { if (performance.now() < rolandoPorNos) return; clearTimeout(ajuste); ajuste = setTimeout(ajustar, 150); }

  function levar(link) {
    if (!celular.matches) return;
    rolandoPorNos = performance.now() + 700;      // a rolagem suave que nos mesmos pedimos nao reencaixa no meio
    aplicar(links.indexOf(link), true);
  }

  seta.addEventListener('click', () => {
    if (seta.textContent === '‹') { levar(links[0]); return; }
    const [, fim] = janela(iniAtual);
    if (fim + 1 < links.length) levar(links[fim + 1]);
  });

  function marcar(link) {
    if (link === atual) return;
    const antes = atual;
    if (atual) atual.classList.remove('ativo');
    atual = link;
    if (!link) { traco.style.opacity = 0; return; }
    link.classList.add('ativo');
    if (!antes) {
      traco.style.transition = 'none';
      posicionar();
      traco.offsetWidth;
      traco.style.transition = '';
    } else {
      posicionar();
    }
    levar(link);
  }

  function verificar() {
    const linha = innerHeight * 0.4;
    let achou = null;
    secoes.forEach((s, i) => { if (s && s.getBoundingClientRect().top <= linha) achou = links[i]; });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) achou = links[links.length - 1];
    marcar(achou);
  }

  function soltarDepois() {
    clearTimeout(espera);
    espera = setTimeout(() => { travado = false; verificar(); }, 150);
  }

  links.forEach(a => a.addEventListener('click', () => {
    travado = true;
    marcar(a);
    soltarDepois();
  }));
  nav.addEventListener('scroll', ajustarDepois, { passive: true });
  addEventListener('scroll', () => { if (travado) soltarDepois(); else verificar(); }, { passive: true });
  addEventListener('resize', () => { posicionar(); ajustar(); });
  addEventListener('load', () => { posicionar(); verificar(); ajustar(); });
  document.fonts && document.fonts.ready.then(() => { posicionar(); ajustar(); });
  verificar();
  ajustar();
})();

/* quem somos: as palavras do titulo surgem quando ele chega perto do meio da tela; depois aparecem o texto e as fotos.
   Depois de aparecer, tudo fica na tela. */
(() => {
  const el = document.getElementById('frase-quem');
  if (!el) return;
  const sec = el.closest('.quem');
  const DURA = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 900;
  let t;
  const ver = () => {
    const r = el.getBoundingClientRect(), H = innerHeight;
    if (r.top + r.height / 2 < H * .75 && r.bottom > 0) {
      if (!el.classList.contains('on')) {
        el.classList.add('on');
        clearTimeout(t);
        t = setTimeout(() => sec.classList.add('pronto'), DURA);
      }
    }
  };
  addEventListener('scroll', ver, { passive: true });
  addEventListener('resize', ver);
  ver();
})();

/* quem somos: ecossistema. Liga as fotos com linhas curvas e pontinhos que correm por elas */
(() => {
  const eco = document.getElementById('eco');
  if (!eco) return;
  const svg = eco.querySelector('.eco-linhas');
  const nos = {};
  eco.querySelectorAll('.no').forEach(n => { nos[n.dataset.no] = n; });
  const LIGA = [[0,11],[0,4],[0,7],[0,9],[0,3],[0,8],[1,11],[1,3],[3,6],[6,7],[11,4],[4,5],[5,8],[8,10],[10,9],[7,9]];
  const CORRE = [0, 2, 5, 9, 12, 15];          // linhas com pontinhos andando
  const NS = 'http://www.w3.org/2000/svg';
  function desenhar() {
    svg.textContent = '';
    LIGA.forEach(([a, b], i) => {
      const A = nos[a], B = nos[b];
      const x1 = A.offsetLeft, y1 = A.offsetTop, x2 = B.offsetLeft, y2 = B.offsetTop;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1;
      const c = (i % 2 ? .12 : -.12);       // curva leve, alternando o lado
      const d = `M${x1} ${y1} Q${mx - dy * c} ${my + dx * c} ${x2} ${y2}`;
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('pathLength', '1');
      p.id = 'eco-l' + i;
      p.dataset.a = a; p.dataset.b = b;
      svg.append(p);
      if (CORRE.includes(i)) {
        const bola = document.createElementNS(NS, 'circle');
        bola.setAttribute('r', '4');
        const mov = document.createElementNS(NS, 'animateMotion');
        mov.setAttribute('dur', (3 + (i % 3)) + 's');
        mov.setAttribute('repeatCount', 'indefinite');
        mov.setAttribute('begin', (i % 4) * .7 + 's');
        mov.setAttribute('path', d);
        bola.append(mov);
        svg.append(bola);
      }
    });
  }
  eco.querySelectorAll('.no').forEach(n => {
    const acender = on => svg.querySelectorAll('path').forEach(p => {
      if (p.dataset.a === n.dataset.no || p.dataset.b === n.dataset.no) p.classList.toggle('acesa', on);
    });
    n.addEventListener('mouseenter', () => acender(true));
    n.addEventListener('mouseleave', () => acender(false));
  });
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(desenhar, 100); });
  desenhar();
})();


/* numeros: ao rolar, os numeros vao para a esquerda e surge "O que vem em 2027" com a trilha das metas.
   No computador a secao fica presa na tela durante a troca; no celular a trilha aparece embaixo dos numeros. */
(() => {
  const pin = document.getElementById('numpin'), sec = pin && pin.querySelector('.numeros'), fu = document.getElementById('futuro');
  if (!sec) return;
  const ver = () => {
    const H = innerHeight, on = sec.classList.contains('f');
    let liga;
    if (innerWidth >= 900) { const p = -pin.getBoundingClientRect().top; liga = on ? p > H * .15 : p > H * .25; }
    else { const r = fu.getBoundingClientRect(); liga = on ? r.top < H : r.top + r.height / 2 < H * .75; }
    sec.classList.toggle('f', liga);
  };
  addEventListener('scroll', ver, { passive: true });
  addEventListener('resize', ver);
  ver();
})();
