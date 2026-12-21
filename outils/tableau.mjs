// tableau.mjs — La provenance des visites et le tableau de PMC Publisher, de bout
// en bout (`node outils/tableau.mjs`) : de vraies arrivées dans le jeu, puis
// TABLEAU-APP-A-COLLER.sql sur un Postgres en mémoire.
// ⚠️ Ne contacte jamais la base de production.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { createServer } from "vite";
import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";
import { verdict } from "./verdict.mjs";
const racine = fileURLToPath(new URL("..", import.meta.url));
let ko = 0;
const ok = (c, quoi, detail = "") => { console.log(`  ${c ? "ok  " : "KO  "} ${quoi}${detail ? " — " + detail : ""}`); if (!c) ko++; };
const egal = (a, b, quoi) => ok(JSON.stringify(a) === JSON.stringify(b), quoi, JSON.stringify(a));

const serveur = await createServer({ root: racine, logLevel: "error", server: { host: "localhost", port: 5187, strictPort: false, hmr: false, watch: { ignored: ["**/*"] } } });
await serveur.listen();
const navigateur = await chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP *.supabase.co ~NOTFOUND"] });
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
async function arriver(userAgent, recherche, referer) {
  const contexte = await navigateur.newContext({ userAgent, viewport: { width: 390, height: 844 } });
  const page = await contexte.newPage();
  await page.goto(`http://localhost:${serveur.httpServer.address().port}/?debug${recherche}`, { referer });
  await page.waitForFunction(() => (window.__evenements || []).some((e) => e.type === "arrivee"), null, { timeout: 20000 });
  const e = await page.evaluate(() => window.__evenements.find((x) => x.type === "arrivee"));
  await contexte.close();
  return e;
}
const reelles = [
  await arriver(`${IPHONE} Instagram 350.0.0`, "&src=ig-bio"),
  await arriver(`${IPHONE} Version/18.0 Safari/604.1`, "&ligue=lesgamers"),
  await arriver(`${IPHONE} Version/18.0 Safari/604.1`, "", "https://www.exemple.fr/une/page?secret=1"),
  await arriver(`${IPHONE} Version/18.0 Safari/604.1`, ""),
];
await navigateur.close(); await serveur.close();
const vu = ({ details: d }) => [d.appli, d.referent, d.lien, d.invite];
egal(vu(reelles[0]), ["instagram", null, "ig-bio", false], "ouvert dans Instagram, avec l'étiquette du lien");
egal(vu(reelles[1]), [null, null, null, true], "lien d'invitation d'une ligue");
egal(vu(reelles[2]), [null, "www.exemple.fr", null, false], "site d'avant : son nom, jamais la page");
egal(vu(reelles[3]), [null, null, null, false], "accès direct");

const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role; grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;`);
for (const f of ["schema-v2.sql", "CONCOURS-A-COLLER.sql", "AVANT-LE-LANCEMENT.sql", "TABLEAU-APP-A-COLLER.sql", "TABLEAU-APP-A-COLLER.sql"])
  await db.exec(readFileSync(`${racine}supabase/${f}`, "utf8").replace(/^\s*notify pgrst.*$/gim, ""));
const poser = (type, details, quand, source = null) => db.query("insert into public.evenements (type, details, created_at, source, pseudo) values ($1, $2::jsonb, $3, $4, 'pseudosecret')", [type, JSON.stringify(details), quand, source]);
for (const e of reelles) await poser("arrivee", e.details, "2026-12-07T10:00:00Z", e.source);
// Ancienne version : rien de noté, ou seulement l'étiquette du téléphone.
// j1 vient deux jours de suite et court deux fois ; son chargement s'est perdu.
const A = { visite: "a", joueur: "j1" }, B = { visite: "b", joueur: "j1" }, C = { visite: "c", joueur: "j2" };
await poser("arrivee", { ...A, depuisChargement: 0 }, "2026-12-01T22:59:00Z");
await poser("course_debut", { ...A, partie: 0, depuisChargement: 12 }, "2026-12-01T23:01:00Z");
await poser("mort", { ...A, partie: 1, temps: 40, depuisChargement: 60 }, "2026-12-01T23:02:00Z");
await poser("mort_choix", { ...A, partie: 1, choix: "continuer", depuisChargement: 61 }, "2026-12-01T23:02:01Z");
await poser("mort", { ...A, partie: 1, temps: 100, depuisChargement: 130 }, "2026-12-01T23:03:00Z");
await poser("arrivee", { ...B, depuisChargement: 0 }, "2026-12-02T12:00:00Z");
await poser("course_debut", { ...B, partie: 1, depuisChargement: 5 }, "2026-12-02T12:00:05Z");
await poser("course_finie", { ...B, partie: 2, temps: 173, depuisChargement: 180 }, "2026-12-02T12:03:00Z");
await poser("clic_album", { ...B, plateforme: "spotify", depuisChargement: 190 }, "2026-12-02T12:03:10Z");
await poser("clic", { ...B, bouton: "replay-button", ou: "fin", depuisChargement: 195 }, "2026-12-02T12:03:15Z");
await poser("arrivee", { ...C, depuisChargement: 0 }, "2026-12-02T13:00:00Z", "insta-story");
await poser("cachee", { ...C, ou: "menu-pseudo", temps: 0, depuisChargement: 20 }, "2026-12-02T13:00:20Z", "insta-story");
// Ni une visite de test, ni un départ sans arrivée ne comptent.
await poser("arrivee", { visite: "t", joueur: "moi", appli: "instagram", referent: null, lien: null, invite: false, depuisChargement: 0 }, "2026-12-02T14:00:00Z", "test");
await poser("cachee", { visite: "z", joueur: "robot", ou: "menu-ligue", depuisChargement: 3 }, "2026-12-02T14:00:00Z");

await db.exec("set role anon");
const lire = async (...args) => (await db.query("select public.tb_pote($1::date, $2::date, $3) as t", [args[0] ?? null, args[1] ?? null, args[2] ?? null])).rows[0].t;
const t = await lire(null, "2026-12-06");
egal([t.totaux.visites, t.totaux.joueurs, t.totaux.coureurs, t.totaux.revenus, t.totaux.courses, t.totaux.musique_joueurs], [3, 2, 1, 1, 2, 1], "un joueur venu deux jours compte une fois");
egal(t.jours.map((x) => [x.jour, x.visites, x.courses]), [["2026-12-01", 1, 1], ["2026-12-02", 2, 1]], "une visite garde le jour de son arrivée, à Paris");
egal(t.parcours.map((x) => x.joueurs), [2, 1, 1, 1, 1], "le parcours ne remonte jamais, même si un événement manque");
const a = (serie, s) => t[serie].find((p) => p.t === s).n;
egal([a("retention_visites", 0), a("retention_visites", 20), a("retention_visites", 25), a("retention_visites", 195), a("retention_visites", 200)], [3, 3, 2, 1, 0], "rétention des visites");
egal([a("retention_courses", 0), a("retention_courses", 100), a("retention_courses", 105), a("retention_courses", 170)], [2, 2, 1, 1], "rétention des courses, une partie continuée compte une fois");
egal(t.provenances.map((p) => [p.origine, p.canal, p.lien, p.visites]), [["inconnue", "inconnue", null, 2], ["instagram", "instagram", "insta-story", 1]], "provenance des anciennes visites");
egal((await lire("2026-12-07")).provenances.map((p) => `${p.origine}/${p.canal}/${p.lien}`).sort(), ["ailleurs/direct/null", "ailleurs/invitation/null", "ailleurs/site www.exemple.fr/null", "instagram/instagram/ig-bio"], "provenance des nouvelles visites");
const ig = await lire(null, null, "instagram");
egal([ig.totaux.visites, ig.totaux.courses, ig.departs, ig.provenances.length], [2, 0, [{ n: 1, ou: null }, { n: 1, ou: "menu-pseudo" }], 6], "le filtre Instagram vaut partout, sauf pour la liste des provenances");
const vide = await lire("2030-01-01");
egal([vide.totaux.visites, vide.totaux.partie_mediane_s, vide.jours, vide.clics, vide.debut], [0, null, [], [], "2026-12-01"], "une période vide rend des zéros");
egal(t.clics.map((c) => [c.bouton, c.n]), [["replay-button", 1]], "les clics suivent la période");
ok(!/secret|"j1"|"j2"|robot/.test(JSON.stringify([t, ig])), "ni pseudo ni identifiant dans la réponse");
let ferme = false;
try { await db.query("select * from public.evenements"); } catch { ferme = true; }
ok(ferme, "les événements bruts restent illisibles avec la clé publique");
await db.close();
verdict(ko === 0, ko ? `${ko} point(s) en défaut` : "provenance notée à l'arrivée, tableau juste par période et par provenance, sans pseudo");
