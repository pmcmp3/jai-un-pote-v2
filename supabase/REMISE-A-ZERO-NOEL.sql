-- « J'ai un pote v2 » — REMISE À ZÉRO DU CONCOURS DE NOËL (20 décembre 2026).
--
-- Demandé : « tu repars tout à zéro à partir de maintenant », clôture le
-- dimanche 3 janvier 2027 à 18 h (heure de Paris), résultats sur Instagram.
--
-- À coller EN UNE FOIS dans l'éditeur SQL du projet Supabase de la v2 :
--   https://supabase.com/dashboard/project/khlxublwgcqihuezzsam/sql/new
--
-- Ce que ça fait :
--   - les scores déjà joués sont DÉPLACÉS dans le schéma `archive` (invisible
--     pour le jeu et pour la clé anon : PostgREST n'expose que `public`), puis
--     retirés de `public.ligue_scores`. Classement général, classement de
--     ligue, relais et fantômes repartent donc tous de zéro, et rien n'est
--     perdu : voir « RETOUR EN ARRIÈRE » en bas ;
--   - le concours s'ouvre MAINTENANT et se ferme le 3 janvier 2027 à 18 h.
-- Ce que ça garde : les ligues, leurs membres, les fiches de joueurs (Insta,
-- emails), les événements de mesure. Personne n'a à se réinscrire.
-- Relançable : une seconde exécution archive les scores joués entre-temps.

begin;

create schema if not exists archive;
revoke all on schema archive from anon, authenticated;

create table if not exists archive.ligue_scores_noel_2026 as
  select now() as archive_le, s.* from public.ligue_scores s where false;
alter table archive.ligue_scores_noel_2026 enable row level security;

insert into archive.ligue_scores_noel_2026 select now(), s.* from public.ligue_scores s;
delete from public.ligue_scores;

update public.concours
   set debut = now(),
       fin   = '2027-01-03T18:00:00+01:00'
 where id = 1;

commit;
notify pgrst, 'reload schema';

-- VÉRIFICATION — à lire :
--   1. debut = maintenant, fin = 2027-01-03 17:00:00+00 ;
--   2. scores = 0, archives = le nombre de scores d'avant ;
--   3. le classement général est vide.
select debut, fin, plafond_score, commission from public.concours;
select (select count(*) from public.ligue_scores) as scores,
       (select count(*) from archive.ligue_scores_noel_2026) as archives,
       (select count(*) from public.concours_joueurs) as classes,
       (select count(*) from public.joueurs) as joueurs_gardes,
       (select count(*) from public.ligues) as ligues_gardees;

-- RETOUR EN ARRIÈRE (ne pas lancer sans raison) :
--   insert into public.ligue_scores
--     (code, pseudo, metres, potes, mode, graine, trace, duree_s, appareil, created_at)
--   select code, pseudo, metres, potes, mode, graine, trace, duree_s, appareil, created_at
--     from archive.ligue_scores_noel_2026;
--   update public.concours set debut = '2026-11-22T12:59:18+00' where id = 1;
