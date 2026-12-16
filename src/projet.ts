// Projet : un dossier contenant projet.json, le texte et ses fiches.
// Module pur (aucun accès à la page ni à Tauri), comme serie.ts.

import { normalizeSetup } from "./miseenpage.ts";
import type { PageSetup } from "./miseenpage.ts";
import { FORMATS } from "./recents.ts";
import type { Format } from "./recents.ts";
import { dirOf, folderName } from "./serie.ts";
import type { PlayExport } from "./theatre-exports.ts";

export const PROJECT_FILE = "projet.json";

export interface Projet {
  version: 1;
  title: string;
  format: Format;
  text: string; // nom du fichier du texte, dans le dossier du projet
  model: string; // scénario : même valeur que Choice.model
  target: number; // scénario : longueur cible en pages ; 0 = aucune
  setup: PageSetup | null; // mise en page d'une page blanche
  theatreExport: PlayExport | null; // mise en page d'export d'une pièce
  dictionary: string[]; // dictionnaire propre au texte
  ignored: string[]; // remarques ignorées de la correction
  // Les champs que cette version ne connaît pas : gardés tels quels à chaque
  // réécriture, pour qu'une version plus ancienne n'efface pas ceux d'une plus récente.
  extra: Record<string, unknown>;
}

const KNOWN = ["version", "title", "format", "text", "model", "target", "setup", "theatreExport", "dictionary", "ignored"];
const SETUP_FIELDS = ["spacing", "top", "bottom", "left", "right"];

export function newProjet(title: string, format: Format, text: string): Projet {
  return { version: 1, title, format, text, model: "", target: 0, setup: null, theatreExport: null, dictionary: [], ignored: [], extra: {} };
}

const strings = (value: unknown): string[] => (Array.isArray(value) && value.every((item) => typeof item === "string") ? value : []);

// Un fichier illisible, d'une autre version, sans format ou sans texte valide
// donne undefined : l'app refuse alors d'ouvrir le projet.
export function normalizeProjet(raw: string): Projet | undefined {
  let o: any;
  try {
    o = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!o || typeof o !== "object" || Array.isArray(o) || o.version !== 1) return undefined;
  if (!FORMATS.includes(o.format)) return undefined;
  // Le texte est un nom de fichier du dossier : il ne doit pas en sortir.
  if (typeof o.text !== "string" || o.text === "" || /[\/\\]/.test(o.text) || o.text.includes("..")) return undefined;
  const setup = o.setup && typeof o.setup === "object" && SETUP_FIELDS.every((field) => typeof o.setup[field] === "number") ? normalizeSetup(o.setup) : null;
  const te = o.theatreExport;
  const theatreExport = te && (te.layout === "manuscrit" || te.layout === "edition") && (te.page === "a4" || te.page === "a5") ? { layout: te.layout, page: te.page } : null;
  const extra = Object.fromEntries(Object.entries(o).filter(([key]) => !KNOWN.includes(key)));
  return {
    version: 1,
    title: typeof o.title === "string" ? o.title : "",
    format: o.format,
    text: o.text,
    model: typeof o.model === "string" ? o.model : "",
    target: typeof o.target === "number" && o.target > 0 ? o.target : 0,
    setup,
    theatreExport,
    dictionary: strings(o.dictionary),
    ignored: strings(o.ignored),
    extra,
  };
}

export function serializeProjet(projet: Projet): string {
  const { extra, ...known } = projet;
  return JSON.stringify({ ...extra, ...known }, null, 2) + "\n";
}

export function projectFolderName(title: string): string {
  return folderName(title, "projet");
}

export function projectTextName(title: string, format: Format): string {
  return projectFolderName(title) + (format === "scenario" ? ".fountain" : ".md");
}

// Ouverture d'un .md ou d'un .fountain, selon le projet.json de son dossier :
// raw vaut null s'il n'y en a pas, undefined s'il n'a pas pu être lu. Un
// projet illisible refuse l'ouverture : enregistrer son texte comme un texte
// seul écrirait dans son dossier.
export function projectOpening(raw: string | null | undefined, path: string): "projet" | "texte" | "illisible" {
  if (raw === null) return "texte";
  const projet = raw === undefined ? undefined : normalizeProjet(raw);
  if (!projet) return "illisible";
  return path.slice(dirOf(path).length) === projet.text ? "projet" : "texte";
}
