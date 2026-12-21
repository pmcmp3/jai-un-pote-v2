// clics.mjs — Le suivi des clics, de bout en bout (`node outils/clics.mjs`) :
// de vrais clics dans le jeu, puis leurs événements relus par les vues de
// SUIVI-CLICS-A-COLLER.sql sur un Postgres en mémoire.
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

const serveur = await createServer({ root: racine, logLevel: "error", server: { host: "localhost", port: 5186, strictPort: false, hmr: false, watch: { ignored: ["**/*"] } } });
await serveur.listen();
// Au rechargement, le dernier « cachee » échappe à la simulation : la vraie base est coupée.
const navigateur = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required", "--host-resolver-rules=MAP *.supabase.co ~NOTFOUND"] });
const page = await (await navigateur.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
const erreurs = [];
page.on("pageerror", (e) => erreurs.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem("jp2Pseudo", "pseudosecret"); localStorage.setItem("jp2Insta", "instasecret"); localStorage.setItem("jp2LigueVue", "1");
});
await page.goto(`http://localhost:${serveur.httpServer.address().port}/?debug`);
await page.waitForFunction(() => !document.getElementById("play-button").disabled, null, { timeout: 20000 });
const toucher = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
for (const s of ["#step3-profil", "#step3-ligue", "#step2-back", '#skin-options [data-cle="velo"] button', '#classement-onglets [data-vue="ligues"]', "#play-button"]) await toucher(s);
await page.mouse.click(195, 5); // le décor n'est pas un bouton
const evts = await page.evaluate(() => window.__evenements);
await navigateur.close(); await serveur.close();

const clics = evts.filter((e) => e.type === "clic");
const noms = clics.map((e) => e.details.bouton);
ok(["step3-profil", "step3-ligue", "step2-back", "tenue-velo", "classement-ligues", "play-button"].every((n, i) => noms[i] === n), "chaque bouton touché est noté, dans l'ordre", noms.join(", "));
ok(clics[1].details.ou === "menu-pseudo" && clics[2].details.ou === "menu-ligue", "l'écran noté est celui d'avant le clic", clics.map((e) => e.details.ou).join(", "));
ok(clics.every((e) => e.details.visite && e.details.joueur && !("pseudo" in e) && !("ligue" in e)) && !/secret/.test(JSON.stringify(clics)), "ni pseudo, ni Insta, ni ligue dans un clic");
ok(erreurs.length === 0, "aucune erreur dans la page", erreurs.join(" | "));

const db = new PGlite();
const q = async (sql) => (await db.query(sql)).rows;
await db.exec(`create role anon; create role authenticated; create role service_role; grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;`);
for (const f of ["schema-v2.sql", "CONCOURS-A-COLLER.sql", "AVANT-LE-LANCEMENT.sql", "SUIVI-CLICS-A-COLLER.sql", "SUIVI-CLICS-A-COLLER.sql"])
  await db.exec(readFileSync(`${racine}supabase/${f}`, "utf8").replace(/^\s*notify pgrst.*$/gim, ""));
const poser = (type, details, quand = "2026-12-06T22:30:00Z") => db.query("insert into public.evenements (type, details, created_at) values ($1, $2::jsonb, $3)", [type, JSON.stringify(details), quand]);
for (const e of clics) await poser("clic", e.details, "2026-12-06T23:30:00Z");
// Partie 1 : mort à 40 s, « Continuer », mort à 100 s. Partie 2 : finie à 170 s. Partie 3, autre visite : quittée à 20 s.
await poser("mort", { visite: "a", joueur: "j", partie: 1, temps: 40, depuisChargement: 60 });
await poser("mort", { visite: "a", joueur: "j", partie: 1, temps: 100, depuisChargement: 130 });
await poser("course_finie", { visite: "a", joueur: "j", partie: 2, temps: 170, depuisChargement: 320 });
await poser("cachee", { visite: "b", joueur: "k", partie: 1, ou: "course", temps: 20, depuisChargement: 40 });
await poser("cachee", { visite: "b", joueur: "k", partie: 1, ou: "menu-ligue", temps: 999, depuisChargement: 41 });
for (const visite of ["a", "b"]) await poser("arrivee", { visite, joueur: visite, depuisChargement: 0 }, "2026-12-06T22:00:00Z");
// Un départ sans arrivée : la trace laissée par un test, pas une visite.
await poser("cachee", { visite: "test", joueur: "t", ou: "menu-ligue", temps: 0, depuisChargement: 3 });
await db.exec("set role anon");
const parties = await q("select tranche_s, parties::int, finies::int from public.tb_parties");
ok(JSON.stringify(parties) === JSON.stringify([{ tranche_s: 0, parties: 1, finies: 0 }, { tranche_s: 90, parties: 1, finies: 0 }, { tranche_s: 150, parties: 1, finies: 1 }]), "une partie continuée compte une fois, à sa durée totale", JSON.stringify(parties));
const s = (await q("select * from public.tb_sejours"))[0];
ok(Number(s.parties) === 3 && Number(s.partie_mediane_s) === 100, "partie médiane", JSON.stringify(s));
const departs = await q("select sum(visites)::int as n from public.tb_departs"), jours = await q("select sum(visites)::int as n from public.tb_jours");
ok(Number(s.visites) === 2 && departs[0].n === 2 && jours[0].n === 2, "une visite sans arrivée ne compte pas", JSON.stringify([s.visites, departs, jours]));
const h = await q("select jour::text, heure, sum(n)::int as n from public.tb_clics_heures group by 1, 2");
ok(h.length === 1 && h[0].jour === "2026-12-07" && h[0].heure === 0 && h[0].n === clics.length, "jour et heure de Paris", JSON.stringify(h));
ok((await q("select * from public.tb_clics")).length === clics.length, "une ligne par écran et bouton");
let ferme = false;
try { await q("select * from public.evenements"); } catch { ferme = true; }
ok(ferme, "les événements bruts restent illisibles avec la clé publique");
await db.close();
verdict(ko === 0, ko ? `${ko} point(s) en défaut` : `${clics.length} clics notés et relus par les vues, sans pseudo`);
