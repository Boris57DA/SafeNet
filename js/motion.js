import { posts } from "./feed.js";
import { el } from "./ui.js";
import { episodes, captions } from "./story.js";
import { screen } from "./supabase-client.js";

const $ = (id) => document.getElementById(id);
const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

export function setupMotion() {
  document.querySelectorAll(".waves").forEach((w) => {
    for (let i = 0; i < 27; i++) {
      const bar = el("i");
      bar.style.setProperty("--i", i);
      w.append(bar);
    }
  });
  document.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || reduced()) return;
    const card = e.target.closest(".tilt");
    if (!card) return;
    const box = card.getBoundingClientRect();
    card.style.setProperty("--x", ((e.clientX - box.left) / box.width - 0.5) * 8 + "deg");
    card.style.setProperty("--y", (0.5 - (e.clientY - box.top) / box.height) * 6 + "deg");
  });
  document.addEventListener("pointerout", (e) => {
    const card = e.target.closest(".tilt");
    if (card && !card.contains(e.relatedTarget)) {
      card.style.removeProperty("--x");
      card.style.removeProperty("--y");
    }
  });
}
export function burst(target, large = false) {
  if (!target || reduced() || !target.animate) return;
  const rect = target.getBoundingClientRect();
  for (let i = 0; i < (large ? 34 : 14); i++) {
    const speck = el("i", "", "confetti");
    speck.style.left = rect.left + rect.width / 2 + "px";
    speck.style.top = Math.min(innerHeight - 80, rect.top + rect.height / 2) + "px";
    document.body.append(speck);
    const x = (Math.random() - 0.5) * (large ? 620 : 320);
    const motion = speck.animate(
      [
        { transform: "scale(0)" },
        { transform: "translate(" + x * 0.7 + "px,-90px) rotate(110deg)", opacity: 1, offset: 0.46 },
        { transform: "translate(" + x + "px,60px) rotate(370deg)", opacity: 0 },
      ],
      { duration: 900 + Math.random() * 350 },
    );
    motion.onfinish = () => speck.remove();
  }
}

// Филмът заема страницата. Сървърът потвърждава края преди следващото решение.
export async function playFilm(profile, lang, replayId) {
  const replay = replayId !== undefined;
  const id = replay ? replayId : profile.watched;
  if (!Number.isInteger(id) || id < 0 || !captions[id]) throw Error("Invalid scene");
  if (replay && id >= (profile?.watched ?? 1)) throw Error("Locked scene");
  const episode = Math.floor(id / 11);
  const tr = (bg, en) => (lang === "bg" ? bg : en);
  const box = $("cinema"),
    video = box.querySelector("video"),
    button = $("film-play");
  const lines = captions[id][lang];
  const starts = captions[id][lang + "Times"];
  // Each episode ends with a separate finale, with no pending mission.
  const post = id % 11 === 10 ? null : posts[id - episode];
  const message = $("film-message");
  message.hidden = true;
  if (post) {
    $("film-sender").textContent = post[0];
    $("film-copy").textContent = tr(post[3], post[4]);
  }
  const revealAt = starts[4] + (starts[6] - starts[4]) * 0.16;
  box.style.setProperty(
    "--matte",
    "url('" + new URL("films/cover-" + episode + ".jpg", location.href).href + "')",
  );
  const earned = replay ? 0 : profile.attempts[profile.solved - 1]?.points_earned;
  $("scene-name").textContent =
    (!replay && id % 11 ? tr("✓ Вярно", "✓ Correct") + (earned ? "  +" + earned + " XP" : "") + "  /  " : "") +
    "0" +
    (episode + 1) +
    "  /  " +
    episodes[episode][lang];
  $("subtitles").textContent = lines[0];
  $("film-meter").style.width = "0";
  const close = $("close-scene"), restart = $("restart-scene");
  close.hidden = !replay;
  close.textContent = tr("Затвори", "Close");
  restart.textContent = tr("↻ Отначало", "↻ Restart");
  restart.disabled = true;
  box.oncancel = (event) => {
    event.preventDefault();
    if (replay) close.click();
  };
  box.oncontextmenu = (e) => e.preventDefault();
  video.muted = sessionStorage.getItem("radio.silent") === "yes";
  video.volume = 0.94;
  const sound = () => {
    $("audio").textContent = video.muted ? tr("Включи звук", "Sound on") : tr("Изключи звук", "Mute");
  };
  $("audio").onclick = () => {
    video.muted = !video.muted;
    sessionStorage.setItem("radio.silent", video.muted ? "yes" : "no");
    sound();
  };
  sound();
  button.hidden = true;
  box.showModal();
  try {
    if (!replay) await screen(profile.run, id, false);
    await new Promise((resolve, reject) => {
      const update = () => {
        if (!video.duration) return;
        if (!video.seeking) last = video.currentTime;
        const part = video.currentTime / video.duration;
        message.hidden = !post || video.currentTime < revealAt;
        // Each language has its own speech timing. Seeking back must also rewind the captions.
        let line = 0;
        while (line + 1 < lines.length && starts[line + 1] <= video.currentTime) line++;
        if ($("subtitles").textContent !== lines[line]) $("subtitles").textContent = lines[line];
        $("film-meter").style.width = part * 100 + "%";
      };
      const manual = () => {
        if (!video.ended) {
          button.textContent = tr("Пусни сцената ▶", "Play scene ▶");
          button.hidden = false;
        }
      };
      const play = async () => {
        try {
          await video.play();
        } catch (e) {
          if (e.name === "NotAllowedError") manual();
          else reject(e);
        }
      };
      button.onclick = play;
      if (replay) close.onclick = () => resolve();
      let last = 0;
      restart.onclick = () => {
        last = 0;
        video.currentTime = 0;
        update();
        play();
      };
      video.onseeking = () => {
        if (video.currentTime > last + 0.5) video.currentTime = last;
      };
      video.onplaying = () => {
        restart.disabled = false;
        button.hidden = true;
      };
      video.onpause = manual;
      video.ontimeupdate = update;
      video.onerror = () => reject(Error("film"));
      video.onratechange = () => {
        if (video.playbackRate !== 1) video.playbackRate = 1;
      };
      video.onended = resolve;
      video.src = "films/" + String(id).padStart(2, "0") + (lang === "en" ? "-en" : "") + ".mp4";
      play();
    });
    restart.disabled = true;
    if (!replay) profile.watched = await screen(profile.run, id, true);
  } finally {
    button.onclick = close.onclick = restart.onclick = $("audio").onclick = null;
    video.onseeking =
      video.onratechange =
      video.onpause =
      video.onerror =
      video.onended =
      video.ontimeupdate =
      video.onplaying =
        null;
    message.hidden = true;
    video.removeAttribute("src");
    video.load();
    box.close();
  }
}
