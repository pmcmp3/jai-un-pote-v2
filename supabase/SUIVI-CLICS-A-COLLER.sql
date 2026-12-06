-- SUIVI-CLICS-A-COLLER.sql — Les vues de l'écran « Jeu » de PMC Publisher (6 décembre 2026).
-- À coller UNE FOIS dans Supabase (projet khlxublwgcqihuezzsam) : SQL Editor → New query → Run.
-- Ré-exécutable. Ne crée que des vues : aucune donnée n'est modifiée ni supprimée.
--
-- Même règle que tableau-de-bord.sql : des COMPTES et des MÉDIANES, jamais un
-- pseudo ni un identifiant. La table `evenements` reste illisible avec la clé publique.

-- Quels boutons, depuis quel écran, et combien de secondes après l'ouverture du jeu.
create or replace view public.tb_clics as
select details->>'ou' as ecran, details->>'bouton' as bouton,
  count(*) as n,
  count(distinct details->>'joueur') as joueurs,
  round((percentile_cont(0.5) within group (order by (details->>'depuisChargement')::numeric))::numeric) as mediane_s
from public.evenements
where type = 'clic'
group by 1, 2 order by 3 desc;

-- Quand : les mêmes clics par jour et par heure de Paris.
create or replace view public.tb_clics_heures as
select (created_at at time zone 'Europe/Paris')::date as jour,
  extract(hour from created_at at time zone 'Europe/Paris')::int as heure,
  details->>'ou' as ecran, details->>'bouton' as bouton, count(*) as n
from public.evenements
where type = 'clic'
group by 1, 2, 3, 4 order by 1, 2, 3, 4;

-- Durée des PARTIES, par tranche de 30 s. `temps` est l'horloge de la course,
-- gelée en pause : le plus grand `temps` d'une partie est son temps joué. Une
-- partie reprise par « Continuer » compte une fois (tb_durees compte chaque mort).
create or replace view public.tb_parties as
with p as (
  select max((details->>'temps')::numeric) as duree, bool_or(type = 'course_finie') as finie
  from public.evenements
  where details ? 'temps' and (type in ('mort', 'course_finie') or (type = 'cachee' and details->>'ou' in ('course', 'pause')))
  group by details->>'visite', details->>'partie'
)
select (floor(duree / 30) * 30)::int as tranche_s, count(*) as parties, count(*) filter (where finie) as finies
from p where duree > 0 group by 1 order by 1;

-- En une ligne : la partie médiane et la visite médiane.
create or replace view public.tb_sejours as
with p as (
  select max((details->>'temps')::numeric) as duree
  from public.evenements
  where details ? 'temps' and (type in ('mort', 'course_finie') or (type = 'cachee' and details->>'ou' in ('course', 'pause')))
  group by details->>'visite', details->>'partie'
), v as (
  select max((details->>'depuisChargement')::numeric) as duree
  from public.evenements where type <> 'revenue'
    and details->>'visite' in (select details->>'visite' from public.evenements where type = 'arrivee')
  group by details->>'visite'
)
select (select count(*) from p where duree > 0) as parties,
  (select round((percentile_cont(0.5) within group (order by duree))::numeric) from p where duree > 0) as partie_mediane_s,
  (select count(*) from v) as visites,
  (select round((percentile_cont(0.5) within group (order by duree))::numeric) from v) as visite_mediane_s;

-- Une vraie visite commence par « arrivee ». Celles qui n'ont qu'un départ
-- viennent des tests du jeu (6 décembre 2026) : ignorées, rien n'est effacé.
create or replace view public.tb_jours as
select (created_at at time zone 'Europe/Paris')::date as jour,
  count(distinct details->>'visite') as visites,
  count(distinct details->>'joueur') as joueurs,
  count(*) filter (where type = 'course_debut') as courses,
  count(*) filter (where type = 'course_finie') as arrivees,
  count(*) filter (where type = 'mort') as morts,
  count(*) filter (where type = 'clic_album') as clics_album,
  count(*) filter (where type = 'invitation_envoyee') as invitations
from public.evenements
where details->>'visite' in (select details->>'visite' from public.evenements where type = 'arrivee')
group by 1 order by 1 desc;

create or replace view public.tb_departs as
with dernier as (
  select distinct on (details->>'visite') type, details->>'ou' as ou
  from public.evenements where details->>'visite' in (select details->>'visite' from public.evenements where type = 'arrivee')
  order by details->>'visite', created_at desc, id desc
)
select coalesce(case when type = 'cachee' then ou end, 'encore là / autre (' || type || ')') as ou, count(*) as visites
from dernier group by 1 order by 2 desc;

revoke all on public.tb_clics, public.tb_clics_heures, public.tb_parties, public.tb_sejours from anon, authenticated;
grant select on public.tb_clics, public.tb_clics_heures, public.tb_parties, public.tb_sejours to anon;

notify pgrst, 'reload schema';

-- VÉRIFICATION : une ligne, avec le nombre de parties et les durées médianes en secondes.
select * from public.tb_sejours;
