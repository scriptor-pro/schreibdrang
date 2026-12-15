// Un scénario traduit en Markdown de Pandoc pour l'EPUB : chaque ligne qui
// s'imprime est placée dans un bloc qui porte un style nommé ; la feuille de
// style epub-scenario.css lui donne la place qu'elle a sur la page d'un
// scénario. Les intitulés de scène deviennent des titres, pour la table des
// matières. Ce qui ne s'imprime pas au PDF ne sort pas non plus ici.

import { classifyLines } from "./fountain.ts";
import type { LineKind } from "./fountain.ts";
import { printedStyles } from "./pagination.ts";
import type { PrintedRun } from "./pagination.ts";
import { escapeInline, escapeLine } from "./pandoc-echappement.ts";

const STYLE_OF: Partial<Record<LineKind, string>> = {
  action: "Action",
  character: "Personnage",
  parenthetical: "Parenthese",
  dialogue: "Dialogue",
  transition: "Transition",
  centered: "Centre",
};

// Les styles nommés ; « Intitule » sert aux titres de scène dans la feuille
// de style.
export const SCREENPLAY_STYLES = ["Intitule", "Action", "Personnage", "Parenthese", "Dialogue", "Transition", "Centre"];

const MARKS: Record<PrintedRun["style"], string> = { "": "", i: "*", b: "**", bi: "***" };

// Les caractères imprimés d'une ligne, sans marque Fountain ni espace au
// début ou à la fin, regroupés en passages de même graisse.
export function printedRuns(text: string, kind: LineKind): PrintedRun[] {
  const styles = printedStyles(text, kind);
  const kept: { character: string; style: PrintedRun["style"] }[] = [];
  for (let at = 0; at < text.length; at += 1) {
    const style = styles[at];
    if (style !== undefined) kept.push({ character: text[at], style });
  }
  while (kept.length > 0 && /\s/.test(kept[0].character)) kept.shift();
  while (kept.length > 0 && /\s/.test(kept[kept.length - 1].character)) kept.pop();
  const runs: PrintedRun[] = [];
  for (const { character, style } of kept) {
    const last = runs[runs.length - 1];
    if (last && last.style === style) last.text += character;
    else runs.push({ text: character, style });
  }
  return runs;
}

function markdownLine(runs: PrintedRun[]): string {
  const line = runs.map((run) => `${MARKS[run.style]}${escapeInline(run.text)}${MARKS[run.style]}`).join("");
  return escapeLine(line);
}

export function screenplayToEpub(text: string): string {
  const lines = text.split("\n");
  const kinds = classifyLines(lines);
  const blocks: { style: string; lines: string[] }[] = [];
  // Le dialogue en cours : ses lignes consécutives forment un seul bloc.
  let dialogue: { style: string; lines: string[] } | undefined;
  lines.forEach((line, index) => {
    const kind = kinds[index];
    if (kind === "scene") {
      dialogue = undefined;
      // Un intitulé s'imprime en capitales, quoi qu'on ait tapé ; son gras
      // vient de la feuille de style.
      const heading = printedRuns(line, kind).map((run) => run.text).join("").toUpperCase();
      blocks.push({ style: "Intitule", lines: [escapeInline(heading)] });
      return;
    }
    const style = STYLE_OF[kind];
    if (!style) {
      dialogue = undefined;
      return;
    }
    const printed = markdownLine(printedRuns(line, kind));
    if (kind === "dialogue" && dialogue) {
      dialogue.lines.push(printed);
      return;
    }
    const block = { style, lines: [printed] };
    blocks.push(block);
    dialogue = kind === "dialogue" ? block : undefined;
  });
  const markdown = blocks.map((block) => {
    if (block.style === "Intitule") return `## ${block.lines[0]}`;
    const separator = block.style === "Dialogue" ? "\\\n" : "\n";
    return `::: {custom-style="${block.style}"}\n${block.lines.join(separator)}\n:::`;
  });
  return markdown.join("\n\n") + "\n";
}
