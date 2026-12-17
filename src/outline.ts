// Découpage d'un texte au format roman en chapitres (« # ») et en scènes
// (« ## »), pour le cork board, et opération inverse. Tout le texte est
// conservé : ce qui ne fait partie d'aucune scène est rattaché au document
// (avant le premier chapitre) ou au chapitre (avant sa première scène).

export interface Scene {
  heading: string;
  body: string;
}

export interface Chapter {
  heading: string;
  // Texte placé entre le titre du chapitre et sa première scène.
  intro: string;
  scenes: Scene[];
}

export interface Outline {
  // Texte placé avant le premier chapitre.
  preamble: string;
  chapters: Chapter[];
}

export function parseDocument(text: string): Outline {
  const outline: Outline = { preamble: "", chapters: [] };
  let chapter: Chapter | undefined;
  let scene: Scene | undefined;
  const lines: string[] = [];

  // Range les lignes accumulées là où elles se trouvaient : dans la scène en
  // cours, sinon en tête du chapitre en cours, sinon en tête du document.
  const flush = () => {
    const block = lines.join("\n").trim();
    lines.length = 0;
    if (scene) scene.body = block;
    else if (chapter) chapter.intro = block;
    else outline.preamble = block;
  };

  for (const line of text.split("\n")) {
    if (line.startsWith("# ")) {
      flush();
      scene = undefined;
      chapter = { heading: line, intro: "", scenes: [] };
      outline.chapters.push(chapter);
    } else if (line.startsWith("## ")) {
      flush();
      // Une scène avant le premier chapitre ouvre une colonne sans titre.
      if (!chapter) outline.chapters.push((chapter = { heading: "", intro: "", scenes: [] }));
      scene = { heading: line, body: "" };
      chapter.scenes.push(scene);
    } else {
      lines.push(line);
    }
  }
  flush();
  return outline;
}

// Découpe une nouvelle : elle n'a pas de chapitres, seulement des scènes. Une
// scène commence par un titre, de niveau 1 ou 2 ; elles forment une seule
// colonne, sans titre.
export function parseNovella(text: string): Outline {
  const outline: Outline = { preamble: "", chapters: [] };
  let scene: Scene | undefined;
  const lines: string[] = [];

  const flush = () => {
    const block = lines.join("\n").trim();
    lines.length = 0;
    if (scene) scene.body = block;
    else outline.preamble = block;
  };

  for (const line of text.split("\n")) {
    if (line.startsWith("# ") || line.startsWith("## ")) {
      flush();
      scene = { heading: line, body: "" };
      if (!outline.chapters.length) outline.chapters.push({ heading: "", intro: "", scenes: [] });
      outline.chapters[0].scenes.push(scene);
    } else {
      lines.push(line);
    }
  }
  flush();
  return outline;
}

export function serializeDocument(outline: Outline): string {
  const parts: string[] = [];
  if (outline.preamble) parts.push(outline.preamble);
  for (const chapter of outline.chapters) {
    // Un scénario sans section n'a qu'une colonne, sans titre.
    if (chapter.heading) parts.push(chapter.heading);
    if (chapter.intro) parts.push(chapter.intro);
    for (const scene of chapter.scenes) {
      parts.push(scene.heading);
      if (scene.body) parts.push(scene.body);
    }
  }
  return parts.length ? parts.join("\n\n") + "\n" : "";
}

// Titre à insérer pour un nouveau chapitre (niveau 1) ou une nouvelle scène
// (niveau 2) : après la ligne du curseur, pour ne pas la couper. Le chapitre
// prend le numéro qui suit ceux qui le précèdent ; title délimite le titre
// proposé, à sélectionner pour qu'il soit remplacé dès la frappe.
export function newHeading(text: string, pos: number, level: 1 | 2): { at: number; insert: string; title: [number, number] } {
  const end = text.indexOf("\n", pos);
  const at = end === -1 ? text.length : end;
  const name = level === 1 ? `Chapitre ${(text.slice(0, at).match(/^# /gm)?.length ?? 0) + 1}` : "Nouvelle scène";
  const prefix = (at > 0 ? "\n\n" : "") + "#".repeat(level) + " ";
  const start = at + prefix.length;
  return { at, insert: prefix + name + (end === -1 ? "\n\n" : ""), title: [start, start + name.length] };
}
