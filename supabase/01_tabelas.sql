-- =====================================================================
-- LAMIT · Parte 1: estrutura do banco (as tabelas)
-- Como usar: Supabase > SQL Editor > New query > cole tudo > Run
-- Este arquivo so cria as "planilhas" vazias. Quem pode ver e alterar
-- cada coisa vem na Parte 2 (as regras de seguranca).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Listas fechadas de valores (enum)
-- Um enum e uma lista do tipo "so pode ser um destes". O banco recusa
-- qualquer valor fora da lista: ninguem consegue salvar um cargo "rei".
-- ---------------------------------------------------------------------
create type tipo_cargo        as enum ('ligante', 'diretor', 'presidente', 'vice', 'orientador');
create type tipo_evento       as enum ('evento', 'capacitacao', 'hackathon', 'reuniao', 'postagem');
create type papel_evento      as enum ('convidado', 'organizacao');
create type resposta_presenca as enum ('vou', 'nao_vou');
create type status_tarefa     as enum ('a_fazer', 'fazendo', 'feito');
create type tipo_transacao    as enum ('entrada', 'saida');
create type status_transacao  as enum ('pendente', 'confirmada', 'recusada');
create type status_acesso     as enum ('pendente', 'aprovado', 'recusado');


-- ---------------------------------------------------------------------
-- 2. Diretorias
-- Tabela pequena e fixa. As outras tabelas apontam para ela pelo id.
-- ---------------------------------------------------------------------
create table diretorias (
  id   smallint primary key,          -- primary key = identificador unico de cada linha
  nome text not null unique,          -- not null = obrigatorio; unique = nao pode repetir
  slug text not null unique           -- nome sem acento, para usar em links
);

insert into diretorias (id, nome, slug) values
  (1, 'Administração', 'administracao'),
  (2, 'Finanças',      'financas'),
  (3, 'Comunicação',   'comunicacao'),
  (4, 'Eventos',       'eventos'),
  (5, 'Projetos',      'projetos');


-- ---------------------------------------------------------------------
-- 3. Perfis: dados PESSOAIS (so o proprio membro altera)
-- O id e o mesmo da conta de login (auth.users), criada pelo Supabase.
-- "references" liga as tabelas: o perfil so existe se a conta existir.
-- ---------------------------------------------------------------------
create table perfis (
  id        uuid primary key references auth.users(id) on delete cascade,
  nome      text not null check (char_length(nome) between 2 and 100),
  foto_url  text,
  telefone  text check (char_length(telefone) <= 20),
  curso     text check (char_length(curso) <= 100),
  periodo   smallint check (periodo between 1 and 20),
  bio       text check (char_length(bio) <= 500),
  criado_em timestamptz not null default now()      -- default = valor automatico
);


-- ---------------------------------------------------------------------
-- 4. Vinculos: a relacao do membro com a LIGA (so a presidencia altera)
-- Fica separado dos dados pessoais justamente para as regras ficarem
-- simples: "perfis so o dono edita", "vinculos so a presidencia edita".
-- Presidente e vice tambem dirigem uma diretoria (Administracao e Financas),
-- entao tambem tem diretoria_id. O orientador fica sem diretoria (null).
-- ---------------------------------------------------------------------
create table vinculos (
  perfil_id      uuid primary key references perfis(id) on delete cascade,
  diretoria_id   smallint references diretorias(id),
  cargo          tipo_cargo not null default 'ligante',
  pode_confirmar boolean not null default false,   -- o "ligante conferente" de Financas
  ativo          boolean not null default true,    -- desativar em vez de apagar
  desde          date not null default current_date
);


-- ---------------------------------------------------------------------
-- 5. Convites: quem tem permissao de criar conta
-- Sem um convite com o seu e-mail, o cadastro e recusado (Parte 2).
-- O cargo e a diretoria vem daqui: a pessoa nunca escolhe o proprio cargo.
-- ---------------------------------------------------------------------
create table convites (
  email        text primary key check (email = lower(email)),
  diretoria_id smallint references diretorias(id),
  cargo        tipo_cargo not null default 'ligante',
  criado_por   uuid references perfis(id),
  criado_em    timestamptz not null default now(),
  usado_em     timestamptz                          -- preenchido quando a conta e criada
);


-- ---------------------------------------------------------------------
-- 6. Eventos: tudo que tem data
-- Uma tabela so para eventos, capacitacoes, hackathons, reunioes e
-- postagens da Comunicacao. O "tipo" diz o que e cada um.
-- diretoria_id vazio (null) = vale para a liga toda.
-- ---------------------------------------------------------------------
create table eventos (
  id              bigint generated always as identity primary key,  -- numero automatico 1, 2, 3...
  titulo          text not null check (char_length(titulo) between 2 and 150),
  descricao       text,
  tipo            tipo_evento not null,
  papel           papel_evento not null default 'convidado',        -- membros vao como convidados ou organizam?
  diretoria_id    smallint references diretorias(id),
  inicio          timestamptz not null,
  fim             timestamptz,
  local           text,
  pede_presenca   boolean not null default true,
  apresentador_id uuid references perfis(id),                      -- rodizio das reunioes da Projetos
  criado_por      uuid references perfis(id) default auth.uid(),    -- auth.uid() = quem esta logado
  criado_em       timestamptz not null default now(),
  check (fim is null or fim >= inicio)                              -- nao pode terminar antes de comecar
);

create index on eventos (inicio);           -- indice = "sumario" que acelera buscas por data


-- ---------------------------------------------------------------------
-- 7. Presencas: confirmacao de presenca
-- A chave e o par (evento, membro): cada pessoa responde uma vez por
-- evento. Se responder de novo, atualiza a resposta.
-- ---------------------------------------------------------------------
create table presencas (
  evento_id     bigint references eventos(id) on delete cascade,
  perfil_id     uuid references perfis(id) on delete cascade,
  resposta      resposta_presenca not null,
  respondido_em timestamptz not null default now(),
  primary key (evento_id, perfil_id)
);


-- ---------------------------------------------------------------------
-- 8. Tarefas: divisao de trabalho de qualquer diretoria
-- responsavel_id vazio = tarefa disponivel para alguem pegar.
-- so_diretores = so diretores podem pegar (ex.: dar aula na capacitacao).
-- diretoria_id vazio = tarefa geral (ex.: capacitacao, que mistura diretores).
-- ---------------------------------------------------------------------
create table tarefas (
  id             bigint generated always as identity primary key,
  titulo         text not null check (char_length(titulo) between 2 and 150),
  descricao      text,
  diretoria_id   smallint references diretorias(id),
  evento_id      bigint references eventos(id) on delete set null,
  so_diretores   boolean not null default false,
  prazo          date,
  status         status_tarefa not null default 'a_fazer',
  responsavel_id uuid references perfis(id),
  criado_por     uuid references perfis(id) default auth.uid(),
  criado_em      timestamptz not null default now()
);

create index on tarefas (diretoria_id);
create index on tarefas (responsavel_id);


-- ---------------------------------------------------------------------
-- 9. Transacoes: lancamentos de Financas
-- Valor em CENTAVOS inteiros (R$ 12,50 = 1250): evita erro de arredondamento.
-- Todo lancamento nasce pendente. Nunca se apaga: um erro e corrigido com
-- um estorno, que e outro lancamento apontando para o original (estorno_de).
-- A ultima linha e a trava "ninguem confirma o proprio lancamento",
-- direto no banco: vale mesmo se alguem burlar o site.
-- ---------------------------------------------------------------------
create table transacoes (
  id             bigint generated always as identity primary key,
  tipo           tipo_transacao not null,
  valor_centavos integer not null check (valor_centavos > 0),
  categoria      text not null check (char_length(categoria) between 2 and 60),
  descricao      text not null check (char_length(descricao) between 2 and 300),
  data           date not null default current_date,
  comprovante_url text,
  estorno_de     bigint references transacoes(id),
  status         status_transacao not null default 'pendente',
  lancado_por    uuid not null references perfis(id) default auth.uid(),
  lancado_em     timestamptz not null default now(),
  confirmado_por uuid references perfis(id),
  confirmado_em  timestamptz,
  check (confirmado_por is null or confirmado_por <> lancado_por)
);

create index on transacoes (data);


-- ---------------------------------------------------------------------
-- 10. Pedidos de acesso a Financas (presidente e orientador)
-- O vice aprova ou recusa. O acesso aprovado expira sozinho (valido_ate).
-- ---------------------------------------------------------------------
create table acesso_financas (
  id            bigint generated always as identity primary key,
  solicitante_id uuid not null references perfis(id) default auth.uid(),
  motivo        text not null check (char_length(motivo) between 5 and 300),
  status        status_acesso not null default 'pendente',
  decidido_por  uuid references perfis(id),
  decidido_em   timestamptz,
  valido_ate    timestamptz,
  criado_em     timestamptz not null default now()
);


-- ---------------------------------------------------------------------
-- 11. Dados bancarios: tabela separada que so o vice vai enxergar
-- ---------------------------------------------------------------------
create table dados_bancarios (
  id          bigint generated always as identity primary key,
  banco       text not null,
  agencia     text,
  conta       text,
  chave_pix   text,
  observacoes text
);


-- ---------------------------------------------------------------------
-- 12. Auditoria: o historico de quem mudou o que
-- "antes" e "depois" guardam a linha inteira (jsonb = formato de dados
-- flexivel, como um objeto JavaScript).
-- ---------------------------------------------------------------------
create table auditoria (
  id          bigint generated always as identity primary key,
  tabela      text not null,
  registro_id text not null,
  acao        text not null,                       -- insert, update ou delete
  quem        uuid default auth.uid(),
  quando      timestamptz not null default now(),
  antes       jsonb,
  depois      jsonb
);
