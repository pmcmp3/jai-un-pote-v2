-- LIENS-A-COLLER.sql — La page de liens dans PMC Publisher (6 décembre 2026).
-- À coller dans Supabase (projet khlxublwgcqihuezzsam) : SQL Editor → New query → Run.
-- Ré-exécutable. Crée une fonction de lecture : aucune donnée n'est modifiée ni supprimée.
--
-- La page https://la-ville-est-belle-pmc.fr/liens/ (dépôt JEU, public/liens/) écrit
-- deux événements : « liens_vue » à l'ouverture, « liens_clic » par bouton touché.
-- Tout se compte en VISITES : deux clics sur Spotify dans la même visite font un.
--   p_depuis, p_jusqua : jours de Paris, inclus.
-- Une visite garde le jour et la provenance de son ouverture ; ?src=test ne compte pas.
create or replace function public.tb_liens(p_depuis date default null, p_jusqua date default null)
returns jsonb language sql stable security definer set search_path = '' as $$
with vues as (
  select distinct on (details->>'visite') details->>'visite' as visite, source,
    (created_at at time zone 'Europe/Paris')::date as jour,
    details->>'appli' as appli, lower(details->>'referent') as referent, lower(details->>'lien') as lien
  from public.evenements where type = 'liens_vue' and details->>'visite' is not null
  order by details->>'visite', created_at, id
), v as (
  select visite, jour, lien,
    case when appli = 'instagram' or referent ~ 'instagram' or lien ~ '^(ig|insta)' then 'instagram'
      when appli is not null then appli
      when lien is not null then 'lien'
      when referent is not null then 'site ' || referent
      else 'direct' end as canal
  from vues where source is distinct from 'test'
), p as (
  select * from v where (p_depuis is null or jour >= p_depuis) and (p_jusqua is null or jour <= p_jusqua)
), clics as (
  select distinct p.visite, ev.details->>'bouton' as bouton
  from public.evenements ev join p on p.visite = ev.details->>'visite'
  where ev.type = 'liens_clic' and ev.details->>'bouton' is not null
), f as (
  select p.*, coalesce(c.clique, false) as clique, coalesce(c.musique, false) as musique, coalesce(c.jeu, false) as jeu
  from p left join (
    select visite, true as clique, bool_or(bouton not in ('jeu', 'instagram')) as musique, bool_or(bouton = 'jeu') as jeu
    from clics group by visite) c using (visite)
)
select jsonb_build_object(
  'debut', (select min(jour) from v),
  'totaux', (select jsonb_build_object('visites', count(*), 'clique', count(*) filter (where clique),
    'musique', count(*) filter (where musique), 'jeu', count(*) filter (where jeu)) from f),
  'jours', (select coalesce(jsonb_agg(to_jsonb(x) order by x.jour), '[]') from (
    select jour, count(*) as visites, count(*) filter (where musique) as musique, count(*) filter (where jeu) as jeu from f group by jour) x),
  'provenances', (select coalesce(jsonb_agg(to_jsonb(x) order by x.visites desc, x.canal, x.lien), '[]') from (
    select canal, lien, count(*) as visites, count(*) filter (where musique) as musique, count(*) filter (where jeu) as jeu from f group by canal, lien) x),
  'boutons', (select coalesce(jsonb_agg(to_jsonb(x) order by x.visites desc, x.bouton), '[]') from (
    select bouton, count(*) as visites from clics group by bouton) x)
);
$$;

revoke all on function public.tb_liens(date, date) from public, anon, authenticated;
grant execute on function public.tb_liens(date, date) to anon;

notify pgrst, 'reload schema';

-- VÉRIFICATION : une ligne. Tant que personne n'a ouvert la page, visites vaut 0.
select public.tb_liens()->'totaux' as totaux;
