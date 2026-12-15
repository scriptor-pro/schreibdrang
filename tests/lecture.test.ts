import assert from "node:assert/strict";
import { test } from "node:test";
import { readingTime } from "../src/lecture.ts";

test("temps de lecture : 230 mots par minute, en minutes puis en heures", () => {
  assert.equal(readingTime(0), "");
  assert.equal(readingTime(40), "environ 1 min de lecture");
  assert.equal(readingTime(2300), "environ 10 min de lecture");
  assert.equal(readingTime(230 * 60), "environ 1 h de lecture");
  assert.equal(readingTime(230 * 65), "environ 1 h 05 de lecture");
  assert.equal(readingTime(90000), "environ 6 h 31 de lecture");
});
