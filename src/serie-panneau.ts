// Le panneau de la série, à gauche du texte : son titre, sa forme, et la liste
// de ses épisodes, chacun un bouton qui l'ouvre. Ce module ne connaît ni Tauri
// ni CodeMirror : l'app ouvre l'épisode, enregistre le titre, ferme le panneau.

import type { Serie } from "./serie.ts";

export interface SeriesPanelHost {
  open(index: number): void; // demande d'ouvrir l'épisode
  retitle(index: number, title: string): void;
  missing(index: number): boolean; // fichier introuvable
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

export function renderSeriesPanel(root: HTMLElement, serie: Serie, current: number, host: SeriesPanelHost): void {
  const count = serie.episodes.length;
  const forme = serie.forme === "scenario" ? "Scénario" : "Feuilleton";
  const title = el("h2", "", serie.title);
  title.id = "series-title";
  const list = el("ul", "series-list");

  serie.episodes.forEach((episode, index) => {
    const open = el("button", "series-episode");
    open.type = "button";
    // Contenu de la ligne, refait sur place après un renommage.
    const fill = () => {
      open.replaceChildren(el("span", "series-number", String(index + 1)), " ", episode.title || "(sans titre)");
      if (host.missing(index)) open.append(el("small", "error-message", "Erreur : fichier introuvable"));
      // Nom accessible complet : « Épisode 2, sans titre, erreur : fichier introuvable ».
      const parts = [`Épisode ${index + 1}`, episode.title || "sans titre"];
      if (host.missing(index)) parts.push("erreur : fichier introuvable");
      open.setAttribute("aria-label", parts.join(", "));
    };
    fill();
    if (index === current) open.setAttribute("aria-current", "true");
    open.addEventListener("click", () => host.open(index));

    const rename = el("button", "series-rename", "Renommer");
    rename.type = "button";
    rename.setAttribute("aria-label", `Renommer l'épisode ${index + 1}`);
    rename.addEventListener("click", () => {
      const input = el("input", "series-input");
      input.type = "text";
      input.value = episode.title;
      input.setAttribute("aria-label", `Titre de l'épisode ${index + 1}`);
      // Entrée ou la sortie du champ valident, Échap annule. Seule la ligne est
      // refaite, sur place : un clic qui a fait sortir du champ atteint encore
      // son bouton. done : le retrait du champ peut déclencher blur.
      let done = false;
      const finish = (save: boolean) => {
        if (done) return;
        done = true;
        if (save && input.value.trim() !== episode.title) host.retitle(index, input.value.trim());
        fill();
        input.replaceWith(open);
        rename.hidden = false;
      };
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation(); // Échap ne ferme pas le panneau
        finish(event.key === "Enter");
        (event.key === "Enter" ? open : rename).focus();
      });
      input.addEventListener("blur", () => finish(true));
      open.replaceWith(input);
      rename.hidden = true;
      input.focus();
      input.select();
    });

    list.append(el("li", "", open, rename));
  });

  // Flèches haut et bas : d'un épisode à l'autre, sans boucler.
  list.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const buttons = [...list.querySelectorAll<HTMLButtonElement>(".series-episode")];
    const from = buttons.indexOf(event.target as HTMLButtonElement);
    if (from < 0) return;
    event.preventDefault();
    buttons[from + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
  });

  root.replaceChildren(
    el("p", "label", "Série"),
    title,
    el("p", "series-meta", `${forme} · ${count} épisode${count > 1 ? "s" : ""}`),
    list,
  );
}
