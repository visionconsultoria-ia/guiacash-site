-- Leads dos simuladores (guiacash-app.visioncapacita.com.br/simuladores/).
-- Rodar uma vez no SQL Editor do projeto Supabase do Guia Cash. Idempotente.
-- O site grava direto com a chave anon: o público só pode INSERIR. Leitura só pelo painel ou service_role.

create table if not exists public.leads_simuladores (
  id             uuid primary key,          -- gerado no navegador: um reenvio não duplica o lead
  criado_em      timestamptz not null default now(),
  nome           text not null check (char_length(nome) between 2 and 120),
  email          text not null check (char_length(email) <= 160 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$'),
  whatsapp       text check (whatsapp ~ '^55[1-9]{2}[0-9]{8,9}$'),
  aceita_contato boolean not null default false,
  simulador      text not null check (simulador ~ '^[a-z0-9-]{1,60}$'),
  utm_source     text check (char_length(utm_source) <= 200),
  utm_medium     text check (char_length(utm_medium) <= 200),
  utm_campaign   text check (char_length(utm_campaign) <= 200),
  utm_content    text check (char_length(utm_content) <= 200),
  utm_term       text check (char_length(utm_term) <= 200)
);

-- WhatsApp é opcional.
alter table public.leads_simuladores alter column whatsapp drop not null;

create index if not exists leads_simuladores_criado_idx on public.leads_simuladores (criado_em desc);

alter table public.leads_simuladores enable row level security;

revoke all on public.leads_simuladores from anon, authenticated;
-- criado_em fica de fora: quem define a data é o banco.
grant insert (id, nome, email, whatsapp, aceita_contato, simulador, utm_source, utm_medium, utm_campaign, utm_content, utm_term)
  on public.leads_simuladores to anon;
grant all on public.leads_simuladores to service_role;

drop policy if exists leads_simuladores_inserir on public.leads_simuladores;
create policy leads_simuladores_inserir on public.leads_simuladores for insert to anon with check (true);
