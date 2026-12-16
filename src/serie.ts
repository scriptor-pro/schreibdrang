// Série : un dossier contenant serie.json et un fichier par épisode.
// Module pur (aucun accès à la page ni à Tauri), comme fiches.ts.

import type { Sheet } from "./fiches.ts";
import { applyRename, planRename } from "./fiches-noms.ts";

export type Forme = "scenario" | "feuilleton";
export interface Episode { file: string; title: string }
export interface Serie {
  version: 1;
  title: string;
  forme: Forme;
  episodes: Episode[]; // dans l'ordre ; numéro = index + 1
  last: number; // index du dernier épisode ouvert
  model: string; // scénario : même valeur que Choice.model ; "" = sans modèle
  target: number; // scénario : longueur cible en pages
}

export const SERIE_FILE = "serie.json";
export const SERIE_SHEETS = "personnages.json";
export const MIN_EPISODES = 1, MAX_EPISODES = 99, DEFAULT_EPISODES = 6, DEFAULT_TARGET = 52;

export function episodeFileName(number: number, forme: Forme): string {
  return `episode-${String(number).padStart(2, "0")}.${forme === "scenario" ? "fountain" : "md"}`;
}

export function newSerie(title: string, forme: Forme, count: number, model: string, target: number): Serie {
  const n = Math.min(MAX_EPISODES, Math.max(MIN_EPISODES, Math.floor(count) || MIN_EPISODES));
  const episodes = Array.from({ length: n }, (_, i) => ({ file: episodeFileName(i + 1, forme), title: "" }));
  return { version: 1, title, forme, episodes, last: 0, model, target };
}

export function folderName(title: string, fallback = "serie"): string {
  const slug = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || fallback;
}

export function normalizeSerie(raw: string): Serie | undefined {
  let o: any;
  try {
    o = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!o || o.version !== 1 || !Array.isArray(o.episodes)) return undefined;
  if (o.forme !== "scenario" && o.forme !== "feuilleton") return undefined;
  // Un épisode illisible rend tout le fichier illisible : le filtrer décalerait la numérotation
  // et une sauvegarde ultérieure perdrait l'entrée. Un nom ne doit pas sortir du dossier.
  if (!o.episodes.every((e: any) => e && typeof e.file === "string" && e.file !== "" && !/[\/\\]/.test(e.file))) return undefined;
  const episodes: Episode[] = o.episodes.map((e: any) => ({ file: e.file, title: typeof e.title === "string" ? e.title : "" }));
  const last = Number.isInteger(o.last) && o.last >= 0 && o.last < episodes.length ? o.last : 0;
  return {
    version: 1,
    title: typeof o.title === "string" ? o.title : "",
    forme: o.forme,
    episodes,
    last,
    model: typeof o.model === "string" ? o.model : "",
    target: typeof o.target === "number" && o.target > 0 ? o.target : DEFAULT_TARGET,
  };
}

export function serializeSerie(serie: Serie): string {
  return JSON.stringify(serie, null, 2) + "\n";
}

export function episodeFormat(forme: Forme): "scenario" | "nouvelle" {
  return forme === "scenario" ? "scenario" : "nouvelle";
}

// La bible occupe le rang BIBLE dans la série ouverte : ce n'est pas un épisode.
export const BIBLE = -1;
export const BIBLE_FILE = "bible.md";

// shortcut: bible en texte libre seulement, sans conseils ; la version 3 (a-faire.md, section 8) ajoute le mode questions.
export function bibleTemplate(serie: Serie): string {
  const episodes = serie.episodes.map((_, i) => `### ${episodeHeading(serie, i)}\n`).join("\n");
  return [
    `# ${serie.title} : bible`, "",
    "## Pitch", "", "La série en une ou deux phrases.", "",
    "## L'histoire de la saison", "", "Le grand mouvement de la saison, du premier au dernier épisode.", "",
    "## Le monde de la série", "", "Où, quand, avec quelles règles.", "",
    "## Le ton de la série", "", "Comment la série se raconte : registre, rapport au sujet, rythme, humour, limites, œuvres voisines.", "",
    "## Les personnages", "", "Ce qui relie les personnages entre eux. Les fiches sont dans le menu Personnages.", "",
    "## Les arches", "", "L'évolution des personnages principaux et des intrigues sur la saison.", "",
    "## Les épisodes", "", "Le résumé de chaque épisode.", "", episodes,
    "## Les règles de la série", "", "Ce qui ne change jamais d'un épisode à l'autre : format, durée, structure type d'un épisode, ce que la série s'interdit.", "",
  ].join("\n");
}

export function episodeHeading(serie: Serie, index: number): string {
  if (index === BIBLE) return "Bible";
  const title = serie.episodes[index]?.title ?? "";
  return `Épisode ${index + 1}` + (title ? ` : ${title}` : "");
}

export function exportTitle(serie: Serie, index: number): string {
  return `${serie.title} — ${episodeHeading(serie, index)}`;
}

export function dirOf(path: string): string {
  return path.slice(0, Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1);
}

// Rang de l'épisode que ce fichier est dans la série, ou -1 s'il n'en est pas un.
export function episodeIndex(serie: Serie, path: string): number {
  const name = path.slice(dirOf(path).length);
  return serie.episodes.findIndex((episode) => episode.file === name);
}

// Ouverture d'un fichier .fountain ou .md, selon le serie.json de son dossier :
// null s'il n'y en a pas, undefined s'il n'a pas pu être lu. Une série
// illisible refuse l'ouverture : enregistrer l'épisode comme un texte seul
// écrirait dans son dossier, à côté de personnages.json.
export function episodeOpening(raw: string | null | undefined, path: string): number | "texte" | "illisible" {
  if (raw === null) return "texte";
  const serie = raw === undefined ? undefined : normalizeSerie(raw);
  if (!serie) return "illisible";
  const index = episodeIndex(serie, path);
  return index >= 0 ? index : "texte";
}

// L'épisode voisin (step : +1 le suivant, -1 le précédent), ou undefined
// au-delà du premier ou du dernier.
export function adjacentEpisode(serie: Serie, index: number, step: number): number | undefined {
  const next = index + step;
  return next >= 0 && next < serie.episodes.length ? next : undefined;
}

// L'épisode à ouvrir : celui demandé s'il existe, sinon le premier qui existe ;
// undefined si aucun n'existe.
export function openableEpisode(serie: Serie, wanted: number, missing: Set<number>): number | undefined {
  if (!missing.has(wanted)) return wanted;
  const found = serie.episodes.findIndex((_, i) => !missing.has(i));
  return found >= 0 ? found : undefined;
}

// Le renommage d'un personnage dans d'autres épisodes : seuls ceux où le nom
// change, sauf ceux où il est aussi celui d'une autre fiche (comme pour le
// texte ouvert, on n'y touche pas). Pas de parties protégées : elles ne
// concernent que la liste en tête de pièce, et un épisode n'est jamais une pièce.
export function renameAcross(
  texts: { file: string; text: string }[],
  oldName: string,
  newName: string,
  others: Sheet[],
  apostrophe: string,
): { file: string; count: number; text: string }[] {
  return texts.flatMap(({ file, text }) => {
    const plan = planRename(text, oldName, newName, others, apostrophe);
    return plan.shared || plan.changes.length === 0 ? [] : [{ file, count: plan.changes.length, text: applyRename(text, plan.changes) }];
  });
}
