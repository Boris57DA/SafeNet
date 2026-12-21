import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clipsRequired, shuffled } from "../js/game.js";
import { captions } from "../js/story.js";
test("every story beat has a real movie and six timed captions per language", () => {
  assert.equal(captions.length, 33);
  for (const [i, c] of captions.entries()) {
    for (const lang of ["bg", "en"]) {
      const suffix = lang === "bg" ? ".mp4" : "-en.mp4";
      const cues = c[lang + "Times"];
      assert.equal(c[lang].filter((line) => line.trim()).length, 6);
      assert.equal(cues.length, 7);
      assert.equal(cues[0], 0);
      assert.ok(cues.slice(1).every((time,j) => time - cues[j] >= 1.8));
      if (i % 11 !== 10) {
        const image = "frame-" + i + suffix.replace(".mp4", ".jpg");
        assert.ok(readFileSync(new URL("../films/" + image, import.meta.url)).length > 6000);
      }
      const file = String(i).padStart(2, "0") + suffix;
      const bytes = readFileSync(new URL("../films/" + file, import.meta.url));
      assert.equal(bytes.toString("ascii", 4, 8), "ftyp");
      const box = bytes.indexOf("mvhd") + 4;
      assert.ok(box > 4);
      const duration = bytes.readUInt32BE(box + 16) / bytes.readUInt32BE(box + 12);
      assert.ok(duration >= ([0, 10].includes(i % 11) ? 24 : 20) && duration <= 30.05, file);
      assert.ok(Math.abs(duration - cues.at(-1)) < .05, file);
      assert.ok(bytes.includes("avc1") && bytes.includes("mp4a"));
    }
  }
});
test("each boundary requires both the previous ending and the next intro", () => {
  assert.deepEqual([0, 9, 10, 19, 20, 29, 30].map(clipsRequired), [1, 10, 12, 21, 23, 32, 33]);
});
test("retry always changes the order without changing the set of answers", () => {
  for (let i = 0; i < 100; i++) {
    const a = [1, 2, 3],
      b = shuffled(a);
    assert.notDeepEqual(b, a);
    assert.deepEqual(b.sort(), a);
  }
});
import { posts, withStory } from "../js/feed.js";
import { scenarios, choices } from "../js/demo-data.js";
import { missionIds } from "../js/game.js";
test("each of the 30 decisions has a bilingual message, illustration and exactly one safe option", () => {
  assert.deepEqual(
    scenarios.map((s) => s.id),
    missionIds,
  );
  assert.equal(posts.length, 30);
  posts.forEach(([sender, titleBG, titleEN, bg, en], i) => {
    const s = withStory(scenarios[i]);
    assert.deepEqual(s.message,{bg,en});
    assert.deepEqual(s.title,{bg:titleBG,en:titleEN});
    assert.equal(s.id, missionIds[i]);
    assert.ok(sender && bg && en && bg !== en);
    assert.equal(choices.filter((c) => c.scenario_id === missionIds[i] && c.is_correct).length, 1);
    assert.ok(
      readFileSync(new URL("../films/frame-" + (i + Math.floor(i / 10)) + ".jpg", import.meta.url))
        .length > 6000,
    );
  });
});
