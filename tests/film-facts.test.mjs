import test from "node:test";
import assert from "node:assert/strict";
import { factsFile } from "../tools/film-facts.mjs";

const film = (id, more = {}) => ({ moviedb_id: id, name: "x", year: "2001", imdbRating: "7.7", genres: ["Crime", "Thriller"], cast: ["A, B", "C"], director: ["D"], description: "A casino heist", ...more });

test("one line a film: seven fields, tabs between, commas inside", () => {
  const lines = factsFile([film(161), film(163, { description: "Another heist" })]).trim().split("\n");
  assert.equal(lines[0], "161\t2001\t7.7\tCrime,Thriller\tA B,C\tD\theist");
  assert.equal(lines.length, 2);
});
test("a film twice is kept once, at its first place; one with no number or genre is left out", () => {
  const text = factsFile([film(5), film(null), film(6, { genres: [] }), film(5, { year: "1999" })]);
  assert.equal(text.split("\n").length, 2);
  assert.match(text, /^5\t2001/);
});
test("missing fields are empty, never the word undefined", () => {
  const line = factsFile([{ moviedb_id: 9, genres: ["Drama"] }]).slice(0, -1);
  assert.equal(line.split("\t").length, 7);
  assert.doesNotMatch(line, /undefined|null/);
});
test("an empty genres list doesn't hide the genre field", () => {
  assert.match(factsFile([film(7, { genres: [], genre: ["War"] })]), /\tWar\t/);
});
