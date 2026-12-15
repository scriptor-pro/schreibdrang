// Format Final Draft (.fdx) : un XML où le scénario est une suite de
// paragraphes typés. L'export suit ce que le PDF imprime : marques Fountain
// retirées, intitulés en capitales, sections et synopsis laissés de côté.

import { titlePage } from "./cover.ts";
import type { Cover } from "./cover.ts";
import { classifyLines, couldBeCharacter, isSceneHeading } from "./fountain.ts";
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

// Les caractères de contrôle, interdits en XML 1.0, rendraient le fichier illisible.
function escapeXml(text: string): string {
  return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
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

// Import
// ---------------------------------------------------------------------------

export interface FdxParagraph {
  type: string; // valeur de Type, "" si absente
  center: boolean; // Alignment="Center"
  newPage: boolean; // StartsNewPage="Yes"
  dual: boolean; // nom du second interlocuteur d'un DualDialogue
  runs: { text: string; bold: boolean; italic: boolean; underline: boolean }[];
}

// Le texte d'un paragraphe en Fountain : les étoiles et les soulignés collent
// au passage qu'ils entourent ; une étoile tapée est protégée.
function fountainText(runs: FdxParagraph["runs"]): string {
  // Final Draft coupe un passage gras en plusieurs <Text> (révisions, couleurs) : on les recolle.
  const merged: FdxParagraph["runs"] = [];
  for (const run of runs) {
    const last = merged[merged.length - 1];
    if (last && last.bold === run.bold && last.italic === run.italic && last.underline === run.underline) last.text += run.text;
    else merged.push({ ...run });
  }
  return merged
    .map((run) => {
      const text = run.text.replace(/\*/g, "\\*");
      const stars = "*".repeat((run.bold ? 2 : 0) + (run.italic ? 1 : 0));
      const marks = stars + (run.underline ? "_" : "");
      const core = text.trim();
      if (!marks || !core) return text;
      const before = text.slice(0, text.indexOf(core));
      const after = text.slice(before.length + core.length);
      return `${before}${marks}${core}${[...marks].reverse().join("")}${after}`;
    })
    .join("")
    .trim();
}

type Intended = "scene" | "action" | "character" | "parenthetical" | "dialogue" | "transition" | "centered" | "pagebreak" | "blank";

// Un scénario Final Draft en Fountain. Chaque ligne est ensuite relue comme
// Schreibdrang la lira : une ligne qui changerait de nature reçoit la marque
// Fountain qui la force (« ! », « @ », « . », « > »).
export function fdxToFountain(paragraphs: FdxParagraph[]): string {
  const lines: string[] = [];
  const intended: Intended[] = [];
  const push = (line: string, kind: Intended) => {
    lines.push(line);
    intended.push(kind);
  };
  const separate = () => {
    if (lines.length > 0) push("", "blank");
  };
  let speaking = false; // dans un dialogue : nom, parenthèse ou réplique juste avant
  for (const paragraph of paragraphs) {
    const text = fountainText(paragraph.runs);
    if (paragraph.newPage) {
      separate();
      push("===", "pagebreak");
      speaking = false;
    }
    if (text === "") continue;
    const parts = text.split(/\r?\n/).map((part) => part.trim()).filter(Boolean);
    const type = paragraph.type;
    if (speaking && (type === "Dialogue" || type === "Parenthetical")) {
      for (const part of parts) {
        if (type === "Parenthetical") push(part.startsWith("(") ? part : `(${part})`, "parenthetical");
        else push(part, "dialogue");
      }
      continue;
    }
    separate();
    speaking = false;
    if (type === "Scene Heading") {
      const heading = parts.join(" ");
      push(isSceneHeading(heading) ? heading : `.${heading}`, "scene");
    } else if (type === "Character") {
      const name = parts.join(" ");
      push(`${couldBeCharacter(name) ? name : `@${name}`}${paragraph.dual ? " ^" : ""}`, "character");
      speaking = true;
    } else if (type === "Transition") {
      const transition = parts.join(" ");
      push(transition === transition.toUpperCase() && transition.endsWith(":") ? transition : `> ${transition}`, "transition");
    } else if (paragraph.center) {
      for (const part of parts) push(`> ${part} <`, "centered");
    } else {
      for (const part of parts) push(part, "action");
    }
  }
  // Une action qui commence par une marque Fountain, ou qui serait lue
  // autrement (une ligne en capitales suivie d'une autre), est forcée. Une
  // correction change la lecture des lignes suivantes : on relit après chacune.
  const forced = (line: string, want: Intended, kind: LineKind): string | undefined => {
    // Chaque ligne n'est examinée qu'une fois : une action tapée « !Ah » devient « !!Ah » et s'imprime « !Ah ».
    if (want === "action" && (kind !== "action" || /^[!@.>#=~]/.test(line))) return `!${line}`;
    if (want === "character" && kind !== "character" && !line.startsWith("@")) return `@${line}`;
    if (want === "transition" && kind !== "transition" && !line.startsWith(">")) return `> ${line}`;
    if (want === "scene" && kind !== "scene" && !line.startsWith(".")) return `.${line}`;
    return undefined;
  };
  for (let from = 0; ; ) {
    const kinds = classifyLines(lines);
    let index = from;
    while (index < lines.length && forced(lines[index], intended[index], kinds[index]) === undefined) index += 1;
    if (index === lines.length) break;
    lines[index] = forced(lines[index], intended[index], kinds[index])!;
    from = index + 1;
  }
  return lines.length ? `${lines.join("\n")}\n` : "";
}

// Les paragraphes d'un fichier .fdx ; undefined si ce n'est pas un .fdx.
// La page de titre et les réglages de Final Draft sont laissés de côté.
export function readFdx(xml: string): FdxParagraph[] | undefined {
  // Une marque d'ordre des octets en tête empêcherait de lire la déclaration XML.
  const doc = new DOMParser().parseFromString(xml.replace(/^\ufeff/, ""), "application/xml");
  const root = doc.documentElement;
  if (doc.getElementsByTagName("parsererror").length > 0 || root.nodeName !== "FinalDraft") return undefined;
  const content = [...root.children].find((child) => child.nodeName === "Content");
  if (!content) return undefined;
  const out: FdxParagraph[] = [];
  const read = (element: Element, dual: boolean) => {
    const dualDialogue = [...element.children].find((child) => child.nodeName === "DualDialogue");
    if (dualDialogue) {
      let characters = 0;
      for (const inner of dualDialogue.children) {
        if (inner.nodeName !== "Paragraph") continue;
        if (inner.getAttribute("Type") === "Character") characters += 1;
        read(inner, characters === 2 && inner.getAttribute("Type") === "Character");
      }
      return;
    }
    out.push({
      type: element.getAttribute("Type") ?? "",
      center: element.getAttribute("Alignment") === "Center",
      newPage: element.getAttribute("StartsNewPage") === "Yes",
      dual,
      runs: [...element.children]
        .filter((child) => child.nodeName === "Text")
        .map((child) => {
          const style = (child.getAttribute("Style") ?? "").split("+");
          return { text: child.textContent ?? "", bold: style.includes("Bold"), italic: style.includes("Italic"), underline: style.includes("Underline") };
        }),
    });
  };
  for (const child of content.children) if (child.nodeName === "Paragraph") read(child, false);
  return out;
}
