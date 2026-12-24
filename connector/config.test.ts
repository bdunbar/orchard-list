import { test } from "node:test";
import assert from "node:assert/strict";
import { parseConfig } from "./config.js";
test("configuration requires an explicit note and title", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  assert.deepEqual(parseConfig({ id, title: "List" }), { id, title: "List" });
  for (const x of [
    null,
    {},
    { id, title: " " },
    { id, title: "List\nOther" },
    { id: "*", title: "List" },
  ])
    assert.throws(() => parseConfig(x));
});
