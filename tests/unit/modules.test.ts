import { test } from "node:test";
import assert from "node:assert/strict";
import { createSuite } from "../../src/core/suite.ts";
import { catalog } from "../../src/catalog.ts";
import { createFullscreen } from "../../src/modules/windowed/core.ts";
import {
  installShortcuts,
  type Stroke,
} from "../../src/modules/site-shortcuts/core.ts";

test("only plain Ctrl+K or Cmd+K, including caps lock, are intercepted", () => {
  const key: Stroke = {
    key: "k",
    ctrlKey: true,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    isComposing: false,
  };
  installShortcuts({
    cancelBrowserActionWhen(matches) {
      assert(matches(key));
      assert(matches({ ...key, key: "K", ctrlKey: false, metaKey: true }));
      for (const change of [
        { key: "l" },
        { ctrlKey: false },
        { metaKey: true },
        { shiftKey: true },
        { altKey: true },
        { isComposing: true },
      ]) {
        assert.equal(matches({ ...key, ...change }), false);
      }
    },
  });
});

test("replacing, removing and exiting a player restores the old layout once", () => {
  const events: string[] = [];
  let remove = () => {};
  const session = createFullscreen<string>({
    fit(target, onRemoved) {
      remove = onRemoved;
      return () => events.push("restore " + target);
    },
    changed(target, show) {
      events.push((show ? "show " : "hide ") + target);
    },
  });
  session.enter("a");
  session.enter("a");
  session.enter("b");
  remove();
  assert.equal(session.exit(), false);
  assert.deepEqual(events, [
    "show a",
    "restore a",
    "hide a",
    "show b",
    "restore b",
    "hide b",
  ]);
});

test("the suite applies opt-outs, rejects unknown modules and rolls back a failed save", async () => {
  const states: string[][] = [];
  const suite = createSuite(
    catalog,
    {
      disabled: async () => ["windowed"],
      saveDisabled: async () => {
        throw new Error("write failed");
      },
    },
    {
      async apply(enabled) {
        states.push(enabled.map((plugin) => plugin.id));
      },
    },
  );
  await suite.refresh();
  await assert.rejects(suite.setEnabled("unknown", true), /Unknown/);
  await assert.rejects(
    suite.setEnabled("site-shortcuts", false),
    /write failed/,
  );
  assert.deepEqual(states, [["site-shortcuts"], [], ["site-shortcuts"]]);
});
