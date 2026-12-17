/* Camada de dados do sistema LAMIT.
   O resto do site so conversa com window.Dados. Existem duas versoes:
   - Supabase: o banco de verdade (quando o site esta no GitHub Pages);
   - Demo: dados de mentira na memoria (na previa, que nao acessa a internet).
   As regras de seguranca de verdade ficam no banco (Partes 2 e 3 do SQL);
   aqui o site so esconde botoes que a pessoa nao poderia usar. */

const SUPABASE_URL = 'https://xubopciraxkjutlfsvze.supabase.co';
const SUPABASE_CHAVE = 'sb_publishable_CcQ9nebcTphbMjr79lHhzw_VtqFDtvj';   // chave publica: pode ficar no site
const DEMO = !location.hostname.endsWith('github.io');
const MINUTOS_SENHA = 15;
const DIAS_PASSADOS = 120;                 // a agenda busca eventos a partir de quantos dias atras

const DIRETORIAS = { 1: 'Administração', 2: 'Finanças', 3: 'Comunicação', 4: 'Eventos', 5: 'Projetos' };
const CARGOS = { ligante: 'Ligante', diretor: 'Diretor(a)', presidente: 'Presidente', vice: 'Vice-presidente', orientador: 'Orientador(a)' };

/* ------------------------------------------------------------------ Supabase */
function criarSupabase() {
  // "manter conectado": marcado guarda o login no aparelho (localStorage);
  // desmarcado guarda so ate fechar o navegador (sessionStorage)
  const manter = () => { try { return localStorage.getItem('lamit-manter') !== '0'; } catch { return false; } };
  const armazem = {
    getItem: k => { try { return localStorage.getItem(k) ?? sessionStorage.getItem(k); } catch { return null; } },
    setItem: (k, v) => { try { const [a, b] = manter() ? [localStorage, sessionStorage] : [sessionStorage, localStorage]; a.setItem(k, v); b.removeItem(k); } catch {} },
    removeItem: k => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch {} }
  };
  const sb = supabase.createClient(SUPABASE_URL, SUPABASE_CHAVE, { auth: { storage: armazem } });
  const pagina = location.origin + location.pathname;
  let email = null;

  // traduz os erros mais comuns para portugues
  function erro(e) {
    const m = (e && e.message) || String(e);
    if (/Invalid login credentials/i.test(m)) return new Error('E-mail ou senha incorretos.');
    if (/Email not confirmed/i.test(m)) return new Error('Confirme seu e-mail antes de entrar (veja sua caixa de entrada).');
    if (/Database error saving new user|convidados/i.test(m)) return new Error('Não encontramos um convite para este e-mail. Fale com a presidência.');
    if (/Password should be at least/i.test(m)) return new Error('A senha precisa ter pelo menos 6 caracteres.');
    if (/rate limit|too many/i.test(m)) return new Error('Muitas tentativas seguidas. Espere alguns minutos e tente de novo.');
    if (/row-level security|permission denied/i.test(m)) return new Error('Você não tem permissão para isso.');
    if (/Failed to fetch|NetworkError/i.test(m)) return new Error('Sem conexão com o servidor. Confira sua internet.');
    return new Error(m.replace(/^.*?ERROR:\s*/, ''));
  }
  const ok = async p => { const { data, error } = await p; if (error) throw erro(error); return data; };
  // update/delete barrados pelas regras nao dao erro, so nao mudam nada: conferimos
  const mudou = async p => { const d = await ok(p.select()); if (!d || !d.length) throw new Error('Você não tem permissão para isso.'); return d[0]; };
  const umVinculo = v => (Array.isArray(v) ? v[0] : v) || null;

  return {
    demo: false,
    async iniciar(aoMudar) {
      sb.auth.onAuthStateChange((evento, sessao) => {
        email = sessao?.user?.email || null;
        setTimeout(() => aoMudar(evento, !!sessao));        // fora do callback, como pede a biblioteca
      });
      const { data } = await sb.auth.getSession();
      email = data.session?.user?.email || null;
      return !!data.session;
    },
    entrar(e, s, ficar = true) {
      try { localStorage.setItem('lamit-manter', ficar ? '1' : '0'); } catch {}
      return ok(sb.auth.signInWithPassword({ email: e.trim().toLowerCase(), password: s }));
    },
    async cadastrar(nome, e, s) {
      const d = await ok(sb.auth.signUp({ email: e.trim().toLowerCase(), password: s, options: { data: { nome }, emailRedirectTo: pagina } }));
      return { precisaConfirmar: !d.session };
    },
    esqueci: e => ok(sb.auth.resetPasswordForEmail(e.trim().toLowerCase(), { redirectTo: pagina })),
    novaSenha: s => ok(sb.auth.updateUser({ password: s })),
    // trocar a senha logado: confere a senha atual antes
    async trocarSenha(atual, nova) {
      const { error } = await sb.auth.signInWithPassword({ email, password: atual });
      if (error) throw new Error(/Invalid login/i.test(error.message) ? 'A senha atual está incorreta.' : erro(error).message);
      return ok(sb.auth.updateUser({ password: nova }));
    },
    sair: () => sb.auth.signOut(),

    async eu() {
      const { data } = await sb.auth.getUser();
      if (!data.user) return null;
      const p = await ok(sb.from('perfis').select('*, vinculos(*)').eq('id', data.user.id).maybeSingle());
      if (!p) return { id: data.user.id, email: data.user.email, nome: data.user.email, vinculo: null };
      return { ...p, email: data.user.email, vinculo: umVinculo(p.vinculos) };
    },
    // o "cracha" (token) diz quando a senha foi digitada; o banco confere a mesma coisa
    async senhaValidaAte() {
      const { data } = await sb.auth.getSession();
      const t = data.session?.access_token;
      if (!t) return 0;
      try {
        const corpo = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        const ts = Math.max(0, ...(corpo.amr || []).filter(a => a.method === 'password').map(a => a.timestamp));
        return ts ? (ts + MINUTOS_SENHA * 60) * 1000 : 0;
      } catch { return 0; }
    },
    confirmarSenha: s => ok(sb.auth.signInWithPassword({ email, password: s })),

    async membros() {
      const l = await ok(sb.from('perfis').select('*, vinculos(*)').order('nome'));
      return l.map(p => ({ ...p, vinculo: umVinculo(p.vinculos) }));
    },
    salvarPerfil: (id, d) => mudou(sb.from('perfis').update(d).eq('id', id)),
    salvarVinculo: (id, d) => mudou(sb.from('vinculos').update(d).eq('perfil_id', id)),

    eventos: () => {
      const desde = new Date(Date.now() - DIAS_PASSADOS * 864e5).toISOString();     // o calendario mostra os ultimos meses tambem
      return ok(sb.from('eventos').select('*, presencas(perfil_id, resposta)').gte('inicio', desde).order('inicio'));
    },
    salvarEvento: ({ id, ...e }) => id ? mudou(sb.from('eventos').update(e).eq('id', id)) : ok(sb.from('eventos').insert(e)),
    apagarEvento: id => mudou(sb.from('eventos').delete().eq('id', id)),
    async responder(eventoId, perfilId, resposta) {
      if (!resposta) return ok(sb.from('presencas').delete().eq('evento_id', eventoId).eq('perfil_id', perfilId));
      return ok(sb.from('presencas').upsert({ evento_id: eventoId, perfil_id: perfilId, resposta, respondido_em: new Date().toISOString() }));
    },

    tarefas: () => ok(sb.from('tarefas').select('*').order('prazo', { nullsFirst: false }).order('id')),
    salvarTarefa: ({ id, ...t }) => id ? mudou(sb.from('tarefas').update(t).eq('id', id)) : ok(sb.from('tarefas').insert(t)),
    apagarTarefa: id => mudou(sb.from('tarefas').delete().eq('id', id)),

    convites: () => ok(sb.from('convites').select('*').order('criado_em', { ascending: false })),
    criarConvite: c => ok(sb.from('convites').insert(c)),
    apagarConvite: e => mudou(sb.from('convites').delete().eq('email', e)),

    transacoes: () => ok(sb.from('transacoes').select('*').order('data', { ascending: false }).order('id', { ascending: false })),
    lancar: t => ok(sb.from('transacoes').insert(t)),
    decidir: (id, status) => mudou(sb.from('transacoes').update({ status }).eq('id', id)),

    pedidos: () => ok(sb.from('acesso_financas').select('*').order('criado_em', { ascending: false })),
    pedirAcesso: motivo => ok(sb.from('acesso_financas').insert({ motivo })),
    decidirPedido: (id, status) => mudou(sb.from('acesso_financas').update({ status }).eq('id', id))
  };
}

/* ------------------------------------------------------------------ Demonstracao */
function criarDemo() {
  const hoje = new Date();
  const dia = (d, h = 19, m = 0) => { const x = new Date(hoje); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); return x.toISOString(); };
  const data = d => { const x = new Date(hoje); x.setDate(x.getDate() + d); return x.toLocaleDateString('sv'); };
  const p = (id, nome, cargo, diretoria_id, extra = {}) => ({ id, nome, email: id + '@exemplo.com', telefone: '', curso: 'Medicina', periodo: 4, bio: '', vinculo: { perfil_id: id, cargo, diretoria_id, pode_confirmar: false, ativo: true, desde: '2025-03-01', ...extra } });

  const db = {
    perfis: [
      p('ana', 'Ana Ribeiro', 'presidente', 1),
      p('bruno', 'Bruno Costa', 'vice', 2),
      p('carla', 'Prof.ª Carla Nunes', 'orientador', null),
      p('diego', 'Diego Martins', 'diretor', 4),
      p('elisa', 'Elisa Prado', 'diretor', 3),
      p('iara', 'Iara Souza', 'diretor', 5),
      p('felipe', 'Felipe Lima', 'ligante', 2, { pode_confirmar: true }),
      p('gabi', 'Gabriela Alves', 'ligante', 2),
      p('hugo', 'Hugo Ferreira', 'ligante', 5),
      p('julia', 'Júlia Mendes', 'ligante', 3),
      p('lucas', 'Lucas Rocha', 'ligante', 1)
    ],
    eventos: [
      { id: 1, titulo: 'Capacitação: pitch em 3 minutos', descricao: 'Como estruturar um pitch curto para bancas de hackathon: problema, solução, prova e pedido. No fim, cada equipe apresenta o próprio pitch e recebe feedback dos diretores.', tipo: 'capacitacao', papel: 'organizacao', diretoria_id: null, inicio: dia(2, 19), fim: dia(2, 21), local: 'Auditório 2', pede_presenca: true },
      { id: 2, titulo: 'Reunião semanal da Projetos', descricao: 'Pauta: andamento dos projetos, editais abertos e quem apresenta na próxima semana. (Link de exemplo, só para a demonstração.)', tipo: 'reuniao', papel: 'organizacao', diretoria_id: 5, inicio: dia(4, 18, 30), fim: dia(4, 19, 30), local: 'https://meet.google.com/abc-defg-hij', pede_presenca: true, apresentador_id: 'hugo' },
      { id: 3, titulo: 'Hackathon de Saúde Digital: soluções para o SUS com inteligência artificial', descricao: 'Equipes de 4 a 5 pessoas. Inscrição pelo formulário da organização.', tipo: 'hackathon', papel: 'convidado', diretoria_id: null, inicio: dia(9, 8), fim: dia(10, 18), local: 'Hub de Inovação', pede_presenca: true },
      { id: 4, titulo: 'Post: bastidores da capacitação', descricao: 'Carrossel com fotos do evento.', tipo: 'postagem', papel: 'organizacao', diretoria_id: 3, inicio: dia(3, 12), fim: null, local: 'Instagram', pede_presenca: false },
      { id: 6, titulo: 'Reunião geral da liga', descricao: 'Balanço do semestre e planejamento.', tipo: 'reuniao', papel: 'organizacao', diretoria_id: null, inicio: dia(-6, 19), fim: dia(-6, 20, 30), local: 'Sala 104', pede_presenca: true },
      { id: 7, titulo: 'Post: chamada para o hackathon', descricao: '', tipo: 'postagem', papel: 'organizacao', diretoria_id: 3, inicio: dia(6, 12), fim: null, local: 'Instagram', pede_presenca: false },
      { id: 8, titulo: 'Capacitação: Git e GitHub', descricao: 'Para quem nunca usou. Levar notebook.', tipo: 'capacitacao', papel: 'organizacao', diretoria_id: null, inicio: dia(23, 19), fim: dia(23, 21), local: 'Laboratório 3', pede_presenca: true },
      { id: 5, titulo: 'Semana de Inovação da faculdade', descricao: 'Fomos convidados para um estande.', tipo: 'evento', papel: 'convidado', diretoria_id: 4, inicio: dia(15, 9), fim: dia(15, 17), local: 'Centro de Convenções', pede_presenca: true }
    ],
    presencas: [
      { evento_id: 1, perfil_id: 'diego', resposta: 'vou' }, { evento_id: 1, perfil_id: 'julia', resposta: 'vou' },
      { evento_id: 1, perfil_id: 'hugo', resposta: 'nao_vou' }, { evento_id: 3, perfil_id: 'iara', resposta: 'vou' }
    ],
    tarefas: [
      { id: 1, titulo: 'Reservar o auditório', diretoria_id: 4, evento_id: 1, so_diretores: false, prazo: data(1), status: 'feito', responsavel_id: 'diego' },
      { id: 2, titulo: 'Dar a aula de pitch', diretoria_id: null, evento_id: 1, so_diretores: true, prazo: data(2), status: 'a_fazer', responsavel_id: null },
      { id: 3, titulo: 'Montar a lista de presença', diretoria_id: 1, evento_id: 1, so_diretores: false, prazo: data(2), status: 'a_fazer', responsavel_id: null },
      { id: 9, titulo: 'Ajudar a arrumar o auditório antes da capacitação', descricao: 'Chegar 30 min antes para montar cadeiras e testar o projetor.', diretoria_id: null, evento_id: 1, so_diretores: false, prazo: data(2), status: 'a_fazer', responsavel_id: null },
      { id: 10, titulo: 'Divulgar o hackathon nos grupos da turma', diretoria_id: null, evento_id: 3, so_diretores: false, prazo: data(6), status: 'a_fazer', responsavel_id: null },
      { id: 4, titulo: 'Fazer o carrossel do Instagram', diretoria_id: 3, evento_id: 4, so_diretores: false, prazo: data(3), status: 'fazendo', responsavel_id: 'julia' },
      { id: 5, titulo: 'Preparar a apresentação da reunião', diretoria_id: 5, evento_id: 2, so_diretores: false, prazo: data(4), status: 'a_fazer', responsavel_id: 'hugo' },
      { id: 6, titulo: 'Pesquisar editais de fomento', diretoria_id: 5, so_diretores: false, prazo: data(12), status: 'a_fazer', responsavel_id: null },
      { id: 7, titulo: 'Relatório financeiro do mês', diretoria_id: 2, so_diretores: false, prazo: data(6), status: 'fazendo', responsavel_id: 'gabi' },
      { id: 8, titulo: 'Abrir o processo seletivo', diretoria_id: 1, so_diretores: false, prazo: data(20), status: 'a_fazer', responsavel_id: 'lucas' }
    ],
    convites: [{ email: 'novo.ligante@exemplo.com', diretoria_id: 3, cargo: 'ligante', criado_em: dia(-2), usado_em: null }],
    transacoes: [
      { id: 1, tipo: 'entrada', valor_centavos: 150000, categoria: 'Patrocínio', descricao: 'Patrocínio da capacitação', data: data(-20), status: 'confirmada', lancado_por: 'gabi', confirmado_por: 'felipe' },
      { id: 2, tipo: 'saida', valor_centavos: 32050, categoria: 'Materiais', descricao: 'Impressão de banners', data: data(-12), status: 'confirmada', lancado_por: 'felipe', confirmado_por: 'bruno' },
      { id: 3, tipo: 'entrada', valor_centavos: 60000, categoria: 'Mensalidades', descricao: 'Mensalidades de março', data: data(-5), status: 'confirmada', lancado_por: 'bruno', confirmado_por: 'felipe' },
      { id: 4, tipo: 'saida', valor_centavos: 8990, categoria: 'Alimentação', descricao: 'Coffee break da reunião geral', data: data(-1), status: 'pendente', lancado_por: 'gabi', confirmado_por: null },
      { id: 5, tipo: 'saida', valor_centavos: 4500, categoria: 'Transporte', descricao: 'Uber até o Hub de Inovação', data: data(-1), status: 'recusada', lancado_por: 'gabi', confirmado_por: 'bruno' }
    ],
    pedidos: [{ id: 1, solicitante_id: 'carla', motivo: 'Conferir o patrocínio antes da prestação de contas.', status: 'pendente', criado_em: dia(-1), valido_ate: null }]
  };
  let euId = 'ana', logado = false, senhaEm = 0, seq = 100, aoMudar = () => {};
  const copia = x => JSON.parse(JSON.stringify(x));
  // finge uma internet um pouco lenta, para dar para ver a coruja de "carregando"
  const espera = x => new Promise(r => setTimeout(() => r(copia(x)), 600));
  const eu = () => db.perfis.find(x => x.id === euId);

  return {
    demo: true,
    personas: () => db.perfis.map(x => ({ id: x.id, nome: x.nome, cargo: x.vinculo.cargo, diretoria_id: x.vinculo.diretoria_id })),
    verComo(id) { euId = id; senhaEm = 0; aoMudar('SIGNED_IN', true); },
    async iniciar(f) { aoMudar = f; return logado; },
    async entrar(e, s) { if (!e || !s) throw new Error('Preencha e-mail e senha.'); logado = true; senhaEm = Date.now(); aoMudar('SIGNED_IN', true); },
    async cadastrar() { return { precisaConfirmar: true }; },
    async esqueci() {},
    async novaSenha() {},
    async trocarSenha(atual) { if (!atual) throw new Error('Digite sua senha atual.'); },
    async sair() { logado = false; aoMudar('SIGNED_OUT', false); },
    eu: async () => espera(eu()),
    senhaValidaAte: async () => senhaEm ? senhaEm + MINUTOS_SENHA * 6e4 : 0,
    async confirmarSenha(s) { if (!s) throw new Error('Digite sua senha.'); senhaEm = Date.now(); },

    membros: async () => espera([...db.perfis].sort((a, b) => a.nome.localeCompare(b.nome))),
    async salvarPerfil(id, d) { Object.assign(db.perfis.find(x => x.id === id), d); },
    async salvarVinculo(id, d) {
      if (d.pode_confirmar) db.perfis.forEach(x => { x.vinculo.pode_confirmar = false; });
      Object.assign(db.perfis.find(x => x.id === id).vinculo, d);
    },

    eventos: async () => espera([...db.eventos].sort((a, b) => a.inicio.localeCompare(b.inicio))
      .map(e => ({ ...e, presencas: db.presencas.filter(r => r.evento_id === e.id) }))),
    async salvarEvento(e) { if (e.id) Object.assign(db.eventos.find(x => x.id === e.id), e); else db.eventos.push({ ...e, id: ++seq }); },
    async apagarEvento(id) { db.eventos = db.eventos.filter(x => x.id !== id); },
    async responder(evento_id, perfil_id, resposta) {
      db.presencas = db.presencas.filter(r => !(r.evento_id === evento_id && r.perfil_id === perfil_id));
      if (resposta) db.presencas.push({ evento_id, perfil_id, resposta });
    },

    tarefas: async () => espera(db.tarefas),
    async salvarTarefa(t) { if (t.id) Object.assign(db.tarefas.find(x => x.id === t.id), t); else db.tarefas.push({ status: 'a_fazer', ...t, id: ++seq }); },
    async apagarTarefa(id) { db.tarefas = db.tarefas.filter(x => x.id !== id); },

    convites: async () => espera(db.convites),
    async criarConvite(c) { if (db.convites.some(x => x.email === c.email)) throw new Error('Já existe um convite para este e-mail.'); db.convites.unshift({ ...c, criado_em: new Date().toISOString(), usado_em: null }); },
    async apagarConvite(e) { db.convites = db.convites.filter(x => x.email !== e); },

    transacoes: async () => espera([...db.transacoes].sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id)),
    async lancar(t) { db.transacoes.push({ ...t, id: ++seq, status: 'pendente', lancado_por: euId, confirmado_por: null }); },
    async decidir(id, status) {
      const t = db.transacoes.find(x => x.id === id);
      if (t.lancado_por === euId) throw new Error('Quem lançou não pode conferir o próprio lançamento.');
      Object.assign(t, { status, confirmado_por: euId });
    },

    pedidos: async () => espera(db.pedidos),
    async pedirAcesso(motivo) { db.pedidos.unshift({ id: ++seq, solicitante_id: euId, motivo, status: 'pendente', criado_em: new Date().toISOString(), valido_ate: null }); },
    async decidirPedido(id, status) {
      Object.assign(db.pedidos.find(x => x.id === id), { status, valido_ate: status === 'aprovado' ? new Date(Date.now() + 7 * 864e5).toISOString() : null });
    }
  };
}

window.Dados = DEMO ? criarDemo() : criarSupabase();
Object.assign(window, { DIRETORIAS, CARGOS, MINUTOS_SENHA, DIAS_PASSADOS });
