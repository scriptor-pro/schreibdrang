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
    const open = el("button", "series-episode", el("span", "series-number", String(index + 1)), " ", episode.title || "(sans titre)");
    open.type = "button";
    if (host.missing(index)) open.append(el("small", "", "fichier introuvable"));
    // Nom accessible complet : « Épisode 2, sans titre, fichier introuvable ».
    const parts = [`Épisode ${index + 1}`, episode.title || "sans titre"];
    if (host.missing(index)) parts.push("fichier introuvable");
    open.setAttribute("aria-label", parts.join(", "));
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
      // Entrée ou la sortie du champ valident, Échap annule ; le panneau est
      // redessiné une seule fois (le retrait du champ peut déclencher blur).
      let done = false;
      const finish = (save: boolean) => {
        done = true;
        if (save && input.value.trim() !== episode.title) host.retitle(index, input.value.trim());
        renderSeriesPanel(root, serie, current, host);
      };
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation(); // Échap ne ferme pas le panneau
        finish(event.key === "Enter");
        root.querySelectorAll<HTMLButtonElement>(event.key === "Enter" ? ".series-episode" : ".series-rename")[index]?.focus();
      });
      input.addEventListener("blur", (event) => {
        if (done) return;
        // Le focus partait vers un autre élément du panneau : il le retrouve, redessiné.
        const target = event.relatedTarget as HTMLElement | null;
        const row = target && root.contains(target) ? [...list.children].indexOf(target.closest("li")!) : -1;
        const kind = target?.classList.contains("series-rename") ? ".series-rename" : ".series-episode";
        finish(true);
        if (row >= 0) root.querySelectorAll<HTMLElement>("li")[row]?.querySelector<HTMLElement>(kind)?.focus();
      });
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
