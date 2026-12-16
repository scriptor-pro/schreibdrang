import assert from "node:assert/strict";
import { test } from "node:test";
import { autosaveDecision, AUTOSAVE_INTERVAL, parseRecovery, recoveryDate, recoveryExcerpt, recoveryMessage, serializeRecovery, type Recovery } from "../src/autosave.ts";
import { clock } from "../src/dates.ts";

const state = { hasText: true, dirty: true, hasPath: true, busy: false, suspended: false };

test("l'enregistrement automatique passe toutes les 5 minutes", () => {
  assert.equal(AUTOSAVE_INTERVAL, 5 * 60 * 1000);
});

test("à chaque passage : rien, le fichier, la copie de secours ou la suspension", () => {
  assert.equal(autosaveDecision({ ...state, hasText: false }), "rien");
  assert.equal(autosaveDecision({ ...state, dirty: false }), "rien");
  assert.equal(autosaveDecision({ ...state, busy: true, suspended: true }), "rien");
  assert.equal(autosaveDecision(state), "fichier");
  assert.equal(autosaveDecision({ ...state, suspended: true }), "suspendu");
  assert.equal(autosaveDecision({ ...state, hasPath: false }), "secours");
  assert.equal(autosaveDecision({ ...state, hasPath: false, suspended: true }), "secours");
});

const copy: Recovery = {
  version: 1,
  format: "roman",
  text: "# Chapitre un\n\nLe corps gisait sous la verrière.",
  model: "",
  target: "",
  importName: null,
  savedAt: new Date(2026, 11, 16, 17, 42).getTime(),
};

test("une copie de secours se relit telle qu'elle a été écrite", () => {
  assert.deepEqual(parseRecovery(serializeRecovery(copy)), copy);
  assert.ok(serializeRecovery(copy).endsWith("}\n"));
  const scenario = { ...copy, format: "scenario" as const, model: "save-the-cat", target: "110", importName: "brouillon" };
  assert.deepEqual(parseRecovery(serializeRecovery(scenario)), scenario);
});

test("une copie abîmée ou inconnue n'est pas lue", () => {
  assert.equal(parseRecovery("{"), undefined);
  assert.equal(parseRecovery("null"), undefined);
  assert.equal(parseRecovery(JSON.stringify({ ...copy, version: 2 })), undefined);
  assert.equal(parseRecovery(JSON.stringify({ ...copy, format: "poeme" })), undefined);
  assert.equal(parseRecovery(JSON.stringify({ ...copy, savedAt: "x" })), undefined);
  assert.equal(parseRecovery(JSON.stringify({ ...copy, text: 3 })), undefined);
});

test("une copie sans modèle ni nom d'import se lit avec des valeurs vides", () => {
  const { model, target, importName, ...rest } = copy;
  assert.deepEqual(parseRecovery(JSON.stringify(rest)), { ...copy, model: "", target: "", importName: null });
});

test("le début d'un texte, sans les marques de titre", () => {
  assert.equal(
    recoveryExcerpt("# Chapitre un\n\n## La découverte\n\nLe corps gisait sous la verrière."),
    "Chapitre un La découverte Le corps gisait sous la verrière.",
  );
});

test("un long début est coupé à un mot entier", () => {
  const long = "Antoine sentit une odeur d'amande et reposa la tasse sans y toucher, comme si le geste pouvait se défaire.";
  const excerpt = recoveryExcerpt(long);
  assert.equal(excerpt, "Antoine sentit une odeur d'amande et reposa la tasse sans y…");
  assert.ok(excerpt.length <= 61);
});

test("le message de la copie retrouvée", () => {
  const words = Array.from({ length: 1204 }, () => "mot").join(" ");
  assert.equal(
    recoveryMessage({ ...copy, text: words }),
    "Un texte non enregistré a été retrouvé : roman, 1 204 mots, copié le 16 décembre à 17 h 42.",
  );
});

test("le premier du mois s'écrit « 1er »", () => {
  assert.equal(recoveryDate(new Date(2026, 11, 1, 8, 0).getTime()), "1er décembre à 8\u00a0h\u00a000");
});

test("l'heure s'écrit comme dans les autres messages", () => {
  assert.equal(clock(new Date(2026, 11, 16, 9, 5)), "9 h 05");
});
