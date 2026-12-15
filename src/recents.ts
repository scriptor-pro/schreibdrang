// Textes récents, du plus récent au plus ancien, conservés dans le stockage
// local. Ce module n'accède à la page que dans loadRecents et saveRecents.

import type { Forme } from "./serie";

// Formats de texte disponibles dans le prototype.
export type Format = "roman" | "nouvelle" | "vanilla" | "scenario" | "theatre";

export const FORMATS: Format[] = ["roman", "nouvelle", "vanilla", "scenario", "theatre"];

export interface Recent {
  path: string;
  // Date de la dernière ouverture ou du dernier enregistrement, au format ISO.
  date: string;
  // Le fichier lui-même ne dit pas son format : il est retenu ici.
  format: Format;
  // Entrée de série : path est alors celui de serie.json, format celui des épisodes.
  serie?: Forme;
  title?: string;
}

export const MAX_RECENTS = 5;

const KEY = "schreibdrang.recents";

export function addRecent(list: Recent[], path: string, format: Format, now: Date, serie?: { forme: Forme; title: string }): Recent[] {
  const entry: Recent = { path, date: now.toISOString(), format };
  if (serie) {
    entry.serie = serie.forme;
    entry.title = serie.title;
  }
  return [entry, ...removeRecent(list, path)].slice(0, MAX_RECENTS);
}

// Format retenu pour un texte. Un texte inconnu est un scénario si son nom se
// termine par « .fountain », un roman sinon.
export function formatOf(list: Recent[], path: string): Format {
  const known = list.find((recent) => recent.path === path)?.format;
  return known ?? (/\.fountain$/i.test(path) ? "scenario" : "roman");
}

export function removeRecent(list: Recent[], path: string): Recent[] {
  return list.filter((recent) => recent.path !== path);
}

// Des données illisibles donnent une liste vide ; une entrée invalide est écartée.
export function normalizeRecents(raw: unknown): Recent[] {
  if (!Array.isArray(raw)) return [];
  const list: Recent[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const { path, date, format, serie, title } = entry as Record<string, unknown>;
    if (typeof path !== "string" || !path || typeof date !== "string" || Number.isNaN(Date.parse(date))) continue;
    const recent: Recent = { path, date, format: FORMATS.includes(format as Format) ? (format as Format) : "roman" };
    if (serie === "scenario" || serie === "feuilleton") {
      recent.serie = serie;
      if (typeof title === "string" && title) recent.title = title;
    }
    list.push(recent);
  }
  return list.slice(0, MAX_RECENTS);
}

export function loadRecents(): Recent[] {
  try {
    return normalizeRecents(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return [];
  }
}

export function saveRecents(list: Recent[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Stockage plein ou indisponible : la liste reste valable pour la session.
  }
}
