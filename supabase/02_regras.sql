-- =====================================================================
-- LAMIT · Parte 2: regras de seguranca e cadastro por convite
-- Rode DEPOIS da Parte 1. Supabase > SQL Editor > New query > cole > Run.
--
-- ANTES DE RODAR: troque SEU_EMAIL_AQUI (no fim do arquivo) pelo e-mail
-- com que voce vai criar sua conta, tudo em minusculas.
--
-- Como funciona: cada tabela ja tem o "porteiro" (RLS) ligado e, sem
-- regra, ele barra todo mundo. Aqui escrevemos as regras ("policies")
-- que liberam so quem pode. Elas rodam dentro do banco: mesmo que alguem
-- burle o site, o banco recusa.
-- =====================================================================


-- =====================================================================
-- A. FUNCOES AJUDANTES: "quem e a pessoa logada?"
-- Pequenas perguntas que as regras usam o tempo todo.
-- auth.uid() = id de quem esta logado (vazio se ninguem estiver).
-- security definer = a funcao consegue ler a tabela vinculos mesmo
--   protegida (senao uma regra de vinculos precisaria ler vinculos,
--   que precisaria ler vinculos... um loop sem fim).
-- set search_path = '' = protecao contra um truque de sequestro de nomes;
--   por isso todo nome vem com "public." na frente.
-- =====================================================================

-- O vinculo ATIVO de quem esta logado (cargo, diretoria...)
create function public.meu_cargo() returns public.tipo_cargo
language sql stable security definer set search_path = '' as $$
  select cargo from public.vinculos where perfil_id = auth.uid() and ativo
$$;

create function public.minha_diretoria() returns smallint
language sql stable security definer set search_path = '' as $$
  select diretoria_id from public.vinculos where perfil_id = auth.uid() and ativo
$$;

-- E membro ativo da liga? (quem saiu e foi desativado perde tudo na hora)
create function public.sou_membro() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vinculos where perfil_id = auth.uid() and ativo)
$$;

-- Presidencia = presidente, vice e orientador (os "administradores")
create function public.sou_presidencia() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.meu_cargo() in ('presidente', 'vice', 'orientador'), false)
$$;

-- Diretor de alguma diretoria (presidente e vice tambem dirigem uma)
create function public.sou_diretor() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.meu_cargo() in ('diretor', 'presidente', 'vice'), false)
$$;

create function public.sou_vice() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.meu_cargo() = 'vice', false)
$$;

-- Ve informacoes de todas as diretorias? (todos menos ligantes)
create function public.vejo_tudo() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.meu_cargo() <> 'ligante', false)
$$;

-- Pode criar e editar coisas desta diretoria?
-- Presidencia: qualquer uma. Diretor: so a propria.
-- Coisas gerais da liga (diretoria vazia): presidencia ou diretor de Eventos.
create function public.posso_editar(d smallint) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.sou_presidencia()
      or (public.sou_diretor() and coalesce(d, 4) = public.minha_diretoria())
$$;

-- Faz parte de Financas? (ligantes de Financas e o vice)
create function public.sou_financas() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.minha_diretoria() = 2, false)
$$;

-- Pode ver os lancamentos? Financas e o presidente sempre (o presidente
-- so enxerga: nao lanca nem confere, porque nao e de Financas).
-- O orientador so com um pedido aprovado pelo vice e dentro do prazo.
create function public.posso_ver_financas() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.sou_financas()
      or coalesce(public.meu_cargo() = 'presidente', false)
      or (coalesce(public.meu_cargo() = 'orientador', false)
          and exists (select 1 from public.acesso_financas
                      where solicitante_id = auth.uid()
                        and status = 'aprovado'
                        and valido_ate > now()))
$$;

-- Pode confirmar lancamentos? O vice e o ligante conferente.
-- (a regra "nunca o proprio lancamento" ja esta na Parte 1)
create function public.posso_confirmar() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vinculos
                 where perfil_id = auth.uid() and ativo and diretoria_id = 2
                   and (cargo = 'vice' or pode_confirmar))
$$;


-- =====================================================================
-- B. CADASTRO POR CONVITE
-- Quando alguem cria conta, o Supabase grava em auth.users. Este
-- "gatilho" (trigger) roda logo depois: procura um convite com o e-mail.
-- Sem convite, da erro e a conta NAO e criada. Com convite, cria o
-- perfil e o vinculo com o cargo e a diretoria do convite.
-- =====================================================================
create function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c public.convites;
begin
  select * into c from public.convites
   where email = lower(new.email) and usado_em is null;

  if not found then
    raise exception 'Cadastro permitido apenas para membros convidados da LAMIT';
  end if;

  insert into public.perfis (id, nome)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data ->> 'nome'), ''),
                           split_part(new.email, '@', 1)));

  insert into public.vinculos (perfil_id, diretoria_id, cargo)
  values (new.id, c.diretoria_id, c.cargo);

  update public.convites set usado_em = now() where email = c.email;
  return new;
end $$;

create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.novo_usuario();


-- =====================================================================
-- C. TRAVAS DE COLUNA
-- As regras (policies) dizem QUAIS LINHAS cada um pode mexer. Mas as
-- vezes a pessoa pode mexer na linha, so que nao em todas as colunas
-- (ex.: o ligante pode pegar uma tarefa, mas nao mudar o titulo dela).
-- Essas travas rodam antes de salvar e recusam o que nao pode.
-- "current_user not in (...)" deixa passar quando e voce rodando pelo
-- painel do Supabase (para manutencao); pelo site, a trava vale sempre.
-- =====================================================================

-- Vinculos: presidencia muda cargo/diretoria/ativo; so o vice escolhe o conferente
create function public.trava_vinculos() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;

  if new.perfil_id <> old.perfil_id then
    raise exception 'Nao e possivel trocar o dono do vinculo';
  end if;
  if new.pode_confirmar is distinct from old.pode_confirmar and not public.sou_vice() then
    raise exception 'So o vice escolhe o ligante conferente';
  end if;
  if (new.cargo, new.diretoria_id, new.ativo, new.desde)
     is distinct from (old.cargo, old.diretoria_id, old.ativo, old.desde)
     and not public.sou_presidencia() then
    raise exception 'So a presidencia altera cargo, diretoria e status';
  end if;
  if new.pode_confirmar and (new.diretoria_id is distinct from 2 or new.cargo <> 'ligante') then
    raise exception 'O conferente precisa ser um ligante de Financas';
  end if;
  return new;
end $$;

create trigger trava_vinculos before update on public.vinculos
  for each row execute function public.trava_vinculos();

-- So um conferente por vez
create unique index um_conferente on public.vinculos (pode_confirmar) where pode_confirmar;


-- Tarefas: quem nao edita a diretoria so pode pegar, largar e mudar o status da propria tarefa
create function public.trava_tarefas() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if public.posso_editar(old.diretoria_id) then return new; end if;

  if (to_jsonb(new) - 'responsavel_id' - 'status') <> (to_jsonb(old) - 'responsavel_id' - 'status') then
    raise exception 'Voce so pode pegar a tarefa e atualizar o status dela';
  end if;
  if new.status <> old.status and new.responsavel_id is distinct from auth.uid() then
    raise exception 'So quem esta com a tarefa muda o status';
  end if;
  return new;
end $$;

create trigger trava_tarefas before update on public.tarefas
  for each row execute function public.trava_tarefas();


-- Transacoes: ao lancar, sempre nasce pendente e no nome de quem lancou.
-- Depois, so e possivel confirmar ou recusar (uma vez), nada mais muda.
create function public.trava_transacoes() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;

  if tg_op = 'INSERT' then
    new.status := 'pendente';
    new.lancado_por := auth.uid();
    new.lancado_em := now();
    new.confirmado_por := null;
    new.confirmado_em := null;
    return new;
  end if;

  if old.status <> 'pendente' then
    raise exception 'Este lancamento ja foi decidido. Para corrigir, lance um estorno';
  end if;
  if new.status not in ('confirmada', 'recusada') then
    raise exception 'So e possivel confirmar ou recusar';
  end if;
  if (to_jsonb(new) - 'status' - 'confirmado_por' - 'confirmado_em')
     <> (to_jsonb(old) - 'status' - 'confirmado_por' - 'confirmado_em') then
    raise exception 'Ao conferir, nao e possivel alterar o lancamento';
  end if;
  new.confirmado_por := auth.uid();   -- a regra da Parte 1 recusa se for quem lancou
  new.confirmado_em := now();
  return new;
end $$;

create trigger trava_transacoes before insert or update on public.transacoes
  for each row execute function public.trava_transacoes();


-- Pedidos de acesso a Financas: nascem pendentes; o vice decide uma vez.
-- Aprovado sem prazo definido vale 7 dias.
create function public.trava_acesso() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;

  if tg_op = 'INSERT' then
    new.solicitante_id := auth.uid();
    new.status := 'pendente';
    new.decidido_por := null;
    new.decidido_em := null;
    new.valido_ate := null;
    return new;
  end if;

  if old.status <> 'pendente' then
    raise exception 'Este pedido ja foi decidido';
  end if;
  if new.solicitante_id <> old.solicitante_id or new.motivo <> old.motivo then
    raise exception 'Nao e possivel alterar o pedido';
  end if;
  new.decidido_por := auth.uid();
  new.decidido_em := now();
  if new.status = 'aprovado' and new.valido_ate is null then
    new.valido_ate := now() + interval '7 days';
  end if;
  return new;
end $$;

create trigger trava_acesso before insert or update on public.acesso_financas
  for each row execute function public.trava_acesso();


-- Convites: grava quem convidou
create function public.trava_convites() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  new.email := lower(trim(new.email));
  new.criado_por := auth.uid();
  new.usado_em := null;
  return new;
end $$;

create trigger trava_convites before insert on public.convites
  for each row execute function public.trava_convites();


-- =====================================================================
-- D. AUDITORIA: grava automaticamente quem mudou o que, antes e depois
-- =====================================================================
create function public.registrar_auditoria() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  linha jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.auditoria (tabela, registro_id, acao, quem, antes, depois)
  values (tg_table_name,
          coalesce(linha ->> 'id', linha ->> 'perfil_id', linha ->> 'email'),
          lower(tg_op),
          auth.uid(),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;

create trigger auditar after insert or update or delete on public.vinculos
  for each row execute function public.registrar_auditoria();
create trigger auditar after insert or update or delete on public.convites
  for each row execute function public.registrar_auditoria();
create trigger auditar after insert or update or delete on public.transacoes
  for each row execute function public.registrar_auditoria();
create trigger auditar after insert or update or delete on public.acesso_financas
  for each row execute function public.registrar_auditoria();
create trigger auditar after insert or update or delete on public.dados_bancarios
  for each row execute function public.registrar_auditoria();


-- =====================================================================
-- E. AS REGRAS DE CADA TABELA (policies)
-- Formato: create policy "nome" on tabela for ACAO to authenticated
--   using (...)       -> quais linhas a pessoa enxerga / pode mexer
--   with check (...)  -> como a linha precisa ficar depois de salva
-- "authenticated" = so quem esta logado. Visitante (anon) nao tem regra
-- nenhuma, entao nao ve nada.
-- Sem regra de DELETE numa tabela = ninguem apaga nada nela pelo site.
-- =====================================================================

-- Diretorias: todo membro ve
create policy "membros veem diretorias" on public.diretorias
  for select to authenticated using (public.sou_membro());

-- Perfis: todo membro ve os perfis; cada um edita so o seu
create policy "membros veem perfis" on public.perfis
  for select to authenticated using (public.sou_membro());
create policy "cada um edita o proprio perfil" on public.perfis
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Vinculos: todo membro ve; presidencia edita os dos OUTROS (nunca o proprio)
create policy "membros veem vinculos" on public.vinculos
  for select to authenticated using (public.sou_membro());
create policy "presidencia edita vinculos dos outros" on public.vinculos
  for update to authenticated
  using (public.sou_presidencia() and perfil_id <> auth.uid())
  with check (public.sou_presidencia() and perfil_id <> auth.uid());

-- Convites: presidencia convida qualquer cargo; Administracao so ligantes
create policy "presidencia e administracao veem convites" on public.convites
  for select to authenticated
  using (public.sou_presidencia() or public.minha_diretoria() = 1);
create policy "presidencia e administracao convidam" on public.convites
  for insert to authenticated
  with check (public.sou_presidencia()
              or (public.minha_diretoria() = 1 and cargo = 'ligante'));
create policy "apagar convite ainda nao usado" on public.convites
  for delete to authenticated
  using (usado_em is null
         and (public.sou_presidencia() or (public.minha_diretoria() = 1 and cargo = 'ligante')));

-- Eventos: ligante ve os gerais e os da propria diretoria; quem nao e
-- ligante ve todos. Edita quem pode editar a diretoria do evento.
create policy "ver eventos" on public.eventos
  for select to authenticated
  using (public.sou_membro()
         and (diretoria_id is null or public.vejo_tudo() or diretoria_id = public.minha_diretoria()));
create policy "criar eventos" on public.eventos
  for insert to authenticated with check (public.posso_editar(diretoria_id));
create policy "editar eventos" on public.eventos
  for update to authenticated
  using (public.posso_editar(diretoria_id)) with check (public.posso_editar(diretoria_id));
create policy "apagar eventos" on public.eventos
  for delete to authenticated using (public.posso_editar(diretoria_id));

-- Presencas: todo membro ve quem confirmou; cada um responde so por si
create policy "ver presencas" on public.presencas
  for select to authenticated using (public.sou_membro());
create policy "confirmar a propria presenca" on public.presencas
  for insert to authenticated with check (perfil_id = auth.uid() and public.sou_membro());
create policy "mudar a propria resposta" on public.presencas
  for update to authenticated
  using (perfil_id = auth.uid()) with check (perfil_id = auth.uid());
create policy "apagar a propria resposta" on public.presencas
  for delete to authenticated using (perfil_id = auth.uid());

-- Tarefas: mesma visibilidade dos eventos. Quem edita a diretoria faz
-- tudo; o ligante pega uma tarefa livre (ou a sua) e atualiza o status.
create policy "ver tarefas" on public.tarefas
  for select to authenticated
  using (public.sou_membro()
         and (diretoria_id is null or public.vejo_tudo() or diretoria_id = public.minha_diretoria()));
create policy "criar tarefas" on public.tarefas
  for insert to authenticated with check (public.posso_editar(diretoria_id));
create policy "editar ou pegar tarefas" on public.tarefas
  for update to authenticated
  using (public.posso_editar(diretoria_id)
         or (public.sou_membro()
             and (diretoria_id is null or diretoria_id = public.minha_diretoria())
             and (responsavel_id is null or responsavel_id = auth.uid())
             and (not so_diretores or public.sou_diretor())))
  with check (public.posso_editar(diretoria_id)
              or responsavel_id is null or responsavel_id = auth.uid());
create policy "apagar tarefas" on public.tarefas
  for delete to authenticated using (public.posso_editar(diretoria_id));

-- Transacoes: ve quem pode ver financas; lanca quem e de Financas;
-- confere o vice ou o conferente. Ninguem apaga (nao ha regra de delete).
create policy "ver lancamentos" on public.transacoes
  for select to authenticated using (public.posso_ver_financas());
create policy "lancar" on public.transacoes
  for insert to authenticated with check (public.sou_financas());
create policy "conferir" on public.transacoes
  for update to authenticated
  using (public.posso_confirmar()) with check (public.posso_confirmar());

-- Pedidos de acesso: o orientador pede; o vice ve todos e decide
create policy "ver pedidos de acesso" on public.acesso_financas
  for select to authenticated using (solicitante_id = auth.uid() or public.sou_vice());
create policy "pedir acesso" on public.acesso_financas
  for insert to authenticated
  with check (coalesce(public.meu_cargo() = 'orientador', false));
create policy "decidir pedido" on public.acesso_financas
  for update to authenticated using (public.sou_vice()) with check (public.sou_vice());

-- Dados bancarios: so o vice, para tudo
create policy "so o vice" on public.dados_bancarios
  for all to authenticated using (public.sou_vice()) with check (public.sou_vice());

-- Auditoria: Financas o vice e o presidente veem; o resto, a presidencia
create policy "ver auditoria" on public.auditoria
  for select to authenticated
  using (case when tabela in ('transacoes', 'acesso_financas', 'dados_bancarios')
              then public.sou_vice() or coalesce(public.meu_cargo() = 'presidente', false)
              else public.sou_presidencia() end);


-- =====================================================================
-- F. O PRIMEIRO USUARIO
-- Ninguem pode te convidar ainda, entao o seu convite e criado aqui.
-- Troque SEU_EMAIL_AQUI pelo seu e-mail (minusculas) antes de rodar.
-- Presidente da diretoria de Administracao (id 1).
-- =====================================================================
insert into public.convites (email, diretoria_id, cargo)
values ('SEU_EMAIL_AQUI', 1, 'presidente');
