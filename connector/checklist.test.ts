import { test } from "node:test";
import assert from "node:assert/strict";
import { editChecklist, planChecklist } from "./checklist.js";
const base = "List\n- [ ] Apples\n- [x] Tea";
test("add and toggle preserve unrelated state and are idempotent", () => {
  const next = editChecklist(base, "add", "Milk");
  assert.equal(next, base.replace("Apples", "Apples\n- [ ] Milk"));
  assert.equal(editChecklist(next, "add", "milk"), next);
  const checked = editChecklist(next, "check", "Milk");
  assert.equal(checked, base.replace("Apples", "Apples\n- [x] Milk"));
  assert.equal(editChecklist(checked, "check", "Milk"), checked);
  assert.equal(editChecklist(checked, "uncheck", "Milk"), next);
});
test("refuse ambiguous, missing, multiline or wrong targets", () => {
  assert.throws(() => editChecklist(base + "\n- [ ] Tea", "check", "tea"));
  assert.throws(() => editChecklist(base, "check", "Milk"));
  assert.throws(() => editChecklist(base, "add", "Milk\n- [ ] Tea"));
  assert.throws(() =>
    planChecklist(
      {
        recordName: "other",
        recordType: "Note",
        fields: {},
        recordChangeTag: "v",
      },
      "id",
      "List",
      "add",
      "Milk",
    ),
  );
});
