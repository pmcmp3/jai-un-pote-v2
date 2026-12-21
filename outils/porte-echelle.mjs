// porte-echelle.mjs — L'échelle de la porte album / abonnement, vérifiée dans
// le VRAI jeu pour chaque état (5 octobre 2026) :
//   node outils/porte-echelle.mjs
// Pour chaque cas : localStorage posé, une course lancée, puis ce que la porte
// demanderait pour CONTINUER et pour REJOUER (screens.niveauConversionCourant).
import { createServer } from "vite";
import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";

const racine = fileURLToPath(new URL("..", import.meta.url));
const serveur = await createServer({ root: racine, logLevel: "error", server: { host: "localhost", port: 5195, strictPort: false, hmr: false } });
await serveur.listen();
const port = serveur.httpServer.address().port;
const navigateur = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });

// [cartes de mort DÉJÀ ouvertes au moment du choix (celle-ci comprise), album
// ajouté, abonné] → ce que demanderaient CONTINUER et REJOUER sur la carte de
// mort, et REJOUER sur l'écran de fin.
const CAS = [
  [1, false, false, "1re mort, rien fait", "continuer:presave rejouer:presave fin:presave"],
  [1, true, false, "1re mort, album ajouté", "continuer:libre rejouer:libre fin:libre"],
  [2, true, false, "2e mort, pas abonné", "continuer:suivre rejouer:suivre fin:libre"],
  [2, true, true, "2e mort, abonné", "continuer:libre rejouer:libre fin:libre"],
  [2, false, false, "2e mort, album jamais ouvert", "continuer:presave rejouer:presave fin:presave"],
  [6, true, false, "7e mort, pas abonné", "continuer:suivre rejouer:suivre fin:libre"],
  [6, true, true, "7e mort, abonné", "continuer:libre rejouer:libre fin:libre"],
];
let ok = 0;
for (const [morts, album, suivi, nom, attendu] of CAS) {
  const contexte = await navigateur.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await contexte.newPage();
  await page.addInitScript(([morts, album, suivi]) => {
    if (sessionStorage.getItem("pose")) return;
    sessionStorage.setItem("pose", "1");
    localStorage.clear();
    localStorage.setItem("jp2Pseudo", "test"); localStorage.setItem("jp2Insta", "test.mp3"); localStorage.setItem("jp2LigueVue", "1");
    localStorage.setItem("jp2-appris", '["tap","haut","double"]'); localStorage.setItem("jp2-conseils-vus", '{"lait":1,"alerte":1,"mouette":1}');
    localStorage.setItem("jp2Parties", "5"); localStorage.setItem("jp2Morts", String(morts));
    if (album) localStorage.setItem("jp2MorceauOuvert", "1");
    if (suivi) localStorage.setItem("jp2PmcSuivi", "1");
  }, [morts, album, suivi]);
  await page.goto(`http://localhost:${port}/?debug`);
  await page.waitForFunction(() => !document.getElementById("play-button").disabled, null, { timeout: 20000 });
  await page.click("#play-button");
  await page.waitForFunction(() => window.__pote && window.__pote.estDemarre(), null, { timeout: 30000 });
  const c = await page.evaluate(() => window.__pote.conversion());
  const m = /rejouer:(\w+) continuer:(\w+) fin:(\w+)/.exec(c);
  const lu = `continuer:${m[2]} rejouer:${m[1]} fin:${m[3]}`;
  const bon = lu === attendu;
  if (bon) ok += 1;
  console.log(`${bon ? "OK " : "NON"} ${nom.padEnd(38)} → ${lu}${bon ? "" : `   (attendu ${attendu})`}`);
  await contexte.close();
}
console.log(`${ok}/${CAS.length} cas conformes`);
await navigateur.close();
await serveur.close();
