import assert from "node:assert/strict";
import { test } from "node:test";
import { escapeInline, escapeLine } from "../src/pandoc-echappement.ts";

test("échappement en ligne : chaque caractère qui a un sens pour Pandoc reste du texte", () => {
  assert.equal(escapeInline("a*b_c [d] <e> & 1^er^ #2 \\"), "a\\*b\\_c \\[d\\] \\<e\\> \\& 1\\^er\\^ \\#2 \\\\");
  assert.equal(escapeInline("`c` ~x~ $y$ @z"), "\\`c\\` \\~x\\~ \\$y\\$ \\@z");
});

test("échappement en ligne : le texte ordinaire ne change pas", () => {
  assert.equal(escapeInline("Élise, « oui ». C'est l'été !"), "Élise, « oui ». C'est l'été !");
});

test("échappement de début de ligne : listes et blocs", () => {
  assert.equal(escapeLine("- Non."), "\\- Non.");
  assert.equal(escapeLine("1. Oui."), "1\\. Oui.");
  assert.equal(escapeLine("::: bloc"), "\\::: bloc");
});

test("échappement de début de ligne : une ligne de = ou de - ne souligne pas la précédente", () => {
  assert.equal(escapeLine("="), "\\=");
  assert.equal(escapeLine("==="), "\\===");
  assert.equal(escapeLine("---"), "\\---");
  assert.equal(escapeLine("--"), "\\--");
  assert.equal(escapeLine("= = ="), "\\= = =");
});

test("échappement de début de ligne : marques de liste en lettres, romains et parenthèses", () => {
  assert.equal(escapeLine("v. 12"), "v\\. 12");
  assert.equal(escapeLine("a) En aparté."), "a\\) En aparté.");
  assert.equal(escapeLine("A) Non, dit-il."), "A\\) Non, dit-il.");
  assert.equal(escapeLine("i. un"), "i\\. un");
  assert.equal(escapeLine("#. x"), "#\\. x");
  assert.equal(escapeLine("(1) un"), "(1\\) un");
  assert.equal(escapeLine("(@) exemple"), "(@\\) exemple");
  assert.equal(escapeLine("(a) En aparté.)"), "(a\\) En aparté.)");
});

test("échappement de début de ligne : blocs de lignes et définitions", () => {
  assert.equal(escapeLine("| barre"), "\\| barre");
  assert.equal(escapeLine(": définition"), "\\: définition");
  assert.equal(escapeLine("~ définition"), "\\~ définition");
});

test("échappement de début de ligne : une phrase ordinaire ne change pas", () => {
  assert.equal(escapeLine("Élise entre. Elle rit."), "Élise entre. Elle rit.");
  assert.equal(escapeLine("(Elle rit.)"), "(Elle rit.)");
  assert.equal(escapeLine("Enfin."), "Enfin.");
  assert.equal(escapeLine("Oui. Non."), "Oui. Non.");
});
