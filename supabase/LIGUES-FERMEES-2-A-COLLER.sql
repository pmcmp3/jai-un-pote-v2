-- « J'ai un pote v2 » — LIGUES FERMÉES, 2e moitié : FERMER (23 décembre 2026).
--
-- À coller dans l'éditeur SQL du projet v2 :
--   https://supabase.com/dashboard/project/khlxublwgcqihuezzsam/sql/new
-- ⚠️ SEULEMENT APRÈS LIGUES-FERMEES-1-A-COLLER.sql ET la mise en ligne du jeu :
-- une page de jeu chargée avant ne pourra plus créer ni rejoindre une ligue
-- tant qu'elle n'est pas rechargée. Relançable, n'efface aucun score.
-- ⚠️ À REPASSER si un ancien fichier (schema-v2, CONCOURS, AVANT-LE-LANCEMENT)
-- est recollé un jour : ils rouvrent l'entrée libre.

-- Ceux qui sont entrés entre les deux fichiers.
insert into public.ligue_appareils (code, appareil, pseudo)
  select distinct on (s.code, s.appareil) s.code, s.appareil, s.pseudo
  from public.ligue_scores s
  join public.ligue_membres m on m.code = s.code and m.pseudo = s.pseudo
  where s.appareil is not null
  order by s.code, s.appareil, s.created_at
on conflict do nothing;

-- 1. On ne crée et on ne rejoint plus une ligue qu'en passant par les fonctions.
drop policy if exists "Creation publique d'une ligue" on public.ligues;
drop policy if exists "Adhesion publique" on public.ligue_membres;
revoke insert, update, delete on public.ligues from anon, authenticated;
revoke insert, update, delete on public.ligue_membres from anon, authenticated;

-- 2. L'identifiant d'un téléphone prouve maintenant qu'on est membre : il ne
--    doit plus se lire. Toutes les autres colonnes des scores restent publiques.
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ') into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'ligue_scores' and column_name <> 'appareil';
  execute 'revoke select on public.ligue_scores from anon, authenticated';
  execute format('grant select (%s) on public.ligue_scores to anon', cols);
end $$;

--    ⚠️ Le contrôle des scores (10 par minute et par appareil) lit cette
--    colonne : il doit la lire avec SES droits, plus avec ceux du joueur. Sans
--    ces lignes, TOUS les scores seraient refusés (trouvé au banc d'essai).
do $$
begin
  if to_regprocedure('public.score_vraisemblable()') is not null then
    alter function public.score_vraisemblable() security definer;
    alter function public.score_vraisemblable() set search_path = public, pg_temp;
  end if;
end $$;

-- 3. Un score envoyé dans une ligue fermée par un téléphone qui n'en est pas
--    n'est PAS perdu : il part au classement général, sans ligue. Il ne donne
--    donc ni bonus ni commission à la ligue.
create or replace function public.ligue_score_membre() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.ligues where code = new.code and not ouverte)
     and not exists (select 1 from public.ligue_appareils where code = new.code and appareil = new.appareil) then
    new.code := 'PMCMP';
    new.trace := null;
  end if;
  return new;
end $$;
revoke all on function public.ligue_score_membre() from public, anon, authenticated;
-- « a_ » : les triggers passent par ordre alphabétique, celui-ci en premier.
drop trigger if exists a_ligue_score_membre_trg on public.ligue_scores;
create trigger a_ligue_score_membre_trg before insert on public.ligue_scores
  for each row execute function public.ligue_score_membre();

notify pgrst, 'reload schema';

-- VÉRIFICATION : trois « false ».
select has_table_privilege('anon', 'public.ligue_membres', 'insert') as entrer_sans_code,
       has_table_privilege('anon', 'public.ligues', 'insert') as creer_sans_fonction,
       has_column_privilege('anon', 'public.ligue_scores', 'appareil', 'select') as appareils_lisibles;

-- ---------------------------------------------------------------------------
-- AU BESOIN, à la main (retirer les deux tirets) : faire sortir quelqu'un d'une
-- ligue, puis changer le secret, sinon l'ancien lien le laisse revenir. Les
-- membres restants reçoivent le nouveau lien tout seuls en ouvrant le jeu.
-- Ses anciens scores restent dans la ligue.
-- ---------------------------------------------------------------------------
-- delete from public.ligue_appareils where code = 'LALIGUE' and pseudo = 'le pseudo';
-- delete from public.ligue_membres   where code = 'LALIGUE' and pseudo = 'le pseudo';
-- update public.ligue_secrets set secret = public.ligue_nouveau_secret() where code = 'LALIGUE';
