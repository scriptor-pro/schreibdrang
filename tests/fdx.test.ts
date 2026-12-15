import assert from "node:assert/strict";
import { test } from "node:test";
import { screenplayToFdx } from "../src/fdx.ts";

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
