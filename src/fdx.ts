// Format Final Draft (.fdx) : un XML où le scénario est une suite de
// paragraphes typés. L'export suit ce que le PDF imprime : marques Fountain
// retirées, intitulés en capitales, sections et synopsis laissés de côté.

import { titlePage } from "./cover.ts";
import type { Cover } from "./cover.ts";
import { classifyLines } from "./fountain.ts";
import type { LineKind } from "./fountain.ts";
import type { PrintedRun } from "./pagination.ts";
import { printedRuns } from "./scenario-pandoc.ts";

const TYPE_OF: Partial<Record<LineKind, string>> = {
  scene: "Scene Heading",
  action: "Action",
  character: "Character",
  parenthetical: "Parenthetical",
  dialogue: "Dialogue",
  transition: "Transition",
  centered: "Action",
};

const STYLE_OF: Record<PrintedRun["style"], string> = { "": "", b: "Bold", i: "Italic", bi: "Bold+Italic" };

function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function textElement(text: string, style = ""): string {
  return `<Text${style ? ` Style="${style}"` : ""}>${escapeXml(text)}</Text>`;
}

// shortcut: une ligne Fountain = un paragraphe, même pour des lignes d'action consécutives ; à revoir sur un .fdx réel de Final Draft.
export function screenplayToFdx(text: string, cover?: Cover): string {
  const lines = text.split("\n");
  const kinds = classifyLines(lines);
  const paragraphs: string[] = [];
  let newPage = false;
  lines.forEach((line, index) => {
    const kind = kinds[index];
    if (kind === "pagebreak") {
      newPage = true;
      return;
    }
    const type = TYPE_OF[kind];
    if (!type) return;
    let runs = printedRuns(line, kind);
    // L'allure d'un intitulé (gras ou non) est réglée par Final Draft : seul son texte, en capitales, est écrit.
    if (kind === "scene") runs = [{ text: runs.map((run) => run.text).join("").toUpperCase(), style: "" }];
    const attributes = `Type="${type}"${kind === "centered" ? ' Alignment="Center"' : ""}${newPage ? ' StartsNewPage="Yes"' : ""}`;
    newPage = false;
    paragraphs.push(`    <Paragraph ${attributes}>${runs.map((run) => textElement(run.text, STYLE_OF[run.style])).join("")}</Paragraph>`);
  });
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>',
    '<FinalDraft DocumentType="Script" Template="No" Version="5">',
    "  <Content>",
    ...paragraphs,
    "  </Content>",
    ...(cover ? fdxTitlePage(cover) : []),
    "</FinalDraft>",
    "",
  ].join("\n");
}

// La page de titre : les lignes de la page de titre Fountain de la
// couverture, centrées ; les coordonnées, alignées à gauche, plus bas.
function fdxTitlePage(cover: Cover): string[] {
  const paragraph = (alignment: string, text: string) =>
    `      <Paragraph Alignment="${alignment}">${text ? textElement(text) : ""}</Paragraph>`;
  const out: string[] = [];
  for (const line of titlePage(cover).split("\n")) {
    if (line.startsWith("    ")) out.push(paragraph("Left", line.trim()));
    else if (line.startsWith("Contact:")) out.push(paragraph("Left", ""));
    else if (line.includes(":")) out.push(paragraph("Center", line.slice(line.indexOf(":") + 1).trim()));
  }
  return ["  <TitlePage>", "    <Content>", ...out, "    </Content>", "  </TitlePage>"];
}
