-- =====================================================================
-- LAMIT · Parte 6: duas correcoes nas regras do banco
-- Supabase > SQL Editor > New query > cole tudo > Run.
-- Pode rodar mais de uma vez sem problema ("create or replace" so troca a funcao).
--
-- 1. Tarefas: o diretor so pode mover uma tarefa para uma diretoria que
--    ele tambem comanda (antes o banco so conferia a diretoria de antes).
-- 2. Pedido do orientador: quando o vice aprova, o acesso vale sempre
--    7 dias, nem mais nem menos (antes dava para mandar outra data).
-- 3. Liga a protecao por linha (RLS) em todas as tabelas, por escrito.
--    No seu projeto ela ja nasce ligada (a opcao "Enable RLS on new tables
--    automatically"), entao isso nao muda nada: so garante que as regras
--    nunca dependam daquela opcao.
-- =====================================================================

alter table public.diretorias      enable row level security;
alter table public.perfis          enable row level security;
alter table public.vinculos        enable row level security;
alter table public.convites        enable row level security;
alter table public.eventos         enable row level security;
alter table public.presencas       enable row level security;
alter table public.tarefas         enable row level security;
alter table public.transacoes      enable row level security;
alter table public.acesso_financas enable row level security;
alter table public.dados_bancarios enable row level security;
alter table public.auditoria       enable row level security;


create or replace function public.trava_tarefas() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;

  if public.posso_editar(old.diretoria_id) then
    if new.diretoria_id is distinct from old.diretoria_id and not public.posso_editar(new.diretoria_id) then
      raise exception 'Voce so pode mover a tarefa para uma diretoria que voce comanda';
    end if;
    return new;
  end if;

  if (to_jsonb(new) - 'responsavel_id' - 'status') <> (to_jsonb(old) - 'responsavel_id' - 'status') then
    raise exception 'Voce so pode pegar a tarefa e atualizar o status dela';
  end if;
  if new.status <> old.status and new.responsavel_id is distinct from auth.uid() then
    raise exception 'So quem esta com a tarefa muda o status';
  end if;
  return new;
end $$;


create or replace function public.trava_acesso() returns trigger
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
  -- aprovado vale sempre 7 dias a partir de agora; recusado nao vale nada
  new.valido_ate := case when new.status = 'aprovado' then now() + interval '7 days' end;
  return new;
end $$;
