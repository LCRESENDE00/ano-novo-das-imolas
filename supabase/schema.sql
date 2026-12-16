-- =========================================================
-- Ano Novo das Imolas — banco de dados (Supabase / Postgres)
-- Rode este arquivo inteiro uma vez em: Supabase > SQL Editor.
-- Pode rodar de novo sem medo: ele não apaga dados.
-- Tudo aqui tem o prefixo "festa_", para conviver com outras
-- tabelas que já existam no mesmo projeto sem alterar nenhuma.
--
-- Quem pode o quê:
--   convidado (sem login): envia bebidas, presença, comida, foto e sugestão;
--                          lê só os produtos, a lista de comidas e as fotos aprovadas.
--   administrador (login): lê tudo, aprova e remove fotos.
-- Telefones, presenças, pedidos de bebida e sugestões nunca ficam legíveis sem login.
-- =========================================================

-- ---------- Administradores ----------
create table if not exists public.festa_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.festa_admins enable row level security;  -- sem políticas: ninguém lê pela API

create or replace function public.festa_eh_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.festa_admins where user_id = (select auth.uid()));
$$;
revoke all on function public.festa_eh_admin() from public;
grant execute on function public.festa_eh_admin() to anon, authenticated;

-- ---------- Tabelas ----------
-- Catálogo copiado do Verdemar (nome, preço e link). Os preços são os do dia da cópia.
create table if not exists public.festa_produtos (
  id text primary key,                                  -- loja + código do produto na loja
  loja text not null check (loja in ('verdemar')),
  nome text not null check (char_length(nome) between 1 and 200),
  busca text not null,                                  -- nome em minúsculas e sem acento, para a pesquisa
  categoria text check (char_length(categoria) <= 80),
  unidade text check (char_length(unidade) <= 12),      -- como a loja vende: gf (garrafa), lt (lata), pc (pacote)...
  preco numeric(10,2) not null check (preco > 0),
  link text check (char_length(link) <= 500),
  atualizado_em timestamptz not null default now()
);
alter table public.festa_produtos add column if not exists departamento text; -- departamento no site da loja
create index if not exists festa_produtos_loja_nome on public.festa_produtos (loja, nome);

-- Resumo do catálogo: categorias de cada loja, quantidade e data da última cópia de preços.
create or replace view public.festa_catalogo_resumo with (security_invoker = true) as
  select loja, coalesce(categoria, 'Outros') as categoria, count(*)::integer as quantidade, max(atualizado_em) as atualizado_em
  from public.festa_produtos
  group by loja, coalesce(categoria, 'Outros');

-- Um registro por item do carrinho; envio_id junta os itens enviados de uma vez.
create table if not exists public.festa_bebidas (
  id uuid primary key,
  envio_id uuid not null,
  nome_pessoa text not null check (char_length(nome_pessoa) between 1 and 80),
  loja text not null check (loja in ('slap', 'mamae', 'verdemar')), -- slap e mamae: pedidos antigos
  produto_id text check (char_length(produto_id) <= 120),
  produto text not null check (char_length(produto) between 1 and 200),
  quantidade integer not null check (quantidade between 1 and 999),
  preco_unitario numeric(10,2) not null check (preco_unitario > 0),
  link text check (char_length(link) <= 500),
  observacao text check (char_length(observacao) <= 300),
  criado_em timestamptz not null default now()
);

create table if not exists public.festa_presencas (
  id uuid primary key,
  nome text not null check (char_length(nome) between 1 and 80),
  telefone text check (char_length(telefone) <= 20),
  grupo boolean not null default false, -- topa entrar no grupo de WhatsApp
  vai boolean not null,
  -- lista de { nome, telefone, consentimento (topa o grupo de WhatsApp) }
  convidados jsonb not null default '[]'::jsonb
    check (jsonb_typeof(convidados) = 'array' and pg_column_size(convidados) <= 8000),
  criado_em timestamptz not null default now()
);

create table if not exists public.festa_comidas (
  id uuid primary key,
  nome_pessoa text not null check (char_length(nome_pessoa) between 1 and 80),
  comida text not null check (char_length(comida) between 1 and 120),
  detalhe text check (char_length(detalhe) <= 200),
  criado_em timestamptz not null default now()
);

create table if not exists public.festa_sugestoes (
  id uuid primary key,
  nome text check (char_length(nome) <= 80),
  mensagem text not null check (char_length(mensagem) between 1 and 1000),
  criado_em timestamptz not null default now()
);

create table if not exists public.festa_fotos (
  id uuid primary key,
  caminho text not null unique check (char_length(caminho) <= 200),
  nome_pessoa text check (char_length(nome_pessoa) <= 80),
  aprovada boolean not null default false,
  criado_em timestamptz not null default now()
);

alter table public.festa_produtos  enable row level security;
alter table public.festa_bebidas   enable row level security;
alter table public.festa_presencas enable row level security;
alter table public.festa_comidas   enable row level security;
alter table public.festa_sugestoes enable row level security;
alter table public.festa_fotos     enable row level security;

-- ---------- Permissões de tabela ----------
revoke all on public.festa_admins, public.festa_produtos, public.festa_catalogo_resumo, public.festa_bebidas,
  public.festa_presencas, public.festa_comidas, public.festa_sugestoes, public.festa_fotos
  from anon, authenticated;

grant insert on public.festa_bebidas, public.festa_presencas, public.festa_comidas, public.festa_sugestoes, public.festa_fotos
  to anon, authenticated;
grant select on public.festa_produtos, public.festa_catalogo_resumo, public.festa_comidas, public.festa_fotos
  to anon, authenticated;
grant select on public.festa_bebidas, public.festa_presencas, public.festa_sugestoes to authenticated;
grant update (aprovada), delete on public.festa_fotos to authenticated;

-- ---------- Políticas (RLS) ----------
drop policy if exists "todos leem produtos" on public.festa_produtos;
create policy "todos leem produtos" on public.festa_produtos
  for select to anon, authenticated using (true);

drop policy if exists "convidado envia bebidas" on public.festa_bebidas;
create policy "convidado envia bebidas" on public.festa_bebidas
  for insert to anon, authenticated with check (true);
drop policy if exists "admin le bebidas" on public.festa_bebidas;
create policy "admin le bebidas" on public.festa_bebidas
  for select to authenticated using (public.festa_eh_admin());

drop policy if exists "convidado envia presenca" on public.festa_presencas;
create policy "convidado envia presenca" on public.festa_presencas
  for insert to anon, authenticated with check (true);
drop policy if exists "admin le presencas" on public.festa_presencas;
create policy "admin le presencas" on public.festa_presencas
  for select to authenticated using (public.festa_eh_admin());

drop policy if exists "convidado envia comida" on public.festa_comidas;
create policy "convidado envia comida" on public.festa_comidas
  for insert to anon, authenticated with check (true);
drop policy if exists "todos leem comidas" on public.festa_comidas;
create policy "todos leem comidas" on public.festa_comidas
  for select to anon, authenticated using (true);

drop policy if exists "convidado envia sugestao" on public.festa_sugestoes;
create policy "convidado envia sugestao" on public.festa_sugestoes
  for insert to anon, authenticated with check (true);
drop policy if exists "admin le sugestoes" on public.festa_sugestoes;
create policy "admin le sugestoes" on public.festa_sugestoes
  for select to authenticated using (public.festa_eh_admin());

drop policy if exists "convidado envia foto" on public.festa_fotos;
create policy "convidado envia foto" on public.festa_fotos
  for insert to anon, authenticated with check (aprovada = false);
drop policy if exists "fotos aprovadas sao publicas" on public.festa_fotos;
create policy "fotos aprovadas sao publicas" on public.festa_fotos
  for select to anon, authenticated using (aprovada or public.festa_eh_admin());
drop policy if exists "admin aprova foto" on public.festa_fotos;
create policy "admin aprova foto" on public.festa_fotos
  for update to authenticated using (public.festa_eh_admin()) with check (public.festa_eh_admin());
drop policy if exists "admin remove foto" on public.festa_fotos;
create policy "admin remove foto" on public.festa_fotos
  for delete to authenticated using (public.festa_eh_admin());

-- ---------- Fotos (Storage) ----------
-- Bucket público: a imagem abre por link direto, mas o nome do arquivo é aleatório
-- e a galeria do site só mostra o que o administrador aprovou.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-ano-novo', 'fotos-ano-novo', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "imolas: convidado envia arquivo" on storage.objects;
create policy "imolas: convidado envia arquivo" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'fotos-ano-novo');
drop policy if exists "imolas: admin ve arquivos" on storage.objects;
create policy "imolas: admin ve arquivos" on storage.objects
  for select to authenticated using (bucket_id = 'fotos-ano-novo' and public.festa_eh_admin());
drop policy if exists "imolas: admin remove arquivo" on storage.objects;
create policy "imolas: admin remove arquivo" on storage.objects
  for delete to authenticated using (bucket_id = 'fotos-ano-novo' and public.festa_eh_admin());

-- =========================================================
-- Depois de criar o usuário administrador em
-- Supabase > Authentication > Users > Add user,
-- rode (trocando o e-mail) para liberar o painel para ele:
--
--   insert into public.festa_admins (user_id)
--   select id from auth.users where email = 'seu-email@exemplo.com';
-- =========================================================

-- ---------- Telefone único: cada pessoa entra uma vez na lista ----------
-- Guarda o telefone (só dígitos, sem 55) de quem respondeu e de cada convidado.
-- Ninguém lê esta tabela pelo site; ela só serve para recusar números repetidos.
create table if not exists public.festa_telefones (
  telefone text primary key,
  presenca_id uuid not null
);
alter table public.festa_telefones drop constraint if exists festa_telefones_presenca_id_fkey;
alter table public.festa_telefones add constraint festa_telefones_presenca_id_fkey
  foreign key (presenca_id) references public.festa_presencas(id) on delete cascade deferrable initially deferred;
alter table public.festa_telefones enable row level security;
revoke all on public.festa_telefones from anon, authenticated;

create or replace function public.festa_normalizar_telefone(valor text)
returns text language sql immutable set search_path = '' as $$
  select case
    when d ~ '^55[0-9]{10,11}$' then substr(d, 3)
    when d ~ '^0[0-9]{10,11}$' then substr(d, 2)
    else d end
  from (select regexp_replace(coalesce(valor, ''), '[^0-9]', '', 'g') as d) x
$$;

-- Recusa telefone inválido ou já usado com o erro "telefone_repetido:<número>", que o site mostra no campo certo.
create or replace function public.festa_conferir_telefones()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  fone text;
  dono uuid;
  fones text[] := array[]::text[];
  c jsonb;
begin
  fone := public.festa_normalizar_telefone(new.telefone);
  if fone !~ '^[0-9]{10,11}$' then
    raise exception 'telefone_invalido:pessoa' using errcode = 'P0001';
  end if;
  fones := fones || fone;
  if new.vai then
    for c in select * from jsonb_array_elements(new.convidados) loop
      fone := public.festa_normalizar_telefone(c->>'telefone');
      if fone !~ '^[0-9]{10,11}$' then
        raise exception 'telefone_invalido:convidado' using errcode = 'P0001';
      end if;
      if fone = any (fones) then
        raise exception 'telefone_repetido:%', fone using errcode = 'P0001';
      end if;
      fones := fones || fone;
    end loop;
  elsif jsonb_array_length(new.convidados) > 0 then
    new.convidados := '[]'::jsonb;
  end if;

  foreach fone in array fones loop
    insert into public.festa_telefones (telefone, presenca_id) values (fone, new.id)
      on conflict (telefone) do nothing;
    if not found then
      select presenca_id into dono from public.festa_telefones where telefone = fone;
      -- Mesmo envio repetido (reenvio acidental): deixa a chave primária responder 409.
      if dono is distinct from new.id then
        raise exception 'telefone_repetido:%', fone using errcode = 'P0001';
      end if;
    end if;
  end loop;
  return new;
end $$;
revoke all on function public.festa_conferir_telefones() from public, anon, authenticated;

drop trigger if exists festa_presencas_telefones on public.festa_presencas;
create trigger festa_presencas_telefones before insert on public.festa_presencas
  for each row execute function public.festa_conferir_telefones();

-- ---------- Lista pública de quem vai: só nomes, nada de telefone ----------
create or replace function public.festa_confirmados()
returns table (nome text, convidado_de text)
language sql stable security definer set search_path = '' as $$
  select p.nome, null::text from public.festa_presencas p where p.vai
  union all
  select c->>'nome', p.nome
  from public.festa_presencas p, jsonb_array_elements(p.convidados) c
  where p.vai and coalesce(c->>'nome', '') <> ''
$$;
revoke all on function public.festa_confirmados() from public;
grant execute on function public.festa_confirmados() to anon, authenticated;

-- ---------- Comprovantes de Pix: o convidado envia, só o organizador vê ----------
create table if not exists public.festa_comprovantes (
  id uuid primary key,
  nome text not null check (char_length(nome) between 1 and 80),
  telefone text not null check (char_length(telefone) between 10 and 20),
  caminho text not null check (char_length(caminho) <= 200),
  tipo text not null check (tipo in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  observacao text check (char_length(observacao) <= 300),
  criado_em timestamptz not null default now()
);
alter table public.festa_comprovantes enable row level security;
revoke all on public.festa_comprovantes from anon, authenticated;
grant insert on public.festa_comprovantes to anon, authenticated;
grant select, delete on public.festa_comprovantes to authenticated;
drop policy if exists "convidado envia comprovante" on public.festa_comprovantes;
create policy "convidado envia comprovante" on public.festa_comprovantes
  for insert to anon, authenticated with check (true);
drop policy if exists "admin le comprovantes" on public.festa_comprovantes;
create policy "admin le comprovantes" on public.festa_comprovantes
  for select to authenticated using (public.festa_eh_admin());
drop policy if exists "admin apaga comprovantes" on public.festa_comprovantes;
create policy "admin apaga comprovantes" on public.festa_comprovantes
  for delete to authenticated using (public.festa_eh_admin());

-- Bucket PRIVADO: o arquivo só abre com a sessão do organizador.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes-ano-novo', 'comprovantes-ano-novo', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "imolas: convidado envia comprovante" on storage.objects;
create policy "imolas: convidado envia comprovante" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'comprovantes-ano-novo');
drop policy if exists "imolas: admin ve comprovante" on storage.objects;
create policy "imolas: admin ve comprovante" on storage.objects
  for select to authenticated using (bucket_id = 'comprovantes-ano-novo' and public.festa_eh_admin());
drop policy if exists "imolas: admin remove comprovante" on storage.objects;
create policy "imolas: admin remove comprovante" on storage.objects
  for delete to authenticated using (bucket_id = 'comprovantes-ano-novo' and public.festa_eh_admin());
