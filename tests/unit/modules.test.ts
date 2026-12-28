import { test } from "node:test";
import assert from "node:assert/strict";
import { createSuite } from "../../src/core/suite.ts";
import { catalog } from "../../src/catalog.ts";
import { planRegistration } from "../../src/chrome/registration.ts";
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
  const removeFirst = remove;
  session.enter("a");
  session.enter("b");
  removeFirst();
  assert.equal(session.current(), "b");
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

test("a fullscreenchange listener can open a replacement without leaving two layouts mounted", () => {
  const mounted = new Set<string>();
  const session = createFullscreen<string>({
    fit(target) {
      mounted.add(target);
      return () => mounted.delete(target);
    },
    changed(target, entering) {
      if (!entering && target === "a") session.enter("c");
    },
  });
  session.enter("a");
  session.enter("b");
  assert.deepEqual([...mounted], ["c"]);
  assert.equal(session.current(), "c");
  session.exit();
  assert.equal(mounted.size, 0);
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

test("registration keeps the bridge isolated in the top frame and the player in every page frame", () => {
  const { add, update, remove } = planRegistration(catalog, [
    "site-shortcuts",
    "retired",
  ]);
  assert.deepEqual(remove, ["retired"]);
  assert.deepEqual(
    update.map((script) => script.id),
    ["site-shortcuts"],
  );
  assert.equal(update[0]?.world, "ISOLATED");
  assert.deepEqual(
    add.map(({ id, world, allFrames, matchOriginAsFallback }) => [
      id,
      world,
      allFrames,
      matchOriginAsFallback,
    ]),
    [
      ["windowed-bridge", "ISOLATED", false, false],
      ["windowed", "MAIN", true, true],
    ],
  );
});

test("an interrupted registration restores the previous scripts without saving a preference", async () => {
  const applied: string[][] = [];
  const suite = createSuite(
    catalog,
    {
      disabled: async () => ["site-shortcuts"],
      saveDisabled: async () => assert.fail("a failed change must not persist"),
    },
    {
      async apply(enabled) {
        applied.push(enabled.map(({ id }) => id));
        if (applied.length === 1) throw new Error("registration interrupted");
      },
    },
  );
  await assert.rejects(
    suite.setEnabled("site-shortcuts", true),
    /registration interrupted/,
  );
  assert.deepEqual(applied, [["windowed", "site-shortcuts"], ["windowed"]]);
});
