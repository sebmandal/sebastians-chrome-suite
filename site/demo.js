const player = document.querySelector("figure");
const expand = document.querySelector("#expand");
const hint = document.querySelector(".hint");
const install = document.querySelector("#install");
const search = document.querySelector("#search");
const query = search.querySelector("input");
const results = [...search.querySelectorAll(":scope > a, :scope > button")];

function toggleFrame() {
  const expanded = player.classList.toggle("expanded");
  expand.setAttribute("aria-pressed", String(expanded));
  expand.setAttribute(
    "aria-label",
    expanded ? "Restore the toolbar" : "Try in-window fullscreen",
  );
  hint.querySelector("span").textContent = expanded
    ? "Bring it back"
    : "Try fullscreen";
}
expand.addEventListener("click", toggleFrame);
hint.addEventListener("click", toggleFrame);

for (const button of document.querySelectorAll("[data-install]")) {
  button.addEventListener("click", () => {
    search.close();
    install.showModal();
  });
}
for (const dialog of [install, search]) {
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    )
      dialog.close();
  });
}

function filterResults() {
  const term = query.value.trim().toLowerCase();
  for (const result of results)
    result.hidden = !result.textContent.toLowerCase().includes(term);
  search.querySelector("p").hidden = results.some((result) => !result.hidden);
}

function showSearch() {
  query.value = "";
  filterResults();
  search.showModal();
  query.focus();
}

query.addEventListener("input", filterResults);
query.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  results.find((result) => !result.hidden)?.click();
});
for (const link of search.querySelectorAll("a"))
  link.addEventListener("click", () => search.close());
const trySearch = document.querySelector("#try-search");
if (navigator.platform.startsWith("Mac"))
  trySearch.querySelector("kbd").textContent = "⌘";
trySearch.addEventListener("click", showSearch);
document.addEventListener("keydown", (event) => {
  if (install.open || search.open || event.isComposing || event.repeat) return;
  if (event.key === "Escape" && player.classList.contains("expanded"))
    toggleFrame();
  if (
    event.key.toLowerCase() === "k" &&
    event.ctrlKey !== event.metaKey &&
    !event.shiftKey &&
    !event.altKey
  ) {
    event.preventDefault();
    showSearch();
  }
});

// The preview runs entirely on the page. It never resizes the visitor's window.
function sunsetPreview() {
  const canvas = player.querySelector("canvas");
  const play = player.querySelector("#play");
  const time = player.querySelector("input");
  const elapsed = player.querySelector("#elapsed");
  const ctx = canvas.getContext("2d");
  const duration = Number(time.max);
  const lights = Array.from({ length: 72 }, () => ({
    x: Math.random(),
    y: 0.55 + Math.random() * 0.5,
    phase: Math.random() * Math.PI * 2,
  }));
  let seconds = 0;
  let lastFrame;
  let animation;

  function draw() {
    const { width, height } = canvas;
    const dusk = seconds / duration;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = `rgba(19,12,62,${dusk * 0.7})`;
    ctx.fillRect(0, 0, width, height);
    for (const { x, y, phase } of lights) {
      const offset = seconds + phase;
      ctx.fillStyle = `rgba(255,220,126,${dusk * (1 + Math.sin(offset * 2)) * 0.5})`;
      ctx.beginPath();
      ctx.arc(
        x * width + 14 * Math.cos(offset),
        y * height - seconds * 5 + 9 * Math.sin(offset),
        2,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    time.value = String(seconds);
    time.style.setProperty("--progress", dusk * 100 + "%");
    elapsed.textContent = "0:" + String(Math.floor(seconds)).padStart(2, "0");
  }

  function pause() {
    cancelAnimationFrame(animation);
    player.classList.remove("playing");
    play.setAttribute("aria-label", "Play sunset preview");
  }

  function tick(now) {
    seconds = Math.min(duration, seconds + (now - lastFrame) / 1000);
    lastFrame = now;
    draw();
    if (seconds === duration) pause();
    else animation = requestAnimationFrame(tick);
  }

  play.addEventListener("click", () => {
    if (player.classList.contains("playing")) return pause();
    if (seconds === duration) seconds = 0;
    player.classList.add("playing");
    play.setAttribute("aria-label", "Pause sunset preview");
    lastFrame = performance.now();
    animation = requestAnimationFrame(tick);
  });
  time.addEventListener("input", () => {
    seconds = Number(time.value);
    draw();
  });
  canvas.width = 1600;
  canvas.height = 700;
  draw();
}
sunsetPreview();
