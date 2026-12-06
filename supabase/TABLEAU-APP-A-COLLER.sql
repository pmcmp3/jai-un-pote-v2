-- TABLEAU-APP-A-COLLER.sql — Le tableau « J'ai un pote » de PMC Publisher (6 décembre 2026).
-- À coller dans Supabase (projet khlxublwgcqihuezzsam) : SQL Editor → New query → Run.
-- Ré-exécutable. Crée une fonction de lecture : aucune donnée n'est modifiée ni supprimée.
--
-- Une seule fonction, parce qu'un joueur venu deux jours ne compte qu'une fois :
-- additionner des vues par jour donnerait trop de joueurs. Elle rend des COMPTES
-- et des MÉDIANES, jamais un pseudo ni un identifiant.
--   p_depuis, p_jusqua : jours de Paris, inclus. p_origine : instagram, ailleurs, inconnue.
-- Une visite commence par « arrivee » et garde le jour et la provenance de son
-- arrivée. Les visites étiquetées ?src=test ne comptent pas.
create or replace function public.tb_pote(p_depuis date default null, p_jusqua date default null, p_origine text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
with arrivees as (
  select distinct on (details->>'visite') details->>'visite' as visite, details->>'joueur' as joueur,
    created_at at time zone 'Europe/Paris' as quand, source, details ? 'appli' as notee,
    details->>'appli' as appli, lower(details->>'referent') as referent,
    -- Avant le 6 décembre, seule l'étiquette gardée par le téléphone existe.
    lower(case when details ? 'appli' then details->>'lien' else source end) as lien,
    coalesce((details->>'invite')::boolean, false) as invite
  from public.evenements where type = 'arrivee' and details ? 'visite'
  order by details->>'visite', created_at, id
), v as (
  select visite, joueur, quand, quand::date as jour, lien,
    case when appli = 'instagram' or referent ~ 'instagram' or lien ~ '^(ig|insta)' then 'instagram'
      when notee or lien is not null then 'ailleurs' else 'inconnue' end as origine,
    case when appli = 'instagram' or referent ~ 'instagram' or lien ~ '^(ig|insta)' then 'instagram'
      when appli is not null and appli <> 'autre' then appli
      when lien is not null then 'lien'
      when invite then 'invitation'
      when referent is not null then 'site ' || referent
      when appli = 'autre' then 'autre'
      when notee then 'direct' else 'inconnue' end as canal
  from arrivees where source is distinct from 'test'
), periode as (
  select * from v where (p_depuis is null or jour >= p_depuis) and (p_jusqua is null or jour <= p_jusqua)
), tous as (
  select ev.id, ev.type, ev.details as d, ev.created_at, p.visite, p.joueur, p.jour, p.origine, p.canal, p.lien
  from public.evenements ev join periode p on ev.details->>'visite' = p.visite
), f as (select * from periode where p_origine is null or origine = p_origine
), e as (select * from tous where p_origine is null or origine = p_origine
), parties as (
  -- L'horloge de la course est gelée en pause : son maximum est le temps joué.
  select max((d->>'temps')::numeric) as duree, bool_or(type = 'course_finie') as finie
  from e where d ? 'temps' and (type in ('mort', 'course_finie') or (type = 'cachee' and d->>'ou' in ('course', 'pause')))
  group by visite, d->>'partie' having max((d->>'temps')::numeric) > 0
), sejours as (
  select max((d->>'depuisChargement')::numeric) as duree from e where type <> 'revenue' group by visite
), j as (
  select joueur, count(distinct jour) as jours,
    bool_or(type = 'chargement_fini') as charge, bool_or(type = 'course_debut') as court,
    bool_or(type in ('mort', 'course_finie')) as termine,
    count(*) filter (where type = 'course_debut') >= 2 or bool_or(type = 'course_debut' and coalesce((d->>'partie')::int, 0) >= 1) as rejoue,
    bool_or(type = 'clic_album') as musique, bool_or(type = 'invitation_envoyee') as invite
  from e group by joueur
), dernier as (
  select distinct on (visite) type, d->>'ou' as ou from e order by visite, created_at desc, id desc
)
select jsonb_build_object(
  'debut', (select min(jour) from v),
  'totaux', jsonb_build_object(
    'visites', (select count(*) from f), 'joueurs', (select count(*) from j),
    'coureurs', (select count(*) from j where court), 'revenus', (select count(*) from j where jours >= 2),
    'courses', (select count(*) from e where type = 'course_debut'),
    'musique', (select count(*) from e where type = 'clic_album'), 'musique_joueurs', (select count(*) from j where musique),
    'invitations', (select count(*) from e where type = 'invitation_envoyee'), 'invitations_joueurs', (select count(*) from j where invite),
    'parties', (select count(*) from parties), 'finies', (select count(*) from parties where finie),
    'partie_mediane_s', (select round((percentile_cont(0.5) within group (order by duree))::numeric) from parties),
    'visite_mediane_s', (select round((percentile_cont(0.5) within group (order by duree))::numeric) from sejours)),
  'jours', (select coalesce(jsonb_agg(to_jsonb(x) order by x.jour), '[]') from (
    select jour, count(distinct visite) as visites, count(distinct joueur) as joueurs,
      count(*) filter (where type = 'course_debut') as courses, count(*) filter (where type = 'clic_album') as musique,
      count(*) filter (where type = 'invitation_envoyee') as invitations from e group by jour) x),
  -- Combien tiennent encore à t secondes.
  'retention_visites', (select jsonb_agg(jsonb_build_object('t', t, 'n', (select count(*) from sejours where duree >= t)) order by t) from generate_series(0, 300, 5) t),
  'retention_courses', (select jsonb_agg(jsonb_build_object('t', t, 'n', (select count(*) from parties where duree >= t)) order by t) from generate_series(0, 170, 5) t),
  -- Qui a atteint une étape a passé les précédentes, même si leur événement s'est perdu.
  'parcours', (select jsonb_build_array(
    jsonb_build_object('etape', 'arrivee', 'joueurs', count(*)),
    jsonb_build_object('etape', 'chargement', 'joueurs', count(*) filter (where charge or court or termine or rejoue)),
    jsonb_build_object('etape', 'course', 'joueurs', count(*) filter (where court or termine or rejoue)),
    jsonb_build_object('etape', 'fin', 'joueurs', count(*) filter (where termine or rejoue)),
    jsonb_build_object('etape', 'rejoue', 'joueurs', count(*) filter (where rejoue))) from j),
  -- Toujours toutes les provenances de la période : le filtre ne s'applique pas ici.
  'provenances', (select coalesce(jsonb_agg(to_jsonb(x) order by x.visites desc, x.canal, x.lien), '[]') from (
    select origine, canal, lien, count(distinct visite) as visites, count(distinct joueur) as joueurs,
      count(distinct joueur) filter (where type = 'course_debut') as coureurs,
      count(distinct joueur) filter (where type = 'clic_album') as musique from tous group by origine, canal, lien) x),
  'grille', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (
    select extract(isodow from quand)::int as jour, extract(hour from quand)::int as heure, count(*) as n from f group by 1, 2) x),
  'departs', (select coalesce(jsonb_agg(to_jsonb(x) order by x.n desc, x.ou nulls first), '[]') from (
    select case when type = 'cachee' then ou end as ou, count(*) as n from dernier group by 1) x),
  'chutes', (select coalesce(jsonb_agg(to_jsonb(x) order by x.n desc), '[]') from (
    select d->>'choix' as choix, count(*) as n from e where type = 'mort_choix' group by 1) x),
  'clics', (select coalesce(jsonb_agg(to_jsonb(x) order by x.n desc), '[]') from (
    select d->>'ou' as ecran, d->>'bouton' as bouton, count(*) as n, count(distinct joueur) as joueurs,
      round((percentile_cont(0.5) within group (order by (d->>'depuisChargement')::numeric))::numeric) as mediane_s
    from e where type = 'clic' group by 1, 2) x),
  'clics_heures', (select coalesce(jsonb_agg(to_jsonb(x) order by x.jour, x.heure), '[]') from (
    select (created_at at time zone 'Europe/Paris')::date as jour, extract(hour from created_at at time zone 'Europe/Paris')::int as heure,
      d->>'ou' as ecran, d->>'bouton' as bouton, count(*) as n from e where type = 'clic' group by 1, 2, 3, 4) x)
);
$$;

revoke all on function public.tb_pote(date, date, text) from public, anon, authenticated;
grant execute on function public.tb_pote(date, date, text) to anon;

notify pgrst, 'reload schema';

-- VÉRIFICATION : une ligne par provenance, avec ses visites.
select x->>'origine' as origine, x->>'canal' as canal, x->>'lien' as lien, x->>'visites' as visites
from jsonb_array_elements(public.tb_pote()->'provenances') x;
