// Fichier > Importer une scène : un fichier .md devient une scène, insérée
// après la scène où se trouve le curseur. Tous les formats sauf page blanche.

import { classifyLines, couldBeCharacter, isSceneHeading } from "./fountain.ts";
import type { Format } from "./recents.ts";

const HEADING = /^#{1,6}[ \t]+(.*)$/;
// Début d'une scène, d'un chapitre ou d'un acte : la scène en cours s'arrête là.
const BOUNDARY = /^#{1,2}[ \t]/;

// Le titre de la scène : le premier titre du .md s'il ouvre le fichier, sinon
// le nom du fichier sans « .md ». Les autres titres du .md perdent leurs « # »,
// sinon ils ouvriraient de nouveaux chapitres ou de nouvelles scènes.
function split(markdown: string, fileName: string): { title: string; body: string[] } {
  const lines = markdown.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
  const first = lines.findIndex((line) => line.trim() !== "");
  const match = first >= 0 ? HEADING.exec(lines[first].trim()) : null;
  const title = match?.[1].trim() || fileName.replace(/\.md$/i, "");
  if (match) lines.splice(first, 1);
  const body = lines.map((line) => line.replace(HEADING, "$1"));
  return { title, body };
}

// Le texte de la scène, sans saut de ligne final.
export function sceneFromMarkdown(markdown: string, fileName: string, format: Format): string {
  const { title, body } = split(markdown, fileName);
  if (format !== "scenario") return `## ${title}\n\n${body.join("\n").trim()}`.trim();
  // En scénario, tout le texte est de l'action : « ! » force une ligne que
  // Fountain lirait autrement (nom de personnage, intitulé, transition…).
  const action = body.map((line) => {
    const text = line.trim();
    return /^[>=.@~!#[]/.test(text) || couldBeCharacter(text) || isSceneHeading(text) ? `!${line}` : line;
  });
  return `INT. ${title.toUpperCase()}\n\n${action.join("\n").trim()}`.trim();
}

// Où insérer la scène : au début de la scène, du chapitre ou de l'acte qui
// suit la ligne du curseur, sinon à la fin du texte. Une ligne vide la sépare
// de ce qui l'entoure.
export function sceneInsertion(text: string, cursor: number, scene: string, format: Format): { from: number; insert: string } {
  const lines = text.split("\n");
  const kinds = format === "scenario" ? classifyLines(lines) : [];
  const starts = (index: number) => (format === "scenario" ? kinds[index] === "scene" || kinds[index] === "section" : BOUNDARY.test(lines[index]));
  const cursorLine = text.slice(0, cursor).split("\n").length - 1;
  let offset = 0;
  for (let index = 0; index < lines.length; index += 1) {
    if (index > cursorLine && starts(index)) return { from: offset, insert: `${scene}\n\n` };
    offset += lines[index].length + 1;
  }
  const before = text === "" ? "" : text.endsWith("\n\n") ? "" : text.endsWith("\n") ? "\n" : "\n\n";
  return { from: text.length, insert: `${before}${scene}\n` };
}
