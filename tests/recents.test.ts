import assert from "node:assert/strict";
import { test } from "node:test";
import { addRecent, formatOf, normalizeRecents, removeRecent } from "../src/recents.ts";

const now = new Date("2026-10-07T10:00:00.000Z");

test("un texte ajouté passe en tête", () => {
  const list = addRecent([{ path: "/a.md", date: "2026-10-01T00:00:00.000Z", format: "roman" }], "/b.md", "roman", now);
  assert.deepEqual(list.map((r) => r.path), ["/b.md", "/a.md"]);
  assert.equal(list[0].date, now.toISOString());
});

test("un texte déjà présent remonte en tête, sans doublon", () => {
  const list = addRecent(
    [
      { path: "/a.md", date: "2026-10-01T00:00:00.000Z", format: "roman" },
      { path: "/b.md", date: "2026-10-02T00:00:00.000Z", format: "roman" },
    ],
    "/b.md",
    "roman",
    now,
  );
  assert.deepEqual(list.map((r) => r.path), ["/b.md", "/a.md"]);
});

test("la liste ne dépasse pas cinq textes", () => {
  let list = normalizeRecents([]);
  for (let n = 1; n <= 12; n++) list = addRecent(list, `/${n}.md`, "roman", now);
  assert.deepEqual(list.map((r) => r.path), ["/12.md", "/11.md", "/10.md", "/9.md", "/8.md", "/7.md", "/6.md", "/5.md", "/4.md", "/3.md", "/2.md"]);
});

test("un texte retiré disparaît, les autres gardent leur ordre", () => {
  const list = removeRecent(
    [
      { path: "/a.md", date: "2026-10-01T00:00:00.000Z", format: "roman" },
      { path: "/b.md", date: "2026-10-02T00:00:00.000Z", format: "roman" },
    ],
    "/a.md",
  );
  assert.deepEqual(list.map((r) => r.path), ["/b.md"]);
});

test("des données illisibles donnent une liste vide, les entrées invalides sont écartées", () => {
  assert.deepEqual(normalizeRecents("n'importe quoi"), []);
  assert.deepEqual(normalizeRecents({ path: "/a.md" }), []);
  assert.deepEqual(
    normalizeRecents([{ path: "/a.md", date: "2026-10-01T00:00:00.000Z", format: "roman" }, { path: 3 }, null, { path: "", date: "x" }]),
    [{ path: "/a.md", date: "2026-10-01T00:00:00.000Z", format: "roman" }],
  );
});

test("le format d'un texte est retenu avec lui, et change s'il est enregistré sous un autre format", () => {
  let list = addRecent([], "/a.md", "vanilla", now);
  assert.equal(formatOf(list, "/a.md"), "vanilla");
  list = addRecent(list, "/a.md", "roman", now);
  assert.equal(formatOf(list, "/a.md"), "roman");
  assert.equal(list.length, 1);
});

test("un texte inconnu, ou retenu sans format valide, est un roman", () => {
  assert.equal(formatOf([], "/inconnu.md"), "roman");
  const list = normalizeRecents([
    { path: "/ancien.md", date: "2026-10-01T00:00:00.000Z" },
    { path: "/faux.md", date: "2026-10-01T00:00:00.000Z", format: "sonnet" },
    { path: "/libre.md", date: "2026-10-01T00:00:00.000Z", format: "vanilla" },
    { path: "/film.fountain", date: "2026-10-01T00:00:00.000Z", format: "scenario" },
  ]);
  assert.deepEqual(list.map((r) => r.format), ["roman", "roman", "vanilla", "scenario"]);
});

test("un fichier .fountain inconnu est un scénario", () => {
  assert.equal(formatOf([], "/film.fountain"), "scenario");
  assert.equal(formatOf([], "/Film.FOUNTAIN"), "scenario");
  assert.equal(formatOf(addRecent([], "/film.fountain", "vanilla", now), "/film.fountain"), "vanilla");
});

test("une pièce de théâtre garde son format", () => {
  const [recent] = normalizeRecents([{ path: "/piece.md", date: "2026-10-15T10:00:00.000Z", format: "theatre" }]);
  assert.equal(recent.format, "theatre");
});

test("une série garde sa forme et son titre", () => {
  const [recent] = addRecent([], "/s/serie.json", "scenario", now, { serie: "scenario", title: "Le Santo" });
  assert.equal(recent.serie, "scenario");
  assert.equal(recent.title, "Le Santo");
  const [kept] = normalizeRecents([recent]);
  assert.equal(kept.serie, "scenario");
  assert.equal(kept.title, "Le Santo");
});

test("une forme de série invalide est retirée sans écarter l'entrée", () => {
  const list = normalizeRecents([{ path: "/s/serie.json", date: "2026-10-01T00:00:00.000Z", format: "scenario", serie: "saga", title: "X" }]);
  assert.equal(list.length, 1);
  assert.equal(list[0].serie, undefined);
  assert.equal(list[0].title, undefined);
});

test("une entrée de projet garde son titre", () => {
  const [recent] = addRecent([], "/m/projet.json", "roman", now, { projet: true, title: "Meurtre" });
  assert.equal(recent.projet, true);
  assert.equal(recent.title, "Meurtre");
  assert.equal(recent.serie, undefined);
});

test("normalizeRecents relit une entrée de projet", () => {
  const date = "2026-12-16T10:00:00.000Z";
  const [kept, other] = normalizeRecents([
    { path: "/m/projet.json", date, format: "roman", projet: true, title: "Meurtre" },
    { path: "/n/projet.json", date, format: "roman", projet: "oui", title: "X" },
  ]);
  assert.equal(kept.projet, true);
  assert.equal(kept.title, "Meurtre");
  assert.equal(other.projet, undefined);
  assert.equal(other.title, undefined);
});
