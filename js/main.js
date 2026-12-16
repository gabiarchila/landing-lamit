(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const slug = n => n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const ic = { crown: '<svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>', medal: '<svg viewBox="0 0 24 24"><path d="M7 2h4l1 5 1-5h4l-3 8a6 6 0 1 1-4 0z"/><circle cx="12" cy="16" r="3" fill="#2D3A91"/></svg>' };
  const av = (nome, bd) => `<span class="avw"><span class="av"><img src="assets/team/${slug(nome)}.webp" alt="${nome}" loading="lazy"></span>${bd ? `<span class="bd ${bd}">${ic[bd]}</span>` : ''}</span>`;

  /* Numeros */
  $('#nm').innerHTML = [['10', 'hackathons'], ['6', 'capacitações'], ['1', 'imersão']]
    .map(s => `<div><b data-n="${s[0]}" data-p="">${s[0]}</b><span>${s[1]}</span></div>`).join('');
  const counters = document.querySelectorAll('[data-n]');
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
  const bo = $('#boom'), so = $('#soco'), rg = $('.ring');
  const ease = t => 1 - Math.pow(1 - t, 3), ease4 = t => 1 - Math.pow(1 - t, 4);
  function boomSc() {
    const r = bo.getBoundingClientRect(), H = Math.max(bo.offsetHeight - innerHeight, 1);
    const p = Math.min(Math.max(-r.top / H, 0), 1);
    let sc = .8, op = 1, rs = 0, ro = 0;
    if (p < .5) { const k = ease4(p / .5); sc = 1.5 + .5 * k; }
    else if (p < .6) { sc = 1.3 + .04 * Math.sin((p - .5) / .1 * Math.PI); }
    else if (p < .9) { const k = (p - .6) / .3; sc = 1.3 + 3 * ease(k); op = 1 - ease(k); rs = ease(k) * 3; ro = Math.sin(k * Math.PI); }
    else { sc = 4.4; op = 0; rs = 3; }
    so.style.transform = `translate(-50%,-50%) scale(${sc})`;
    so.style.opacity = op;
    rg.style.transform = `scale(${rs})`;
    rg.style.opacity = ro;
  }
  addEventListener('scroll', boomSc, { passive: true });
  addEventListener('resize', boomSc);
  boomSc();

  /* Trajetoria */
  const E = [['11/04', 'Abertura LAMIT', 'abertura'], ['16/05', '1º processo seletivo', 'prosel-1'], ['11/07', 'Imersão LAMIT', 'imersao'], ['15/07', 'Visita à Ford', 'ford'], ['02/08', 'Hackathon+Mineração', 'hackathon-mineracao'], ['29/09', '2º processo seletivo', 'prosel-2'], ['10/10', 'AWS Community Day', 'aws-community-day'], ['24/10', 'OCEAN Hackathon', 'ocean-hackathon'], ['15/11', 'Hackathon NASA', 'hackathon-nasa'], ['28/11', 'Lançamento NEXUPP', 'nexupp'], ['13/12', 'Confra LAMIT', 'confra']];
  const GAP = 300, N = E.length;
  let X0 = 0, TW = 0, front = -1, dn = 0, sx = 0, sl0 = 0, moved = 0, jump = 0, jt;
  const tl = $('#tl'), w = $('#tlw');
  tl.innerHTML = E.map((e, i) => `<div class="n ${i % 2 ? 'dn' : 'up'}"><div class="stem"></div><div class="dot" data-i="${i}"></div><div class="tc"><img src="assets/timeline/${e[2]}.webp" alt="${e[1]}" loading="lazy"><div><b>${e[0]}</b><span>${e[1]}</span></div></div></div>`).join('')
    + '<div class="rk" id="rk"><img src="assets/brand/coruja-pitch-foguete.png" alt="Coruja no foguete"></div>';
  const rk = $('#rk'), ns = [...tl.querySelectorAll('.n')];
  const nx = i => X0 + i * GAP;

  function go(k) { w.scrollTo({ left: nx(k) - w.clientWidth / 2, behavior: 'smooth' }); }

  function sc() {
    const W = w.clientWidth, s = w.scrollLeft, was = front;
    if (s <= 0) front = -1;
    else while (front + 1 < N && s >= nx(front + 1) - W / 2) front++;
    if (front !== was && !dn && !jump && (front === 0 || front === N - 1)) go(front);
    rk.style.left = (front < 0 ? s + 70 : nx(front)) + 'px';
    ns.forEach((n, i) => n.classList.toggle('on', i <= front));
  }

  function lay() {
    const W = w.clientWidth;
    X0 = Math.round(W / 2) + 100;
    TW = X0 + (N - 1) * GAP + Math.round(W / 2) + 40;
    tl.style.width = TW + 'px';
    ns.forEach((n, i) => n.style.left = nx(i) + 'px');
    sc();
  }

  ns.forEach(n => n.querySelector('.dot').addEventListener('click', e => {
    if (moved > 5) return;
    const i = +e.target.dataset.i;
    if (i > front) front = i;
    jump = 1; clearTimeout(jt); jt = setTimeout(() => jump = 0, 2500);
    go(i);
  }));  
  function cur() {
    const c = w.scrollLeft + w.clientWidth / 2;
    let best = 0;
    for (let i = 1; i < N; i++) if (Math.abs(nx(i) - c) < Math.abs(nx(best) - c)) best = i;
    return best;
  }
  function arrow(k) {
    jump = 1; clearTimeout(jt); jt = setTimeout(() => jump = 0, 2500);
    go(k);
  }
  $('#next').addEventListener('click', () => arrow(Math.min(cur() + 1, N - 1)));
  $('#prev').addEventListener('click', () => arrow(Math.max(cur() - 1, 0)));
  w.addEventListener('scroll', sc, { passive: true });
  w.addEventListener('scrollend', () => { jump = 0; });
  w.addEventListener('pointerdown', e => { dn = 1; moved = 0; sx = e.clientX; sl0 = w.scrollLeft; w.classList.add('drag'); });
  addEventListener('pointermove', e => { if (!dn) return; moved = Math.max(moved, Math.abs(e.clientX - sx)); w.scrollLeft = sl0 - (e.clientX - sx); });
  addEventListener('pointerup', () => { dn = 0; w.classList.remove('drag'); });
  addEventListener('resize', lay);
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

  const reveal = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target); }
  }), { threshold: .25 });
  document.querySelectorAll('#pod').forEach(x => reveal.observe(x));
})();

/* navegacao: marca a secao atual com uma pilula que desliza */
(() => {
  const nav = document.querySelector('.top nav');
  if (!nav) return;
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const secoes = links.map(a => document.querySelector(a.getAttribute('href')));
  const pilula = document.createElement('span');
  pilula.className = 'nav-pilula';
  nav.append(pilula);
  let atual = null, travado = false, espera;

  function posicionar() {
    if (!atual) return;
    pilula.style.width = atual.offsetWidth + 'px';
    pilula.style.height = atual.offsetHeight + 'px';
    pilula.style.transform = `translate(${atual.offsetLeft}px, ${atual.offsetTop}px)`;
    pilula.style.opacity = 1;
  }

  function marcar(link) {
    if (link === atual) return;
    const antes = atual;
    if (atual) atual.classList.remove('ativo');
    atual = link;
    if (!link) { pilula.style.opacity = 0; return; }
    link.classList.add('ativo');
    if (!antes) {
      pilula.style.transition = 'none';
      posicionar();
      pilula.offsetWidth;
      pilula.style.transition = '';
    } else {
      posicionar();
    }
    nav.scrollTo({ left: link.offsetLeft - 16, behavior: 'smooth' });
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
  addEventListener('scroll', () => { if (travado) soltarDepois(); else verificar(); }, { passive: true });
  addEventListener('resize', posicionar);
  addEventListener('load', () => { posicionar(); verificar(); });
  verificar();
})();
