import assert from "node:assert/strict";
import { test } from "node:test";
import {
  adjacentEpisode, openableEpisode, dirOf, episodeFileName, episodeIndex, episodeOpening, episodeFormat, episodeHeading, exportTitle, folderName,
  newSerie, normalizeSerie, renameAcross, serializeSerie, BIBLE, bibleTemplate,
} from "../src/serie.ts";
import { emptySheet } from "../src/fiches.ts";

test("newSerie crée les épisodes d'un scénario", () => {
  const s = newSerie("Le Santo", "scenario", 3, "save-the-cat", 52);
  assert.equal(s.version, 1);
  assert.equal(s.last, 0);
  assert.deepEqual(s.episodes, [
    { file: "episode-01.fountain", title: "" },
    { file: "episode-02.fountain", title: "" },
    { file: "episode-03.fountain", title: "" },
  ]);
});

test("newSerie crée les épisodes d'un feuilleton", () => {
  const s = newSerie("Le Santo", "feuilleton", 2, "", 52);
  assert.deepEqual(s.episodes.map((e) => e.file), ["episode-01.md", "episode-02.md"]);
});

test("newSerie borne le nombre d'épisodes", () => {
  assert.equal(newSerie("x", "scenario", 0, "", 52).episodes.length, 1);
  assert.equal(newSerie("x", "scenario", 150, "", 52).episodes.length, 99);
});

test("folderName", () => {
  assert.equal(folderName("Le Santo de San Lázaro"), "le-santo-de-san-lazaro");
  assert.equal(folderName("L'Été — 2"), "l-ete-2");
  assert.equal(folderName("???"), "serie");
});

test("serializeSerie puis normalizeSerie rend un objet égal", () => {
  const s = newSerie("Le Santo", "scenario", 3, "save-the-cat", 52);
  s.episodes[1].title = "La procession";
  s.last = 2;
  const text = serializeSerie(s);
  assert.ok(text.endsWith("\n"));
  assert.ok(text.includes('\n  "title"'));
  assert.deepEqual(normalizeSerie(text), s);
});

test("normalizeSerie refuse ce qui est illisible", () => {
  assert.equal(normalizeSerie("pas du json"), undefined);
  assert.equal(normalizeSerie('{"version":2,"title":"x","forme":"scenario","episodes":[]}'), undefined);
  assert.equal(normalizeSerie('{"version":1,"title":"x","forme":"scenario"}'), undefined);
  assert.equal(normalizeSerie('{"version":1,"title":"x","forme":"autre","episodes":[]}'), undefined);
});

test("normalizeSerie corrige les valeurs hors limites ou absentes", () => {
  const s = normalizeSerie(
    '{"version":1,"title":"x","forme":"feuilleton","last":9,"episodes":[{"file":"a.md"}]}',
  );
  assert.ok(s);
  assert.equal(s.last, 0);
  assert.deepEqual(s.episodes, [{ file: "a.md", title: "" }]);
  assert.equal(s.model, "");
  assert.equal(s.target, 52);
});

test("libellés d'épisode", () => {
  const s = newSerie("Le Santo", "scenario", 3, "", 52);
  assert.equal(episodeHeading(s, 2), "Épisode 3");
  s.episodes[2].title = "La procession";
  assert.equal(episodeHeading(s, 2), "Épisode 3 : La procession");
  assert.equal(exportTitle(s, 2), "Le Santo — Épisode 3 : La procession");
  assert.equal(episodeFileName(3, "scenario"), "episode-03.fountain");
  assert.equal(episodeFormat("scenario"), "scenario");
  assert.equal(episodeFormat("feuilleton"), "nouvelle");
});

test("dirOf garde le séparateur final", () => {
  assert.equal(dirOf("/a/b/serie.json"), "/a/b/");
  assert.equal(dirOf("C:\\a\\serie.json"), "C:\\a\\");
});

test("normalizeSerie refuse un épisode invalide, même au milieu", () => {
  for (const bad of ['{"file":"../b.md"}', '{"file":""}', '{"title":"x"}', "null"]) {
    const raw = `{"version":1,"title":"x","forme":"feuilleton","episodes":[{"file":"a.md"},${bad},{"file":"c.md"}]}`;
    assert.equal(normalizeSerie(raw), undefined);
  }
});

test("episodeIndex reconnaît un fichier cité par la série, et lui seul", () => {
  const s = newSerie("Le Santo", "scenario", 3, "", 52);
  assert.equal(episodeIndex(s, "/home/moi/le-santo/episode-02.fountain"), 1);
  assert.equal(episodeIndex(s, "C:\\series\\le-santo\\episode-03.fountain"), 2);
  assert.equal(episodeIndex(s, "/home/moi/le-santo/episode-04.fountain"), -1);
  assert.equal(episodeIndex(s, "/home/moi/le-santo/notes.md"), -1);
});

test("episodeOpening : texte seul, série sur l'épisode, ou refus", () => {
  const raw = serializeSerie(newSerie("Le Santo", "scenario", 3, "", 52));
  const path = "/home/moi/le-santo/episode-02.fountain";
  assert.equal(episodeOpening(null, path), "texte"); // pas de serie.json
  assert.equal(episodeOpening(undefined, path), "illisible"); // serie.json impossible à lire
  assert.equal(episodeOpening("{pas du json", path), "illisible");
  assert.equal(episodeOpening(raw, path), 1);
  assert.equal(episodeOpening(raw, "/home/moi/le-santo/notes.md"), "texte");
});

test("adjacentEpisode s'arrête au premier et au dernier épisode", () => {
  const s = newSerie("Le Santo", "scenario", 3, "", 52);
  assert.equal(adjacentEpisode(s, 0, 1), 1);
  assert.equal(adjacentEpisode(s, 2, -1), 1);
  assert.equal(adjacentEpisode(s, 2, 1), undefined);
  assert.equal(adjacentEpisode(s, 0, -1), undefined);
});

test("openableEpisode se replie sur le premier épisode qui existe", () => {
  const s = newSerie("Le Santo", "scenario", 3, "", 52);
  assert.equal(openableEpisode(s, 2, new Set()), 2);
  assert.equal(openableEpisode(s, 2, new Set([0, 2])), 1);
  assert.equal(openableEpisode(s, 0, new Set([0, 1, 2])), undefined);
});

test("renameAcross ne renvoie que les épisodes où le nom change", () => {
  const texts = [
    { file: "episode-01.md", text: "Antoine entre." },
    { file: "episode-02.md", text: "Rien." },
    { file: "episode-03.md", text: "ANTOINE, Antoine." },
  ];
  assert.deepEqual(renameAcross(texts, "Antoine", "Gaston", [], "’"), [
    { file: "episode-01.md", count: 1, text: "Gaston entre." },
    { file: "episode-03.md", count: 2, text: "GASTON, Gaston." },
  ]);
});

test("renameAcross omet un épisode où le nom est aussi celui d'une autre fiche", () => {
  const other = { ...emptySheet("b", 0), firstName: "Antoine" };
  assert.deepEqual(renameAcross([{ file: "episode-01.md", text: "Antoine entre." }], "Antoine", "Gaston", [other], "’"), []);
});

test("bibleTemplate : huit rubriques, un titre par épisode", () => {
  const s = newSerie("Le Santo", "feuilleton", 2, "", 52);
  s.episodes[1].title = "La procession";
  const md = bibleTemplate(s);
  assert.equal(md.match(/^## /gm)?.length, 8);
  assert.match(md, /^## Le ton de la série$/m);
  assert.match(md, /^## Pitch\n\nLa série en une ou deux phrases\.$/m);
  assert.match(md, /^### Épisode 1$/m);
  assert.match(md, /^### Épisode 2 : La procession$/m);
  assert.ok(md.indexOf("### Épisode 2") < md.indexOf("## Les règles"));
  assert.equal(episodeHeading(s, BIBLE), "Bible");
  assert.equal(adjacentEpisode(s, BIBLE, 1), 0);
  assert.equal(adjacentEpisode(s, BIBLE, -1), undefined);
});
