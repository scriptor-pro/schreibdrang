// Ce que l'écran d'accueil affiche sans l'éditeur : la liste des textes
// récents. main.ts s'en sert au lancement, app.ts à chaque retour à l'accueil.

import { FORMAT_NAMES, type Recent } from "./recents";

export { FORMAT_NAMES };

export const recentsList = document.querySelector<HTMLUListElement>("#recents")!;
const recentsEmpty = document.querySelector<HTMLParagraphElement>("#recents-empty")!;
const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" });

// Nom affiché d'un récent, et les dossiers au-dessus de lui.
export function recentName(recent: Recent): { title: string; parts: string[] } {
  const parts = recent.path.split(/[\\/]/);
  const file = parts.pop() ?? recent.path;
  const group = recent.serie || recent.projet;
  const groupDir = group ? parts.pop() : undefined; // on montre le parent du dossier de la série ou du projet
  return { title: group ? (recent.title ?? groupDir ?? file) : file, parts };
}

// Chaque ligne porte le chemin de son fichier : c'est app.ts qui l'ouvre.
export function renderRecents(recents: Recent[]) {
  recentsList.replaceChildren(
    // L'accueil reste court : le menu Fichier montre toute la liste.
    ...recents.slice(0, 5).map((recent) => {
      const { title, parts } = recentName(recent);
      const name = document.createElement("strong");
      name.textContent = title;
      const folder = document.createElement("small");
      const kind = recent.serie ? `Série ${recent.serie === "scenario" ? "scénario" : "feuilleton"}` : recent.projet ? `Projet, format ${FORMAT_NAMES[recent.format]}` : `Format ${FORMAT_NAMES[recent.format]}`;
      folder.textContent = `${kind}, ${parts.join("/") || "/"}`;
      const time = document.createElement("time");
      time.dateTime = recent.date;
      time.textContent = dateFormat.format(new Date(recent.date));
      const button = document.createElement("button");
      button.type = "button";
      button.className = "recent";
      button.dataset.path = recent.path;
      button.append(name, " ", time, " ", folder);
      const item = document.createElement("li");
      item.append(button);
      return item;
    }),
  );
  recentsEmpty.hidden = recents.length > 0;
}
