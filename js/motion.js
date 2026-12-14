// Визуалните ефекти са независими от отговорите и данните на играча.
import { el } from "./ui.js";

export function setupMotion() {
  const page = document.documentElement;
  const toggle = document.getElementById("motion-toggle");
  const scene = document.getElementById("login-art");
  const badge = scene.querySelector(".badge-spin");
  const preference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let paused = preference?.matches ?? false;
  try {
    const saved = localStorage.getItem("safenet.motion");
    if (saved !== null) paused = saved === "off";
  } catch {
    /* Поверителен режим без локално съхранение. */
  }

  function applyMotion() {
    page.classList.toggle("still", paused);
    page.classList.toggle("motion-on", !paused);
    toggle.setAttribute("aria-pressed", String(!paused));
    scene.disabled = paused;
    if (paused) {
      badge.getAnimations?.().forEach((animation) => animation.cancel());
      document.querySelectorAll(".spark").forEach((spark) => spark.remove());
    }
  }
  applyMotion();
  toggle.onclick = () => {
    paused = !paused;
    applyMotion();
    try {
      localStorage.setItem("safenet.motion", paused ? "off" : "on");
    } catch {}
  };
  preference?.addEventListener("change", (event) => {
    if (event.matches) {
      paused = true;
      applyMotion();
    }
  });

  // Накланяме само елемента под показалеца. Докосването остава свободно за скрол.
  const surfaces =
    ".scene, .hero-visual, .mission-card:not(.locked), .level-node:not(.locked), .packet-visual, .space-scene, .recovery-actions button:enabled";
  document.addEventListener("pointermove", (event) => {
    if (paused || event.pointerType !== "mouse") return;
    const target = event.target.closest(surfaces);
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    target.style.setProperty("--turn", (x - 0.5) * 16 + "deg");
    target.style.setProperty("--tilt", (0.5 - y) * 12 + "deg");
    target.style.setProperty("--shine", 100 * x + "% " + 100 * y + "%");
  });
  document.addEventListener("pointerout", (event) => {
    const target = event.target.closest(surfaces);
    if (!target || target.contains(event.relatedTarget)) return;
    for (const key of ["--turn", "--tilt", "--shine"]) target.style.removeProperty(key);
  });

  scene.onclick = () => {
    if (paused || !badge.animate) return;
    badge.animate([{ rotate: "y 0deg" }, { rotate: "y 360deg" }], {
      duration: 1050,
      easing: "cubic-bezier(.36,.04,.16,1)",
    });
    burst(scene);
  };
  for (const host of [scene, document.querySelector(".hero-visual")]) {
    const space = el("span", "", "satellites");
    space.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 4; i++) {
      const holder = el("span", "", "satellite");
      const cube = el("span", "", "cube");
      for (let face = 0; face < 6; face++) cube.append(el("i"));
      holder.append(cube);
      space.append(holder);
    }
    host.append(space);
  }
}

// Кратък ефект след потвърден ход. Частиците изчезват и се премахват от страницата.
export function burst(target, large = false) {
  if (!target || !target.animate || document.documentElement.classList.contains("still")) return;
  const box = target.getBoundingClientRect();
  const amount = large ? 36 : 16;
  const centerY = Math.max(50, Math.min(window.innerHeight - 60, box.top + box.height / 2));
  for (let i = 0; i < amount; i++) {
    const spark = el("span", "", "spark");
    spark.style.left = box.left + box.width / 2 + "px";
    spark.style.top = centerY + "px";
    spark.style.background = ["#6ef5ff", "#a9a2ff", "#fff", "#6781ff"][i % 4];
    spark.setAttribute("aria-hidden", "true");
    document.body.append(spark);
    const angle = (2 * Math.PI * i) / amount;
    const distance = (large ? 240 : 110) * (0.7 + Math.random());
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance * 0.65;
    const animation = spark.animate(
      [
        { transform: "scale(.3)", opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { transform: `translate(${dx}px,${dy}px) rotate(360deg)`, opacity: 0 },
      ],
      { duration: 650 + Math.random() * 400, easing: "ease-out" },
    );
    animation.onfinish = animation.oncancel = () => spark.remove();
  }
}
