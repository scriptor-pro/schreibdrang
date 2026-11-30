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
