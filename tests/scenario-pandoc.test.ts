import assert from "node:assert/strict";
import { test } from "node:test";
import { SCREENPLAY_STYLES, screenplayToEpub } from "../src/scenario-pandoc.ts";

const block = (style: string, text: string) => `::: {custom-style="${style}"}\n${text}\n:::`;

test("scénario : chaque nature de ligne dans son style", () => {
  const text = "INT. CUISINE - NUIT\n\nÉlise entre.\n\nÉLISE (V.O.)\n(bas)\nTu es là ?\nRéponds.\n\n> FONDU AU NOIR.\n\n> FIN <\n";
  assert.equal(
    screenplayToEpub(text),
    [
      "## INT. CUISINE - NUIT",
      block("Action", "Élise entre."),
      block("Personnage", "ÉLISE (V.O.)"),
      block("Parenthese", "(bas)"),
      block("Dialogue", "Tu es là ?\\\nRéponds."),
      block("Transition", "FONDU AU NOIR."),
      block("Centre", "FIN"),
    ].join("\n\n") + "\n",
  );
});

test("scénario : intitulé en capitales, même tapé en minuscules", () => {
  assert.equal(screenplayToEpub(".flashback\n"), "## FLASHBACK\n");
});

test("scénario : ni page de titre, ni sections, ni synopsis, ni sauts de page", () => {
  const text = "Title: Essai\nAuthor: Moi\n\n# Acte un\n\n= Le résumé\n\n===\n\nINT. GARE - JOUR\n";
  assert.equal(screenplayToEpub(text), "## INT. GARE - JOUR\n");
});

test("scénario : gras et italique gardés, marques retirées", () => {
  assert.ok(screenplayToEpub("INT. GARE - JOUR\n\nElle *hésite*, puis **court**.\n").includes(block("Action", "Elle *hésite*, puis **court**.")));
  assert.ok(screenplayToEpub("INT. GARE - JOUR\n\nUn \\*astérisque.\n").includes(block("Action", "Un \\*astérisque.")));
});

test("scénario : caractères du Markdown et du HTML restent du texte", () => {
  const epub = screenplayToEpub("INT. GARE - JOUR\n\n[note] _a_ <i>x</i> `c` #3 & 1ᵉʳ\n");
  assert.ok(epub.includes("\\[note\\] \\_a\\_ \\<i\\>x\\</i\\> \\`c\\` \\#3 \\& 1ᵉʳ"));
  assert.ok(!epub.includes("<i>"));
});

test("scénario : une action qui commence comme une liste reste du texte", () => {
  assert.ok(screenplayToEpub("INT. GARE - JOUR\n\n- Non. 2. Oui.\n").includes(block("Action", "\\- Non. 2. Oui.")));
});

test("scénario : dialogue simultané rendu à la suite", () => {
  assert.equal(
    screenplayToEpub("ÉLISE\nOui.\n\nMARC ^\nNon.\n"),
    [block("Personnage", "ÉLISE"), block("Dialogue", "Oui."), block("Personnage", "MARC"), block("Dialogue", "Non.")].join("\n\n") + "\n",
  );
});

test("scénario : les styles nommés", () => {
  assert.deepEqual(SCREENPLAY_STYLES, ["Intitule", "Action", "Personnage", "Parenthese", "Dialogue", "Transition", "Centre"]);
});
