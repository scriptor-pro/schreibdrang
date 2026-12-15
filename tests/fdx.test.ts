import assert from "node:assert/strict";
import { test } from "node:test";
import { fdxToFountain, screenplayToFdx } from "../src/fdx.ts";
import type { FdxParagraph } from "../src/fdx.ts";
import { classifyLines } from "../src/fountain.ts";

// Les paragraphes du contenu, dans l'ordre : type et texte brut du XML.
function paragraphs(fdx: string): { type: string; xml: string }[] {
  const content = fdx.split("<TitlePage>")[0];
  return [...content.matchAll(/<Paragraph Type="([^"]+)"[^>]*>(.*?)<\/Paragraph>/g)].map((m) => ({ type: m[1], xml: m[2] }));
}

const elise = {
  name: "Élise Martin",
  email: "elise@example.org",
  phone: "01 02 03 04 05",
  agentFirstName: "",
  agentLastName: "",
  agency: "",
  agencyEmail: "",
  agencyPhone: "",
};

test("fdx : un texte vide donne un contenu vide, sans page de titre", () => {
  const fdx = screenplayToFdx("");
  assert.match(fdx, /^<\?xml version="1.0" encoding="UTF-8" standalone="no" \?>\n<FinalDraft DocumentType="Script" Template="No" Version="5">/);
  assert.match(fdx, /<Content>/);
  assert.match(fdx, /<\/Content>/);
  assert.doesNotMatch(fdx, /<Paragraph/);
  assert.doesNotMatch(fdx, /<TitlePage>/);
});

test("fdx : chaque nature de ligne dans son type, caractères réservés échappés", () => {
  const fdx = screenplayToFdx('int. gare - jour\n\nMARGOT\n(bas)\nRock & <Roll> "oui"\n\n> CUT TO:');
  assert.deepEqual(paragraphs(fdx), [
    { type: "Scene Heading", xml: "<Text>INT. GARE - JOUR</Text>" },
    { type: "Character", xml: "<Text>MARGOT</Text>" },
    { type: "Parenthetical", xml: "<Text>(bas)</Text>" },
    { type: "Dialogue", xml: "<Text>Rock &amp; &lt;Roll&gt; &quot;oui&quot;</Text>" },
    { type: "Transition", xml: "<Text>CUT TO:</Text>" },
  ]);
});

test("fdx : gras et italique", () => {
  const [p] = paragraphs(screenplayToFdx("Il **court** *vite*."));
  assert.equal(p.xml, '<Text>Il </Text><Text Style="Bold">court</Text><Text> </Text><Text Style="Italic">vite</Text><Text>.</Text>');
});

test("fdx : ligne centrée", () => {
  const fdx = screenplayToFdx("> FIN <");
  assert.match(fdx, /<Paragraph Type="Action" Alignment="Center"><Text>FIN<\/Text><\/Paragraph>/);
});

test("fdx : sections et synopsis ne sont pas exportés", () => {
  assert.deepEqual(paragraphs(screenplayToFdx("# Acte un\n\n= résumé\n\nINT. A - JOUR")), [
    { type: "Scene Heading", xml: "<Text>INT. A - JOUR</Text>" },
  ]);
});

test("fdx : saut de page", () => {
  const fdx = screenplayToFdx("Action un.\n\n===\n\nAction deux.");
  assert.match(fdx, /<Paragraph Type="Action"><Text>Action un.<\/Text>/);
  assert.match(fdx, /<Paragraph Type="Action" StartsNewPage="Yes"><Text>Action deux.<\/Text>/);
});

test("fdx : page de titre tirée de la couverture", () => {
  const fdx = screenplayToFdx("INT. A - JOUR", { title: "La Consigne", source: "", authors: [elise] });
  const title = fdx.split("<TitlePage>")[1];
  assert.match(title, /<Paragraph Alignment="Center"><Text>La Consigne<\/Text><\/Paragraph>/);
  assert.match(title, /<Paragraph Alignment="Center"><Text>Élise Martin<\/Text><\/Paragraph>/);
  assert.match(title, /<Paragraph Alignment="Left"><Text>elise@example.org<\/Text><\/Paragraph>/);
});

// Un paragraphe d'essai : du texte sans style.
const para = (type: string, text: string, extra: Partial<FdxParagraph> = {}): FdxParagraph => ({
  type,
  center: false,
  newPage: false,
  dual: false,
  runs: [{ text, bold: false, italic: false, underline: false }],
  ...extra,
});

// Lecture réservée aux tests : les paragraphes que screenplayToFdx écrit.
function readOwnFdx(fdx: string): FdxParagraph[] {
  const unescape = (t: string) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  return [...fdx.split("<TitlePage>")[0].matchAll(/<Paragraph ([^>]*)>(.*?)<\/Paragraph>/g)].map((m) => ({
    type: /Type="([^"]*)"/.exec(m[1])?.[1] ?? "",
    center: m[1].includes('Alignment="Center"'),
    newPage: m[1].includes('StartsNewPage="Yes"'),
    dual: false,
    runs: [...m[2].matchAll(/<Text(?: Style="([^"]*)")?>(.*?)<\/Text>/g)].map((t) => ({
      text: unescape(t[2]),
      bold: (t[1] ?? "").includes("Bold"),
      italic: (t[1] ?? "").includes("Italic"),
      underline: false,
    })),
  }));
}

test("fdx : l'aller-retour garde la nature de chaque ligne", () => {
  const source = [
    "INT. GARE - JOUR",
    "",
    "Margot ouvre le casier **112**, *lentement*.",
    "",
    "MARGOT",
    "(bas)",
    "Rock & <Roll>.",
    "Encore.",
    "",
    "CUT TO:",
    "",
    "> FIN <",
  ].join("\n");
  const kinds = (text: string) => classifyLines(text.split("\n")).filter((kind) => kind !== "blank");
  const back = fdxToFountain(readOwnFdx(screenplayToFdx(source)));
  assert.deepEqual(kinds(back), kinds(source));
  assert.match(back, /\*\*112\*\*, \*lentement\*\./);
  assert.match(back, /Rock & <Roll>\./);
});

test("fdx : les lignes ambiguës sont forcées", () => {
  assert.equal(fdxToFountain([para("Action", "SOUDAIN\nUn cri.")]), "!SOUDAIN\nUn cri.\n");
  assert.equal(fdxToFountain([para("Action", "INT. bizarre, en pleine phrase.")]), "!INT. bizarre, en pleine phrase.\n");
  assert.equal(fdxToFountain([para("Scene Heading", "DANS LA GARE")]), ".DANS LA GARE\n");
  assert.equal(fdxToFountain([para("Character", "Margot"), para("Dialogue", "Oui.")]), "@Margot\nOui.\n");
  assert.equal(fdxToFountain([para("Transition", "Noir")]), "> Noir\n");
  assert.equal(fdxToFountain([para("Action", "!Ah"), para("Action", "*étoile*")]), "!!Ah\n\n\\*étoile\\*\n");
});

test("fdx : types inconnus, saut de page, dialogue simultané, styles", () => {
  assert.equal(fdxToFountain([para("Shot", "Gros plan."), para("", "Rien.")]), "Gros plan.\n\nRien.\n");
  assert.equal(fdxToFountain([para("Action", "Un."), para("Action", "Deux.", { newPage: true })]), "Un.\n\n===\n\nDeux.\n");
  assert.match(
    fdxToFountain([para("Character", "KARIM"), para("Dialogue", "Non."), para("Character", "MARGOT", { dual: true }), para("Dialogue", "Si.")]),
    /^MARGOT \^$/m,
  );
  const styled: FdxParagraph = {
    ...para("Action", ""),
    runs: [
      { text: "Il ", bold: false, italic: false, underline: false },
      { text: "court", bold: false, italic: false, underline: true },
      { text: " ", bold: false, italic: false, underline: false },
      { text: "vite", bold: true, italic: true, underline: false },
    ],
  };
  assert.equal(fdxToFountain([styled]), "Il _court_ ***vite***\n");
  assert.equal(fdxToFountain([]), "");
});

test("fdx : deux passages voisins de même style n'en font qu'un", () => {
  const run = (text: string, bold: boolean, italic = false) => ({ text, bold, italic, underline: false });
  assert.equal(fdxToFountain([{ ...para("Action", ""), runs: [run("Bon", true), run("jour", true), run(" toi.", false)] }]), "**Bonjour** toi.\n");
});

test("fdx : les caractères interdits en XML ne sont pas exportés", () => {
  const fdx = screenplayToFdx("Un\u0001 saut\u000c ici.");
  assert.match(fdx, /<Text>Un saut ici.<\/Text>/);
});
