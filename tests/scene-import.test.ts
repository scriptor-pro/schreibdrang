import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyLines } from "../src/fountain.ts";
import { parseDocument } from "../src/outline.ts";
import { sceneFromMarkdown, sceneInsertion } from "../src/scene-import.ts";

test("le premier titre du .md devient le titre de la scène, les autres perdent leurs #", () => {
  const scene = sceneFromMarkdown("\n# La gare\n\nElle attend.\n\n## Plus tard\n\nLe train.\n", "gare.md", "roman");
  assert.equal(scene, "## La gare\n\nElle attend.\n\nPlus tard\n\nLe train.");
});

test("sans titre en tête, le nom du fichier sert de titre", () => {
  assert.equal(sceneFromMarkdown("Elle attend.", "La gare.md", "theatre"), "## La gare\n\nElle attend.");
});

test("en scénario, un intitulé à compléter et tout le texte en action", () => {
  const scene = sceneFromMarkdown("# La gare\n\nÉLISE\nattend le train.\n\n> au loin\n", "gare.md", "scenario");
  assert.equal(scene, "INT. LA GARE\n\n!ÉLISE\nattend le train.\n\n!> au loin");
  const kinds = classifyLines(scene.split("\n")).filter((kind) => kind !== "blank");
  assert.deepEqual(kinds, ["scene", "action", "action", "action"]);
});

test("la scène s'insère après la scène du curseur, dans le même chapitre", () => {
  const text = "# Un\n\n## A\n\nTexte A.\n\n## B\n\nTexte B.\n";
  const change = sceneInsertion(text, text.indexOf("Texte A"), "## Neuve\n\nNeuf.", "roman");
  const result = text.slice(0, change.from) + change.insert + text.slice(change.from);
  assert.deepEqual(
    parseDocument(result).chapters[0].scenes.map((scene) => scene.heading),
    ["## A", "## Neuve", "## B"],
  );
});

test("après la dernière scène, la scène s'ajoute à la fin, séparée par une ligne vide", () => {
  const change = sceneInsertion("## A\n\nTexte A.", 3, "## Neuve", "nouvelle");
  assert.deepEqual(change, { from: 14, insert: "\n\n## Neuve\n" });
});

test("en scénario, la scène s'insère avant l'intitulé suivant", () => {
  const text = "INT. CUISINE - JOUR\n\nAction.\n\nEXT. RUE - NUIT\n\nAutre.\n";
  const change = sceneInsertion(text, 0, "INT. GARE", "scenario");
  assert.deepEqual(change, { from: text.indexOf("EXT."), insert: "INT. GARE\n\n" });
});
