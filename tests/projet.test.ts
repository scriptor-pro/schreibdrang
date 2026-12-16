import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeProjet, projectFolderName, projectOpening, projectTextName, serializeProjet } from "../src/projet.ts";
import { folderName } from "../src/serie.ts";

const complet = {
  version: 1,
  title: "Meurtre",
  format: "scenario",
  text: "meurtre.fountain",
  model: "trois-actes",
  target: 110,
  setup: { spacing: 2, top: 3, bottom: 3, left: 2, right: 2 },
  theatreExport: { layout: "edition", page: "a5" },
  dictionary: ["Zorg"],
  ignored: ["k1"],
};

test("normalizeProjet lit un projet complet", () => {
  assert.deepEqual(normalizeProjet(JSON.stringify(complet)), { ...complet, extra: {} });
});

test("normalizeProjet garde les champs inconnus", () => {
  const p = normalizeProjet('{"version":1,"format":"roman","text":"a.md","objectifs":{"mots":500}}')!;
  assert.deepEqual(p.extra, { objectifs: { mots: 500 } });
  assert.deepEqual(JSON.parse(serializeProjet(p)).objectifs, { mots: 500 });
  assert.equal(JSON.parse(serializeProjet(p)).text, "a.md");
});

test("normalizeProjet complète les champs manquants", () => {
  const p = normalizeProjet('{"version":1,"format":"theatre","text":"p.md"}')!;
  assert.equal(p.title, "");
  assert.equal(p.model, "");
  assert.equal(p.target, 0);
  assert.equal(p.setup, null);
  assert.equal(p.theatreExport, null);
  assert.deepEqual(p.dictionary, []);
  assert.deepEqual(p.ignored, []);
});

test("normalizeProjet refuse un fichier invalide", () => {
  const base = { version: 1, format: "roman", text: "a.md" };
  assert.equal(normalizeProjet("{"), undefined);
  assert.equal(normalizeProjet(JSON.stringify({ ...base, version: 2 })), undefined);
  assert.equal(normalizeProjet(JSON.stringify({ ...base, format: "poeme" })), undefined);
  for (const text of ["", "../a.md", "a/b.md", "a\\b.md", ".."]) {
    assert.equal(normalizeProjet(JSON.stringify({ ...base, text })), undefined, text);
  }
  assert.equal(normalizeProjet(JSON.stringify({ ...base, setup: { spacing: "large" } }))!.setup, null);
});

test("projectOpening", () => {
  const raw = JSON.stringify({ version: 1, format: "roman", text: "meurtre.md" });
  assert.equal(projectOpening(null, "/p/meurtre.md"), "texte");
  assert.equal(projectOpening(undefined, "/p/meurtre.md"), "illisible");
  assert.equal(projectOpening("{", "/p/meurtre.md"), "illisible");
  assert.equal(projectOpening(raw, "/p/meurtre.md"), "projet");
  assert.equal(projectOpening(raw, "/p/notes.md"), "texte");
});

test("projectFolderName et projectTextName", () => {
  assert.equal(projectFolderName("L'Été meurtrier"), "l-ete-meurtrier");
  assert.equal(projectFolderName("!!!"), "projet");
  assert.equal(projectTextName("Le Santo", "scenario"), "le-santo.fountain");
  assert.equal(projectTextName("Le Santo", "roman"), "le-santo.md");
});

test("folderName garde son repli de série", () => {
  assert.equal(folderName("!!!"), "serie");
});
