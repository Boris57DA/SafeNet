import test from "node:test";
import assert from "node:assert/strict";
import { playFilm } from "../js/motion.js";
import { captions } from "../js/story.js";

test("replay uses the selected dub, restarts without saving, and respects locked scenes", async () => {
  const elements = {};
  const video = {
    duration: 20, play() { this.onplaying(); }, load() {}, removeAttribute() {}
  };
  const get = id => elements[id] ??= { style: { setProperty() {} } };
  const box = get("cinema");
  Object.assign(box, {
    querySelector: () => video,
    showModal() { this.open = true; },
    close() { this.open = false; }
  });
  globalThis.document = { getElementById: get };
  globalThis.sessionStorage = { getItem() {}, setItem() {} };
  globalThis.location = { href: "http://localhost/" };
  const profile = { watched: 12, solved: 10, attempts: [] };
  const before = structuredClone(profile);
  await assert.rejects(playFilm(profile, "en", 12), /Locked/);
  await assert.rejects(playFilm(null, "bg", 1), /Locked/);
  for (const [user,id,lang] of [[null,0,"bg"], [profile,11,"en"], [profile,3,"bg"], [profile,10,"bg"]]) {
    const playback = playFilm(user, lang, id);
    assert.ok(box.open);
    assert.equal(video.src, "films/" + String(id).padStart(2,"0") + (lang === "en" ? "-en" : "") + ".mp4");
    const times = captions[id][lang + "Times"];
    video.duration = times.at(-1);
    for (const [j,line] of captions[id][lang].entries()) {
      video.currentTime = times[j] + .02;
      video.ontimeupdate();
      assert.equal(get("subtitles").textContent, line);
    }
    video.currentTime = video.duration - .1;
    video.ontimeupdate();
    assert.equal(get("film-message").hidden, id % 11 === 10);
    if (id === 0) assert.match(get("film-copy").textContent, /5000/);
    get("restart-scene").onclick();
    assert.equal(get("film-message").hidden, true);
    assert.equal(video.currentTime, 0);
    assert.equal(get("subtitles").textContent, captions[id][lang][0]);
    if (id === 11) video.onended();
    else get("close-scene").onclick();
    await playback;
    assert.ok(!box.open);
    assert.equal(video.onended, null);
    assert.deepEqual(profile,before);
  }
});
