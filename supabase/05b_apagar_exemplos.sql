-- =====================================================================
-- LAMIT · Parte 5B: APAGA os dados de exemplo da Parte 5
-- Apaga so o que tem "(exemplo)" na descricao. O que voces criarem de
-- verdade pelo site continua la (desde que nao escrevam "(exemplo)").
-- Vai aparecer o aviso de "operacao destrutiva": aqui ele e verdade,
-- porque apaga os exemplos de proposito.
-- =====================================================================

delete from public.tarefas    where descricao like '%(exemplo)%';
delete from public.eventos    where descricao like '%(exemplo)%';   -- as presencas desses eventos saem junto
delete from public.transacoes where descricao like '%(exemplo)%';
