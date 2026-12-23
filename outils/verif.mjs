// verif.mjs — Le filet de sécurité (`npm run verif`, 9 octobre 2026) : enchaîne
// les tests qui comptent, chacun conclut par OK ou ÉCHEC (outils/verdict.mjs),
// et le tout répond par un code de sortie. deploy.sh refuse de mettre en ligne
// sur un ÉCHEC.
//   npm run verif              → tout (≈ 3 min)
//   npm run verif -- collisions clavier   → seulement ceux-là
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const racine = fileURLToPath(new URL("..", import.meta.url));
// Du plus rapide au plus lent ; chaque ligne : nom, commande, ce qui est garanti.
const TESTS = [
  ["regles", ["outils/mesurer.mjs", "20"], {}, "joueur idéal sans choc, joueur immobile touche tout"],
  ["conflits", ["outils/pieces-piegees.mjs", "20"], {}, "aucune pièce ni brique de lait dans un obstacle ou un véhicule"],
  ["collisions", ["outils/collisions.mjs"], {}, "chaque obstacle percuté coûte"],
  ["ecraser", ["outils/ecraser.mjs"], {}, "une petite bête prise par le dessus s’écrase sans rien coûter"],
  ["tap-android", ["outils/tap-android.mjs"], {}, "un tap = un saut sur Android"],
  ["tuto", ["outils/tuto-neuf.mjs"], {}, "chaque tuto tombe sur une route dégagée"],
  ["menu-android", ["outils/menu-android.mjs"], {}, "choisir une puce ne fait rien bouger"],
  ["clavier", ["outils/clavier.mjs"], {}, "la carte reste en vue quand le clavier s'ouvre"],
  ["premiere", ["outils/premiere.mjs"], {}, "première visite façon Instagram, de bout en bout"],
  ["depart-rapide", ["outils/depart-rapide.mjs"], {}, "joueur neuf : on roule sans rien écrire, pseudo puis Insta demandés à la fin, suivi des champs, de la mort et des sorties"],
  ["volumes", ["outils/volumes.mjs"], {}, "curseurs Musique / Effets"],
  ["sons", ["outils/sons-course.mjs"], {}, "course entière : sons dans leur décor, aucune erreur"],
  ["perf", ["outils/perf-plage.mjs"], {}, "une image coûte moins de 8,3 ms à CPU ×4"],
  ["hors-ligne", ["outils/hors-ligne.mjs"], {}, "la page s’ouvre sans réseau quel que soit le lien, et ?9 recharge proprement"],
  ["sql", ["outils/sql-concours.mjs"], {}, "le SQL du concours rejoué sur un vrai Postgres : classement, plafonds, confidentialité"],
  ["clics", ["outils/clics.mjs"], {}, "chaque bouton touché est noté sans pseudo, et relu par les vues du suivi"],
  ["tableau", ["outils/tableau.mjs"], {}, "la provenance est notée à l'arrivée, et le tableau de PMC Publisher compte juste"],
  ["classement", ["outils/classement-general.mjs"], {}, "classement général, commission, joueur sans ligue (base simulée)"],
  ["ligue-fin", ["outils/ligue-fin.mjs"], {}, "sans ligue, l'écran de fin en crée une sur place ; lien partagé avec la ligue ; nom pris → personne n'entre (base simulée)"],
  ["ligue-nom", ["outils/ligue-nom.mjs"], {}, "nom de ligue choisi → lien à secret, WhatsApp/SMS/Snap, nom pris, pote qui rejoint, inconnu refusé (base simulée)"],
  ["turbo", ["outils/turbo.mjs"], {}, "le lait fait exploser les obstacles, sans perdre de pote"],
  ["bouclier", ["outils/bouclier.mjs"], {}, "aucune invincibilité ne passe d'une course à la suivante"],
  ["accessibilite", ["outils/accessibilite.mjs"], {}, "axe-core sur chaque écran, clavier dans les tiroirs"],
  ["lignes", ["outils/lignes.mjs"], {}, "aucun mot seul en bout de texte, de 320 à 430 px"],
  ["contraste", ["outils/contraste.mjs"], {}, "le contraste de tout ce qui est écrit, du menu à la plage"],
  ["ecrans", ["outils/audit-ecrans.mjs", "320x568", "393x852", "430x932"], {}, "cibles tactiles ≥ 44 px, rien de coupé ni hors écran, du plus petit au plus grand téléphone"],
  ["build", null, {}, "le build se construit et tourne sans erreur"],
];
const demandes = process.argv.slice(2);
const choisis = demandes.length ? TESTS.filter(([n]) => demandes.includes(n)) : TESTS;
const bilan = [];
const t0 = Date.now();
// Un test lancé au bout de son délai, ou qui échoue, est relancé UNE fois :
// s'il passe au second essai, il est signalé « instable » (navigateur sans
// tête parfois lent à démarrer) mais ne bloque pas la mise en ligne.
const DELAI_MS = 150000;
function executer(cmd, args, env = {}) {
  return new Promise((fin) => {
    const p = spawn(cmd, args, { cwd: racine, env: { ...process.env, ...env }, timeout: DELAI_MS });
    let stdout = "", stderr = "", error = null;
    p.stdout.on("data", (d) => { stdout += d; });
    p.stderr.on("data", (d) => { stderr += d; });
    p.on("error", (e) => { error = e; fin({ stdout, stderr, error, status: 1 }); });
    p.on("close", (status, signal) => fin({ stdout, stderr, error: signal ? new Error(`arrêté (${signal}) après ${DELAI_MS / 1000} s`) : error, status }));
  });
}
async function lancer(args, env) {
  if (args) return executer("node", args, env);
  // Ce qui part en ligne : le build, servi tel quel, une course lancée.
  const b = await executer("npx", ["vite", "build", "--base=./", "--outDir=dist-pages", "--emptyOutDir", "--logLevel=error"]);
  if (b.status !== 0) return b;
  return executer("node", ["outils/capture.mjs", "depart"], { SERVIR: "dist" });
}
function lire(r) {
  const sortie = `${r.stdout || ""}${r.stderr || ""}${r.error ? `\n${r.error.message}` : ""}`;
  const ligne = sortie.split("\n").reverse().find((l) => /^(✅ OK|❌ ÉCHEC)/.test(l)) || "";
  return { sortie, ligne, ok: r.status === 0 && ligne.startsWith("✅") };
}
// Quatre tests à la fois (chacun a son serveur et son navigateur). Ceux de SEULS
// passent sans voisin : perf mesure un temps de calcul. Un second essai se fait
// seul lui aussi, une fois les autres finis : la charge n'y est pour rien.
const PARALLELE = 4, SEULS = new Set(["perf"]);
async function passer([nom, args, env, quoi], second) {
  const t = Date.now(), res = lire(await lancer(args, env));
  if (!res.ok && !second) { console.log(`… ${nom} à relancer seul`); return false; }
  console.log(`▶ ${nom.padEnd(13)} ${quoi} … ${res.ok ? (second ? "OK au 2e essai (instable)" : "OK") : "ÉCHEC"} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
  if (res.ligne) console.log(`    ${res.ligne.replace(/^(✅ OK|❌ ÉCHEC) — /, "")}`);
  if (!res.ok) console.log(res.sortie.split("\n").slice(-25).map((l) => `    │ ${l}`).join("\n"));
  bilan.push([nom, res.ok, res.ok && second]);
  return true;
}
const aRelancer = [], file = choisis.filter(([n]) => !SEULS.has(n));
await Promise.all(Array.from({ length: PARALLELE }, async () => {
  while (file.length) { const test = file.shift(); if (!(await passer(test, false))) aRelancer.push(test); }
}));
for (const test of choisis.filter(([n]) => SEULS.has(n))) if (!(await passer(test, false))) aRelancer.push(test);
for (const test of aRelancer) await passer(test, true);
const rates = bilan.filter(([, ok]) => !ok).map(([n]) => n);
const instables = bilan.filter(([, ok, i]) => ok && i).map(([n]) => n);
if (instables.length) console.log(`\n⚠️ Instable(s), passé(s) au second essai : ${instables.join(", ")}`);
console.log(`\n${rates.length ? `❌ ÉCHEC : ${rates.join(", ")}` : `✅ Tout est vert (${bilan.length} tests)`} en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exitCode = rates.length ? 1 : 0;
