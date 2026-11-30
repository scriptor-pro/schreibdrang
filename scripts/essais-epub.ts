// Prépare le jeu d'essai de l'EPUB d'une pièce et d'un scénario : pour chaque
// essai, le Markdown que la page envoie à la commande export_epub (<nom>.md)
// et ses métadonnées (<nom>.json). Le test Rust epub_piece_et_scenario_valides
// lance ce script, exporte chaque essai et le passe à EPUBCheck.
//
// Usage : bun scripts/essais-epub.ts <dossier de sortie>

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { screenplayToEpub } from "../src/scenario-pandoc.ts";
import { playToEpub } from "../src/theatre-pandoc.ts";
import { NEW_PLAY } from "../src/theatre.ts";

const out = process.argv[2];
if (!out) throw new Error("Usage : bun scripts/essais-epub.ts <dossier de sortie>");
mkdirSync(out, { recursive: true });

const source = (name: string) => readFileSync(join(import.meta.dir, "../tests/epub", name), "utf8");

interface Essai {
  name: string;
  kind: "piece" | "scenario";
  markdown: string;
  meta: { title: string; authors: string[]; subtitle: string | null; titlePage: boolean };
}

const ciel = screenplayToEpub(source("sous-le-grand-ciel.fountain"));
const essais: Essai[] = [
  {
    name: "antoine",
    kind: "piece",
    markdown: playToEpub(source("antoine-contre-josephine.md")),
    meta: { title: "antoine-contre-josephine", authors: [], subtitle: null, titlePage: true },
  },
  { name: "piece-neuve", kind: "piece", markdown: playToEpub(NEW_PLAY), meta: { title: "piece", authors: [], subtitle: null, titlePage: true } },
  { name: "grand-ciel", kind: "scenario", markdown: ciel, meta: { title: "sous-le-grand-ciel", authors: [], subtitle: null, titlePage: false } },
  {
    name: "grand-ciel-couverture",
    kind: "scenario",
    markdown: ciel,
    meta: { title: "L'été : « tout » & rien", authors: ["Élise Martin", "Marc Dupont"], subtitle: "d'après Le Grand Ciel", titlePage: true },
  },
  {
    name: "scenario-cas",
    kind: "scenario",
    markdown: screenplayToEpub(source("scenario-cas.fountain")),
    meta: { title: "scenario-cas", authors: [], subtitle: null, titlePage: false },
  },
  {
    name: "scenario-sans-scene",
    kind: "scenario",
    markdown: screenplayToEpub(source("scenario-sans-scene.fountain")),
    meta: { title: "scenario-sans-scene", authors: [], subtitle: null, titlePage: false },
  },
];

for (const essai of essais) {
  writeFileSync(join(out, `${essai.name}.md`), essai.markdown);
  writeFileSync(join(out, `${essai.name}.json`), JSON.stringify({ kind: essai.kind, meta: essai.meta }, null, 2));
}
console.log(`${essais.length} essais écrits dans ${out}`);
