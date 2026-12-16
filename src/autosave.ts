// L'enregistrement automatique, sans effet de bord : ce qu'il faut faire à
// chaque passage, la copie de secours d'un texte sans fichier et ses messages.
// app.ts s'occupe de la minuterie, des fichiers et de l'affichage.

import { clock } from "./dates.ts";
import { FORMATS, FORMAT_NAMES, type Format } from "./recents.ts";
import { DEFAULT_TARGET } from "./templates.ts";

export const AUTOSAVE_INTERVAL = 5 * 60 * 1000;

export interface AutosaveState {
  hasText: boolean;
  dirty: boolean;
  hasPath: boolean;
  // Une boîte de dialogue ouverte ou un export en cours : on passe son tour.
  busy: boolean;
  // Le fichier a été modifié par un autre logiciel depuis sa lecture.
  suspended: boolean;
}

export function autosaveDecision(state: AutosaveState): "rien" | "fichier" | "secours" | "suspendu" {
  if (!state.hasText || !state.dirty || state.busy) return "rien";
  if (!state.hasPath) return "secours";
  return state.suspended ? "suspendu" : "fichier";
}

export interface Recovery {
  version: 1;
  format: Format;
  text: string;
  model: string;
  target: number;
  importName: string | null;
  savedAt: number;
}

export function serializeRecovery(recovery: Recovery): string {
  return JSON.stringify(recovery, null, 2) + "\n";
}

// Une copie abîmée ou d'une autre version n'est pas lue : app.ts la laisse en
// place et le signale.
export function parseRecovery(raw: string): Recovery | undefined {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (typeof data !== "object" || data === null) return undefined;
  const r = data as Record<string, unknown>;
  if (r.version !== 1 || !FORMATS.includes(r.format as Format)) return undefined;
  if (typeof r.text !== "string" || typeof r.savedAt !== "number" || !Number.isFinite(r.savedAt)) return undefined;
  return {
    version: 1,
    format: r.format as Format,
    text: r.text,
    model: typeof r.model === "string" ? r.model : "",
    target: typeof r.target === "number" && Number.isFinite(r.target) ? r.target : DEFAULT_TARGET,
    importName: typeof r.importName === "string" ? r.importName : null,
    savedAt: r.savedAt,
  };
}

const EXCERPT_LENGTH = 60;

// Les premiers mots du texte, pour le reconnaître : sans marques de titre,
// coupés à un mot entier.
export function recoveryExcerpt(text: string): string {
  const flat = text
    .split("\n")
    .map((line) => line.replace(/^#{1,6}\s+/, "").trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ");
  if (flat.length <= EXCERPT_LENGTH) return flat;
  const cut = flat.lastIndexOf(" ", EXCERPT_LENGTH);
  return `${flat.slice(0, cut > 0 ? cut : EXCERPT_LENGTH)}…`;
}

const numbers = new Intl.NumberFormat("fr-FR");
const month = new Intl.DateTimeFormat("fr-FR", { month: "long" });

// « 16 décembre à 17 h 42 » ; le premier du mois s'écrit « 1er ».
export function recoveryDate(savedAt: number): string {
  const date = new Date(savedAt);
  const day = date.getDate() === 1 ? "1er" : String(date.getDate());
  return `${day} ${month.format(date)} à ${clock(date)}`;
}

export function recoveryMessage(recovery: Recovery): string {
  const words = recovery.text.match(/\S+/g)?.length ?? 0;
  return `Un texte non enregistré a été retrouvé : ${FORMAT_NAMES[recovery.format]}, ${numbers.format(words)} mots, copié le ${recoveryDate(recovery.savedAt)}.`;
}
