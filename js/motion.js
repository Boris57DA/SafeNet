import { el } from "./ui.js";
import { episodes, captions } from "./story.js";
import { screen } from "./supabase-client.js";

const $ = (id) => document.getElementById(id);
const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

// Трите тона са същите, които се чуват във филмите.
function playJingle() {
  if (!window.AudioContext) return;
  const audio = new AudioContext();
  const start = audio.currentTime;
  [659.26, 783.99, 587.33].forEach((frequency, i) => {
    const osc = audio.createOscillator(),
      gain = audio.createGain();
    const t = start + 0.31 * i;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.1, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 1.12);
  });
  $("cassette").disabled = true;
  $("cassette").classList.add("sounding");
  setTimeout(() => {
    audio.close();
    $("cassette").disabled = false;
    $("cassette").classList.remove("sounding");
  }, 1850);
}
export function setupMotion() {
  $("cassette").onclick = playJingle;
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
export async function playFilm(profile, lang) {
  const id = profile.watched,
    episode = Math.floor(id / 11);
  const tr = (bg, en) => (lang === "bg" ? bg : en);
  const box = $("cinema"),
    video = box.querySelector("video"),
    button = $("film-play");
  const lines = captions[id][lang];
  box.style.setProperty(
    "--matte",
    "url('" + new URL("films/cover-" + episode + ".jpg", location.href).href + "')",
  );
  const earned = profile.attempts[profile.solved - 1]?.points_earned;
  $("scene-name").textContent =
    (id % 11 ? tr("✓ Вярно", "✓ Correct") + (earned ? "  +" + earned + " XP" : "") + "  /  " : "") +
    "0" +
    (episode + 1) +
    "  /  " +
    episodes[episode][lang];
  $("subtitles").textContent = lines[0];
  $("film-meter").style.width = "0";
  box.oncancel = (e) => e.preventDefault();
  box.oncontextmenu = (e) => e.preventDefault();
  video.muted = sessionStorage.getItem("radio.silent") === "yes";
  video.volume = 0.6;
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
    await screen(profile.run, id, false);
    await new Promise((resolve, reject) => {
      const update = () => {
        if (!video.duration) return;
        if (!video.seeking) last = video.currentTime;
        const part = video.currentTime / video.duration;
        $("subtitles").textContent = lines[Math.min(3, Math.floor(part * 4))];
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
      let last = 0;
      video.onseeking = () => {
        if (video.currentTime > last + 0.5) video.currentTime = last;
      };
      video.onplaying = () => {
        button.hidden = true;
      };
      video.onpause = manual;
      video.ontimeupdate = update;
      video.onerror = () => reject(Error("film"));
      video.onratechange = () => {
        if (video.playbackRate !== 1) video.playbackRate = 1;
      };
      video.onended = resolve;
      video.src = "films/" + String(id).padStart(2, "0") + ".mp4";
      play();
    });
    profile.watched = await screen(profile.run, id, true);
  } finally {
    video.onseeking =
      video.onratechange =
      video.onpause =
      video.onerror =
      video.onended =
      video.ontimeupdate =
      video.onplaying =
        null;
    video.removeAttribute("src");
    video.load();
    box.close();
  }
}
