import { catalog } from "../catalog.ts";
import { preferences } from "./registration.ts";

const status = document.querySelector("footer")!;
async function render() {
  const disabled = await preferences.disabled();
  for (const plugin of catalog) {
    const row = document.createElement("label");
    const copy = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = plugin.label;
    const detail = document.createElement("small");
    detail.textContent = plugin.detail;
    copy.append(title, detail);
    const input = document.createElement("input");
    input.type = "checkbox";
    input.role = "switch";
    input.setAttribute("aria-label", plugin.label);
    input.checked = !disabled.includes(plugin.id);
    input.onchange = async () => {
      input.disabled = true;
      try {
        const ok = await chrome.runtime.sendMessage({
          type: "toggle",
          id: plugin.id,
          on: input.checked,
        });
        if (!ok) throw new Error();
        status.textContent = "Saved. Reload open tabs to apply the change.";
      } catch {
        input.checked = !input.checked;
        status.textContent = "Could not save. Try reloading the extension.";
      } finally {
        input.disabled = false;
      }
    };
    row.append(copy, input);
    document.querySelector("main")!.append(row);
  }
}
render().catch(() => {
  status.textContent = "Could not read your settings.";
});
