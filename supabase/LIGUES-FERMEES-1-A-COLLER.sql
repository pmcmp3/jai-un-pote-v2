-- « J'ai un pote v2 » — LIGUES FERMÉES, 1re moitié : PRÉPARER (23 décembre 2026).
--
-- À coller dans l'éditeur SQL du projet v2 :
--   https://supabase.com/dashboard/project/khlxublwgcqihuezzsam/sql/new
-- ⚠️ ORDRE : 1) ce fichier → 2) ./deploy.sh → 3) LIGUES-FERMEES-2-A-COLLER.sql.
-- Relançable sans risque, n'efface rien, ne change rien pour les joueurs en
-- cours : le jeu déjà en ligne continue de marcher tant que le fichier 2 n'est
-- pas passé.
--
-- LE PROBLÈME : le code d'une ligue était son NOM (« Crecy la chapelle » →
-- CRECYLACHAPELLE), affiché au classement du concours. N'importe qui pouvait
-- donc y entrer en recopiant le classement.
--
-- LA RÈGLE MAINTENANT : `ligues.code` reste l'identifiant public (classements,
-- route, scores), mais n'ouvre plus rien. On entre avec un SECRET de 8
-- caractères, porté par le lien d'invitation, que seuls les membres reçoivent.

-- Une ligue `ouverte` se rejoint encore par son code (démo et bêta).
alter table public.ligues add column if not exists ouverte boolean not null default false;
update public.ligues set ouverte = true where code in ('PMCMP', 'BETA');

-- Deux tables que le public ne peut NI lire NI écrire (RLS sans règle + droits
-- retirés) : seules les fonctions plus bas y touchent.
create table if not exists public.ligue_secrets (
  code text primary key references public.ligues(code) on delete cascade,
  secret text not null unique
);
create table if not exists public.ligue_appareils (
  code text not null references public.ligues(code) on delete cascade,
  appareil text not null,
  pseudo text not null,
  created_at timestamptz not null default now(),
  primary key (code, appareil)
);
create index if not exists ligue_appareils_pseudo_idx on public.ligue_appareils (code, pseudo);
alter table public.ligue_secrets enable row level security;
alter table public.ligue_appareils enable row level security;
revoke all on public.ligue_secrets from anon, authenticated;
revoke all on public.ligue_appareils from anon, authenticated;

-- 8 caractères sans ambiguïté (ni O/0, ni I/1), tirés de l'aléa fort de Postgres.
create or replace function public.ligue_nouveau_secret() returns text
language plpgsql volatile set search_path = public, pg_temp as $$
declare a constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; o bytea; s text; i integer;
begin
  loop
    o := uuid_send(gen_random_uuid()); s := '';
    -- Les octets 6 et 8 d'un uuid portent sa version : on les évite.
    foreach i in array array[0,1,2,3,4,5,9,10] loop
      s := s || substr(a, (get_byte(o, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.ligue_secrets where secret = s)
          and not exists (select 1 from public.ligues where code = s);
  end loop;
  return s;
end $$;
revoke all on function public.ligue_nouveau_secret() from public, anon, authenticated;

-- Toute ligue a son secret, y compris celles créées à la main ici.
create or replace function public.ligue_donner_secret() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.ligue_secrets (code, secret) values (new.code, public.ligue_nouveau_secret())
  on conflict (code) do nothing;
  return new;
end $$;
revoke all on function public.ligue_donner_secret() from public, anon, authenticated;
drop trigger if exists ligue_secret_trg on public.ligues;
create trigger ligue_secret_trg after insert on public.ligues
  for each row execute function public.ligue_donner_secret();
do $$
declare l record;
begin
  for l in select code from public.ligues where code not in (select code from public.ligue_secrets) loop
    insert into public.ligue_secrets (code, secret) values (l.code, public.ligue_nouveau_secret());
  end loop;
end $$;

-- Les membres actuels restent dedans : leur téléphone est reconnu à ses scores.
insert into public.ligue_appareils (code, appareil, pseudo)
  select distinct on (s.code, s.appareil) s.code, s.appareil, s.pseudo
  from public.ligue_scores s
  join public.ligue_membres m on m.code = s.code and m.pseudo = s.pseudo
  where s.appareil is not null
  order by s.code, s.appareil, s.created_at
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- ENTRER. p_cle = le secret (lien ou code reçu), ou le nom de la ligue.
-- Le nom seul n'ouvre que : une ligue `ouverte` ; un téléphone DÉJÀ membre ; ou
-- un membre inscrit avant la fermeture et qui n'a jamais couru (aucun téléphone
-- connu à son pseudo) : le premier qui se présente est retenu.
-- p_pseudo vide = regarder l'invitation sans entrer (le secret est exigé).
-- ---------------------------------------------------------------------------
create or replace function public.ligue_rejoindre(p_cle text, p_pseudo text default null, p_skin text default null, p_appareil text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  cle text := upper(trim(coalesce(p_cle, '')));
  qui text := nullif(trim(coalesce(p_pseudo, '')), '');
  tel text := nullif(trim(coalesce(p_appareil, '')), '');
  l public.ligues; s text; connu boolean; pris boolean;
begin
  select li.* into l from public.ligue_secrets x join public.ligues li on li.code = x.code where x.secret = cle;
  if l.code is null then
    select * into l from public.ligues where code = cle;
    if l.code is null then return jsonb_build_object('erreur', 'inexistante'); end if;
    if not l.ouverte then
      connu := tel is not null and (
        exists (select 1 from public.ligue_appareils a where a.code = l.code and a.appareil = tel)
        or (exists (select 1 from public.ligue_membres m where m.code = l.code and m.pseudo = qui)
            and not exists (select 1 from public.ligue_appareils a where a.code = l.code and a.pseudo = qui)));
      if not connu then return jsonb_build_object('erreur', 'fermee', 'nom', l.nom); end if;
    end if;
  end if;
  select secret into s from public.ligue_secrets where code = l.code;
  if qui is null then
    return jsonb_build_object('code', l.code, 'nom', l.nom, 'ouverte', l.ouverte, 'secret', s);
  end if;
  if length(qui) > 60 or length(coalesce(p_skin, '')) > 2000 or length(coalesce(tel, '')) > 40 then
    return jsonb_build_object('erreur', 'refus');
  end if;
  pris := exists (select 1 from public.ligue_membres where code = l.code and pseudo = qui);
  begin
    insert into public.ligue_membres (code, pseudo, skin) values (l.code, qui, p_skin)
    on conflict (code, pseudo) do update set skin = coalesce(excluded.skin, ligue_membres.skin);
  exception when raise_exception then -- le trigger ligue_plafond
    return jsonb_build_object('erreur', 'complete', 'plafond', l.plafond);
  end;
  if tel is not null then
    insert into public.ligue_appareils (code, appareil, pseudo) values (l.code, tel, qui) on conflict do nothing;
  end if;
  return jsonb_build_object('code', l.code, 'nom', l.nom, 'ouverte', l.ouverte, 'secret', s, 'pris', pris);
end $$;

-- CRÉER : la ligue, son secret, et son créateur dedans.
create or replace function public.ligue_creer(p_code text, p_nom text, p_pseudo text, p_skin text default null, p_appareil text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare c text := upper(trim(coalesce(p_code, ''))); qui text := trim(coalesce(p_pseudo, '')); s text;
begin
  if c !~ '^[A-Z0-9]{3,20}$' or qui = '' or length(qui) > 60 then return jsonb_build_object('erreur', 'refus'); end if;
  if exists (select 1 from public.ligue_secrets where secret = c) then return jsonb_build_object('erreur', 'pris'); end if;
  insert into public.ligues (code, nom, createur) values (c, coalesce(nullif(left(trim(p_nom), 28), ''), 'Ligue de ' || left(qui, 40)), qui)
  on conflict (code) do nothing;
  if not found then return jsonb_build_object('erreur', 'pris'); end if;
  select secret into s from public.ligue_secrets where code = c;
  return public.ligue_rejoindre(s, qui, p_skin, p_appareil);
end $$;

-- LE BONUS : qui a couru dans la ligue, sur quel téléphone. Les identifiants
-- d'appareil ne sortent pas : ils sont remplacés par un numéro (1, 2, 3…). Le
-- jeu en tire le nombre de PERSONNES (net.compterPersonnes).
create or replace function public.ligue_presences(p_code text, p_appareil text default null, p_min integer default 30)
returns table (pseudo text, tel integer, moi boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select d.pseudo, case when d.appareil is null then null else dense_rank() over (order by d.appareil)::int end,
         coalesce(d.appareil = p_appareil, false)
  from (
    select distinct s.pseudo, s.appareil from public.ligue_scores s
    where s.code = p_code and s.duree_s >= p_min
      and (exists (select 1 from public.ligue_membres m where m.code = s.code and m.pseudo = s.pseudo)
        or exists (select 1 from public.ligue_appareils a where a.code = s.code and a.appareil = s.appareil))
  ) d
$$;

revoke all on function public.ligue_rejoindre(text, text, text, text) from public;
revoke all on function public.ligue_creer(text, text, text, text, text) from public;
revoke all on function public.ligue_presences(text, text, integer) from public;
grant execute on function public.ligue_rejoindre(text, text, text, text) to anon;
grant execute on function public.ligue_creer(text, text, text, text, text) to anon;
grant execute on function public.ligue_presences(text, text, integer) to anon;

notify pgrst, 'reload schema';

-- VÉRIFICATION : chaque ligue a un secret ; « secrets_lisibles » = false.
select l.code, l.nom, l.ouverte, x.secret, 
       (select count(*) from public.ligue_membres m where m.code = l.code) as membres,
       (select count(distinct a.pseudo) from public.ligue_appareils a where a.code = l.code) as membres_reconnus,
       has_table_privilege('anon', 'public.ligue_secrets', 'select') as secrets_lisibles
from public.ligues l left join public.ligue_secrets x on x.code = l.code order by membres desc;
