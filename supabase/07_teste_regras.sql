-- =====================================================================
-- LAMIT · Parte 7: TESTE das regras do banco
-- Supabase > SQL Editor > New query > cole tudo > Run.
--
-- O que faz: cria pessoas de mentira (uma de cada cargo), finge ser cada
-- uma e confere o que ela consegue ver e fazer. No fim DESFAZ TUDO: nenhuma
-- pessoa, evento, tarefa ou lancamento de teste fica salvo.
-- O resultado aparece embaixo, numa tabela: cada linha e um teste, com
-- "ok" ou "FALHOU". Se algo falhar, me mande a linha.
--
-- Rode de novo sempre que mudar alguma regra (um SQL novo), para ter
-- certeza de que nada quebrou.
-- =====================================================================

create temp table if not exists resultado_teste (n int, teste text, resultado text, detalhe text);
truncate resultado_teste;

-- Finge ser uma pessoa logada. "senha_ha" = ha quantos minutos ela digitou a senha.
create or replace function pg_temp.como(pessoa uuid, senha_ha int default 1) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', json_build_object(
    'sub', pessoa, 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint - senha_ha * 60))
  )::text, true);
  set local role authenticated;
end $$;

-- Volta a ser o dono do banco (sem regras), para preparar os dados.
create or replace function pg_temp.dono() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Quantas linhas um comando ve ou muda.
create or replace function pg_temp.conta(comando text) returns int language plpgsql as $$
declare n int;
begin
  if comando ~* '^\s*select' then execute 'select count(*) from (' || comando || ') x' into n;
  else execute 'with x as (' || comando || ') select count(*) from x' into n; end if;
  return n;
exception when others then return -1;
end $$;

-- Tenta um comando: devolve 'deixou' ou 'barrou'.
create or replace function pg_temp.tenta(comando text) returns text language plpgsql as $$
begin
  execute comando;
  return 'deixou';
exception when others then return 'barrou';
end $$;

do $$
declare
  res text[] := '{}';
  pres uuid := gen_random_uuid(); vice uuid := gen_random_uuid(); ori uuid := gen_random_uuid();
  dir_ev uuid := gen_random_uuid(); lig_fin uuid := gen_random_uuid(); lig_conf uuid := gen_random_uuid();
  lig_proj uuid := gen_random_uuid(); lig_com uuid := gen_random_uuid();
  t_geral bigint; t_ev bigint; lanc bigint; lanc_vice bigint; pedido bigint;
  n int; x text; validade timestamptz;
begin
  begin
    -- ---------------------------------------------------------- preparar
    insert into public.convites (email, diretoria_id, cargo) values
      ('t-pres@teste.lamit', 1, 'presidente'), ('t-vice@teste.lamit', 2, 'vice'), ('t-ori@teste.lamit', null, 'orientador'),
      ('t-direv@teste.lamit', 4, 'diretor'), ('t-ligfin@teste.lamit', 2, 'ligante'), ('t-ligconf@teste.lamit', 2, 'ligante'),
      ('t-ligproj@teste.lamit', 5, 'ligante'), ('t-ligcom@teste.lamit', 3, 'ligante');
    insert into auth.users (id, email, raw_user_meta_data) values
      (pres, 't-pres@teste.lamit', '{"nome":"Teste Presidente"}'), (vice, 't-vice@teste.lamit', '{"nome":"Teste Vice"}'),
      (ori, 't-ori@teste.lamit', '{"nome":"Teste Orientador"}'), (dir_ev, 't-direv@teste.lamit', '{"nome":"Teste Diretor Eventos"}'),
      (lig_fin, 't-ligfin@teste.lamit', '{"nome":"Teste Ligante Financas"}'), (lig_conf, 't-ligconf@teste.lamit', '{"nome":"Teste Conferente"}'),
      (lig_proj, 't-ligproj@teste.lamit', '{"nome":"Teste Ligante Projetos"}'), (lig_com, 't-ligcom@teste.lamit', '{"nome":"Teste Ligante Comunicacao"}');
    update public.vinculos set pode_confirmar = true where perfil_id = lig_conf;

    insert into public.eventos (titulo, tipo, papel, diretoria_id, inicio) values
      ('TESTE postagem', 'postagem', 'organizacao', 3, now() + interval '1 day'),
      ('TESTE reuniao da Administracao', 'reuniao', 'organizacao', 1, now() + interval '1 day');
    insert into public.tarefas (titulo, diretoria_id) values ('TESTE tarefa geral', null) returning id into t_geral;
    insert into public.tarefas (titulo, diretoria_id) values ('TESTE tarefa de Eventos', 4) returning id into t_ev;

    -- ---------------------------------------------------------- protecao ligada
    select count(*) into n from pg_class
     where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity;
    res := res || array['Todas as tabelas estao com a protecao por linha (RLS) ligada', (n = 0)::text,
                        case when n = 0 then 'todas' else n || ' sem protecao' end];

    -- ---------------------------------------------------------- cadastro
    x := pg_temp.tenta($q$insert into auth.users (email) values ('t-sem-convite@teste.lamit')$q$);
    res := res || array['Quem nao foi convidado nao consegue criar conta', (x = 'barrou')::text, x];

    -- ---------------------------------------------------------- financas
    perform pg_temp.como(lig_proj);
    n := pg_temp.conta('select 1 from public.transacoes');
    x := pg_temp.tenta($q$insert into public.transacoes (tipo, valor_centavos, categoria, descricao, data) values ('saida', 100, 'Outros', 'teste', current_date)$q$);
    perform pg_temp.dono();
    res := res || array['Ligante de Projetos nao ve nem lanca financas', (n = 0 and x = 'barrou')::text, 've ' || n || ' / lancar: ' || x];

    perform pg_temp.como(lig_fin, 20);
    x := pg_temp.tenta($q$insert into public.transacoes (tipo, valor_centavos, categoria, descricao, data) values ('saida', 100, 'Outros', 'teste', current_date)$q$);
    perform pg_temp.dono();
    res := res || array['Financas com a senha digitada ha 20 min nao lanca', (x = 'barrou')::text, x];

    perform pg_temp.como(lig_fin);
    insert into public.transacoes (tipo, valor_centavos, categoria, descricao, data) values ('saida', 2500, 'Materiais', 'TESTE lancamento', current_date) returning id into lanc;
    n := pg_temp.conta(format('update public.transacoes set status = %L where id = %s returning 1', 'confirmada', lanc));
    perform pg_temp.dono();
    res := res || array['Ligante de Financas lanca, mas nao confirma o proprio', (lanc is not null and n <> 1)::text, 'confirmou ' || n];

    perform pg_temp.como(lig_conf);
    n := pg_temp.conta(format('update public.transacoes set status = %L where id = %s returning 1', 'confirmada', lanc));
    perform pg_temp.dono();
    res := res || array['O conferente confirma o lancamento de outra pessoa', (n = 1)::text, 'confirmou ' || n];

    perform pg_temp.como(lig_fin);
    x := pg_temp.tenta(format('update public.transacoes set valor_centavos = 1 where id = %s', lanc));
    n := pg_temp.conta(format('delete from public.transacoes where id = %s returning 1', lanc));
    perform pg_temp.dono();
    res := res || array['Lancamento confirmado nao muda nem e apagado', ((select valor_centavos from public.transacoes where id = lanc) = 2500)::text, 'valor continua R$ ' || round((select valor_centavos from public.transacoes where id = lanc) / 100.0, 2)::text || ' / apagou ' || n];

    perform pg_temp.como(vice);
    insert into public.transacoes (tipo, valor_centavos, categoria, descricao, data) values ('entrada', 900, 'Outros', 'TESTE do vice', current_date) returning id into lanc_vice;
    x := pg_temp.tenta(format('update public.transacoes set status = %L where id = %s', 'confirmada', lanc_vice));
    perform pg_temp.dono();
    res := res || array['O vice lanca, mas nao confirma o proprio', ((select status from public.transacoes where id = lanc_vice) = 'pendente')::text, (select status::text from public.transacoes where id = lanc_vice)];

    perform pg_temp.como(pres);
    n := pg_temp.conta('select 1 from public.transacoes');
    x := pg_temp.tenta($q$insert into public.transacoes (tipo, valor_centavos, categoria, descricao, data) values ('saida', 100, 'Outros', 'teste', current_date)$q$);
    perform pg_temp.dono();
    res := res || array['O presidente ve as financas, mas nao lanca', (n > 0 and x = 'barrou')::text, 've ' || n || ' / lancar: ' || x];

    -- ---------------------------------------------------------- orientador
    perform pg_temp.como(ori);
    n := pg_temp.conta('select 1 from public.transacoes');
    insert into public.acesso_financas (motivo) values ('TESTE') returning id into pedido;
    perform pg_temp.dono();
    res := res || array['Orientador sem autorizacao nao ve as financas', (n = 0)::text, 've ' || n];

    perform pg_temp.como(vice);
    update public.acesso_financas set status = 'aprovado', valido_ate = '2030-01-01' where id = pedido;
    perform pg_temp.dono();
    select valido_ate into validade from public.acesso_financas where id = pedido;
    res := res || array['A autorizacao do orientador vale 7 dias (nem se o vice mandar outra data)',
                        (validade between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour')::text, coalesce(validade::date::text, 'vazio')];

    perform pg_temp.como(ori);
    n := pg_temp.conta('select 1 from public.transacoes');
    perform pg_temp.dono();
    res := res || array['Orientador autorizado ve as financas', (n > 0)::text, 've ' || n];

    perform pg_temp.como(lig_fin);
    n := pg_temp.conta('select 1 from public.dados_bancarios');
    perform pg_temp.dono();
    res := res || array['Dados bancarios: so o vice (ligante de Financas nao ve)', (n = 0)::text, 've ' || n];

    -- ---------------------------------------------------------- agenda
    perform pg_temp.como(lig_proj);
    n := pg_temp.conta($q$select 1 from public.eventos where titulo like 'TESTE%'$q$);
    perform pg_temp.dono();
    res := res || array['Ligante de Projetos nao ve a postagem nem a reuniao da Administracao', (n = 0)::text, 've ' || n];

    perform pg_temp.como(lig_com);
    n := pg_temp.conta($q$select 1 from public.eventos where titulo = 'TESTE postagem'$q$);
    perform pg_temp.dono();
    res := res || array['Ligante de Comunicacao ve a postagem', (n = 1)::text, 've ' || n];

    perform pg_temp.como(dir_ev);
    x := pg_temp.tenta($q$insert into public.eventos (titulo, tipo, papel, diretoria_id, inicio) values ('TESTE', 'evento', 'organizacao', 1, now())$q$);
    perform pg_temp.dono();
    res := res || array['Diretor de Eventos nao cria evento na Administracao', (x = 'barrou')::text, x];

    -- ---------------------------------------------------------- tarefas
    perform pg_temp.como(lig_proj);
    n := pg_temp.conta(format('update public.tarefas set responsavel_id = %L where id = %s returning 1', lig_proj, t_geral));
    x := pg_temp.tenta(format('update public.tarefas set titulo = %L where id = %s', 'mudei', t_geral));
    perform pg_temp.dono();
    res := res || array['Ligante pega uma tarefa geral, mas nao muda o titulo', (n = 1 and x = 'barrou')::text, 'pegou ' || n || ' / mudar titulo: ' || x];

    perform pg_temp.como(dir_ev);
    x := pg_temp.tenta(format('update public.tarefas set diretoria_id = 1 where id = %s', t_ev));
    perform pg_temp.dono();
    res := res || array['Diretor de Eventos nao move tarefa para a Administracao', (coalesce((select diretoria_id from public.tarefas where id = t_ev), 0) = 4)::text, x];

    -- ---------------------------------------------------------- membros e convites
    perform pg_temp.como(lig_proj);
    n := pg_temp.conta(format('update public.vinculos set cargo = %L where perfil_id = %L returning 1', 'presidente', lig_proj));
    perform pg_temp.dono();
    res := res || array['Ligante nao muda o proprio cargo', ((select cargo from public.vinculos where perfil_id = lig_proj) = 'ligante')::text, 'mudou ' || greatest(n, 0)];

    perform pg_temp.como(lig_proj);
    n := pg_temp.conta('select 1 from public.convites');
    perform pg_temp.dono();
    res := res || array['Ligante de Projetos nao ve os convites', (n = 0)::text, 've ' || n];

    raise exception 'desfazer';                 -- desfaz tudo o que o teste criou
  exception when others then
    perform pg_temp.dono();
    if sqlerrm <> 'desfazer' then res := res || array['O teste parou no meio', 'false', sqlerrm]; end if;
  end;

  for i in 1 .. array_length(res, 1) / 3 loop
    insert into resultado_teste values (i, res[i * 3 - 2], case when res[i * 3 - 1] = 'true' then 'ok' else 'FALHOU' end, res[i * 3]);
  end loop;
end $$;

select n as "nº", teste, resultado, detalhe from resultado_teste order by n;
