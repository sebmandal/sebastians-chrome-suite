const expand = document.querySelector("#expand");
const fullscreen = document.querySelector("#fullscreen-preview");
const hint = expand.querySelector(".hint span");
const install = document.querySelector("#install");
const search = document.querySelector("#search");
const query = search.querySelector("input");
const results = [...search.querySelectorAll(":scope > a, :scope > button")];

function toggleFrame() {
  const expanded = fullscreen.hidden;
  fullscreen.hidden = !expanded;
  expand.setAttribute("aria-pressed", String(expanded));
  expand.setAttribute(
    "aria-label",
    expanded ? "Restore the toolbar" : "Try in-window fullscreen",
  );
  hint.textContent = expanded ? "Exit fullscreen" : "Try fullscreen";
}
expand.addEventListener("click", toggleFrame);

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
  if (event.key === "Escape" && !fullscreen.hidden) toggleFrame();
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
