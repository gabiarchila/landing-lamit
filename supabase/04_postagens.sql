-- =====================================================================
-- LAMIT · Parte 4: postagens so para a presidencia e a Comunicacao
-- Rode DEPOIS das Partes 1, 2 e 3. Supabase > SQL Editor > New query > Run.
-- (Vai aparecer o aviso de "operacao destrutiva" por causa do drop policy:
--  ele so troca a regra de quem ve eventos, nenhum dado e apagado.)
--
-- Antes: qualquer membro via os eventos gerais e os da propria diretoria,
-- e quem nao e ligante via todos. Agora, alem disso, o calendario de
-- postagens so aparece para presidente, vice, orientador e Comunicacao.
-- =====================================================================

drop policy "ver eventos" on public.eventos;
create policy "ver eventos" on public.eventos
  for select to authenticated
  using (public.sou_membro()
         and (diretoria_id is null or public.vejo_tudo() or diretoria_id = public.minha_diretoria())
         and (tipo <> 'postagem' or public.sou_presidencia() or public.minha_diretoria() = 3));
