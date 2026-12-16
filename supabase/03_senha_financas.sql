-- =====================================================================
-- LAMIT · Parte 3: senha de novo para abrir Financas
-- Rode DEPOIS da Parte 2. Supabase > SQL Editor > New query > cole > Run.
--
-- Como funciona: quando alguem faz login, o Supabase entrega ao site um
-- "cracha" digital (o token). Dentro dele vai escrito COMO e QUANDO a
-- pessoa provou quem e (ex.: "senha, as 14h03"). O site nao consegue
-- falsificar esse cracha, porque ele e assinado pelo Supabase.
--
-- Aqui o banco passa a exigir: para qualquer coisa de Financas, a senha
-- precisa ter sido digitada nos ultimos 15 minutos. Passou disso, o banco
-- recusa e o site pede a senha de novo.
-- =====================================================================


-- A senha foi digitada nos ultimos 15 minutos?
-- auth.jwt() -> 'amr' e a lista "como provou quem e" dentro do cracha.
create or replace function public.senha_recente() returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1
    from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) as prova
    where prova ->> 'method' = 'password'
      and (prova ->> 'timestamp')::bigint > extract(epoch from now()) - 15 * 60
  )
$$;


-- Ver lancamentos: as mesmas pessoas de antes, MAS so com senha recente
create or replace function public.posso_ver_financas() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.senha_recente()
     and (public.sou_financas()
          or coalesce(public.meu_cargo() = 'presidente', false)
          or (coalesce(public.meu_cargo() = 'orientador', false)
              and exists (select 1 from public.acesso_financas
                          where solicitante_id = auth.uid()
                            and status = 'aprovado'
                            and valido_ate > now())))
$$;

-- Conferir lancamentos: vice ou conferente, com senha recente
create or replace function public.posso_confirmar() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.senha_recente()
     and exists (select 1 from public.vinculos
                 where perfil_id = auth.uid() and ativo and diretoria_id = 2
                   and (cargo = 'vice' or pode_confirmar))
$$;


-- Lancar: quem e de Financas, com senha recente
drop policy "lancar" on public.transacoes;
create policy "lancar" on public.transacoes
  for insert to authenticated
  with check (public.sou_financas() and public.senha_recente());

-- Dados bancarios: so o vice, com senha recente
drop policy "so o vice" on public.dados_bancarios;
create policy "so o vice" on public.dados_bancarios
  for all to authenticated
  using (public.sou_vice() and public.senha_recente())
  with check (public.sou_vice() and public.senha_recente());

-- Pedidos de acesso: o orientador ve os proprios sem senha extra (nao
-- mostram dinheiro nenhum); o vice, para ver e decidir, precisa da senha
drop policy "ver pedidos de acesso" on public.acesso_financas;
create policy "ver pedidos de acesso" on public.acesso_financas
  for select to authenticated
  using (solicitante_id = auth.uid() or (public.sou_vice() and public.senha_recente()));

drop policy "decidir pedido" on public.acesso_financas;
create policy "decidir pedido" on public.acesso_financas
  for update to authenticated
  using (public.sou_vice() and public.senha_recente())
  with check (public.sou_vice() and public.senha_recente());

-- Historico de Financas: vice e presidente, com senha recente
drop policy "ver auditoria" on public.auditoria;
create policy "ver auditoria" on public.auditoria
  for select to authenticated
  using (case when tabela in ('transacoes', 'acesso_financas', 'dados_bancarios')
              then (public.sou_vice() or coalesce(public.meu_cargo() = 'presidente', false))
                   and public.senha_recente()
              else public.sou_presidencia() end);
