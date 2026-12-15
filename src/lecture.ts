// Temps de lecture d'un texte en prose, à 230 mots par minute (lecture
// silencieuse d'un adulte, ordre de grandeur courant).
const WORDS_PER_MINUTE = 230;

export function readingTime(words: number): string {
  if (words === 0) return "";
  const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  if (minutes < 60) return `environ ${minutes} min de lecture`;
  const rest = minutes % 60;
  return `environ ${Math.floor(minutes / 60)} h${rest ? ` ${String(rest).padStart(2, "0")}` : ""} de lecture`;
}
