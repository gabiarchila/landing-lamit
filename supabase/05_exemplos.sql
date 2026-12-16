-- =====================================================================
-- LAMIT · Parte 5: dados de EXEMPLO para ver o sistema funcionando
-- Rode DEPOIS de criar a sua conta no site (precisa do seu perfil).
-- Supabase > SQL Editor > New query > cole > Run.
--
-- Tudo aqui leva a marca "(exemplo)" na descricao. Para apagar depois,
-- rode a Parte 5B (05b_apagar_exemplos.sql): ela apaga so o que tem a marca.
--
-- So da para criar eventos, tarefas e lancamentos: membros de exemplo
-- precisariam de contas de login de verdade, entao a lista de membros
-- mostra so quem realmente criou conta.
-- =====================================================================

-- Eventos (datas contadas a partir de hoje)
insert into public.eventos (titulo, descricao, tipo, papel, diretoria_id, inicio, fim, local, pede_presenca) values
  ('Capacitação: pitch em 3 minutos',
   'Como estruturar um pitch curto: problema, solução, prova e pedido. No fim, cada equipe apresenta e recebe feedback. (exemplo)',
   'capacitacao', 'organizacao', null, date_trunc('day', now()) + interval '2 days 19 hours', date_trunc('day', now()) + interval '2 days 21 hours', 'Auditório 2', true),
  ('Reunião semanal da Projetos',
   'Pauta: andamento dos projetos e editais abertos. Link fictício, só para teste. (exemplo)',
   'reuniao', 'organizacao', 5, date_trunc('day', now()) + interval '4 days 18 hours 30 minutes', date_trunc('day', now()) + interval '4 days 19 hours 30 minutes', 'https://meet.google.com/abc-defg-hij', true),
  ('Post: bastidores da capacitação',
   'Carrossel com fotos do evento. (exemplo)',
   'postagem', 'organizacao', 3, date_trunc('day', now()) + interval '3 days 12 hours', null, 'Instagram', false),
  ('Hackathon de Saúde Digital',
   'Equipes de 4 a 5 pessoas. Inscrição pelo formulário da organização. (exemplo)',
   'hackathon', 'convidado', null, date_trunc('day', now()) + interval '9 days 8 hours', date_trunc('day', now()) + interval '10 days 18 hours', 'Hub de Inovação', true),
  ('Semana de Inovação da faculdade',
   'Fomos convidados para um estande. (exemplo)',
   'evento', 'convidado', 4, date_trunc('day', now()) + interval '15 days 9 hours', date_trunc('day', now()) + interval '15 days 17 hours', 'Centro de Convenções', true),
  ('Reunião geral da liga',
   'Balanço do semestre e planejamento. (exemplo)',
   'reuniao', 'organizacao', null, date_trunc('day', now()) - interval '6 days' + interval '19 hours', date_trunc('day', now()) - interval '6 days' + interval '20 hours 30 minutes', 'Sala 104', true);

-- Tarefas (algumas livres, para testar "Pegar")
insert into public.tarefas (titulo, descricao, diretoria_id, so_diretores, prazo, status) values
  ('Dar a aula de pitch', 'Preparar os slides e o exemplo de pitch. (exemplo)', null, true, current_date + 2, 'a_fazer'),
  ('Ajudar a arrumar o auditório', 'Chegar 30 min antes para montar as cadeiras e testar o projetor. (exemplo)', null, false, current_date + 2, 'a_fazer'),
  ('Divulgar o hackathon nos grupos da turma', '(exemplo)', null, false, current_date + 6, 'a_fazer'),
  ('Montar a lista de presença', '(exemplo)', 1, false, current_date + 2, 'a_fazer'),
  ('Abrir o processo seletivo', 'Definir datas e o formulário. (exemplo)', 1, false, current_date + 20, 'fazendo'),
  ('Fazer o carrossel do Instagram', '(exemplo)', 3, false, current_date + 3, 'a_fazer'),
  ('Reservar o auditório', '(exemplo)', 4, false, current_date + 1, 'feito'),
  ('Pesquisar editais de fomento', '(exemplo)', 5, false, current_date + 12, 'a_fazer'),
  ('Relatório financeiro do mês', '(exemplo)', 2, false, current_date + 6, 'a_fazer');

-- Lancamentos de Financas, no nome do primeiro perfil (voce).
-- Os "confirmados" ficam sem conferente porque so existe uma conta por enquanto.
insert into public.transacoes (tipo, valor_centavos, categoria, descricao, data, status, lancado_por) values
  ('entrada', 150000, 'Patrocínio',   'Patrocínio da capacitação (exemplo)',     current_date - 20, 'confirmada', (select id from public.perfis order by criado_em limit 1)),
  ('saida',    32050, 'Materiais',    'Impressão de banners (exemplo)',          current_date - 12, 'confirmada', (select id from public.perfis order by criado_em limit 1)),
  ('entrada',  60000, 'Mensalidades', 'Mensalidades do mês (exemplo)',           current_date - 5,  'confirmada', (select id from public.perfis order by criado_em limit 1)),
  ('saida',     8990, 'Alimentação',  'Coffee break da reunião geral (exemplo)', current_date - 1,  'pendente',   (select id from public.perfis order by criado_em limit 1));
