import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import {
  buildInitialNoteDocument,
  encodeNoteDocument,
} from "./notes/noteDocument.js";
import { compressNoteDocument } from "./notes/noteText.js";
import { parseNoteMarkdown } from "./notes/parseNoteMarkdown.js";
import { reconcileNoteFormat } from "./notes/formatReconcile.js";
import { shoppingList } from "./shopping.js";
const id = "00000000-0000-4000-8000-000000000001";
const title = "List";
const { change, inspect } = shoppingList({ id, title });
const testLabel = "Tea";
import type {
  CloudKitRecord,
  RecordUpdate,
} from "./cloudkit/databaseClient.js";
const original = title + "\n\n- [ ] Apples\n- [x] **Milk**\n\nOther text";
function seed(md = original, tag = "1"): CloudKitRecord {
  const parsed = parseNoteMarkdown(md);
  assert(parsed.status === "ok");
  const replica = randomBytes(16);
  const doc = buildInitialNoteDocument(parsed.text, replica);
  assert(reconcileNoteFormat(doc, parsed.paragraphs, replica).ok);
  return {
    recordName: id,
    recordType: "Note",
    recordChangeTag: tag,
    fields: {
      TextDataEncrypted: {
        type: "ENCRYPTED_BYTES",
        value: compressNoteDocument(encodeNoteDocument(doc)).toString("base64"),
      },
    },
  };
}
function fixture() {
  let row = seed();
  const backups: string[] = [];
  const save = async (_: CloudKitRecord, m: string) => {
    backups.push(m);
  };
  const get = async () => row;
  const send = async (u: RecordUpdate) => {
    assert.equal(u.recordChangeTag, row.recordChangeTag);
    row = seedFromUpdate(row, u);
    return "ok";
  };
  return {
    save,
    get,
    send,
    backups,
    replace: (m: string) => {
      row = seed(m, "2");
    },
  };
}
function seedFromUpdate(row: CloudKitRecord, u: RecordUpdate) {
  return {
    ...row,
    recordChangeTag: String(Number(row.recordChangeTag) + 1),
    fields: {
      TextDataEncrypted: {
        type: "ENCRYPTED_BYTES",
        value: u.fields.TextDataEncrypted!.value,
      },
    },
  };
}
test("real document round trip, reopen, no duplicate", async () => {
  const { get, send, save, backups } = fixture();
  for (const action of ["add", "check", "add"]) {
    assert.equal(
      await change(action, [testLabel], get, send, save),
      "Verified",
    );
    if (action === "add")
      assert.equal(
        inspect(await get()).items.find((x) => x.text === testLabel)?.checked,
        false,
      );
  }
  assert.equal(backups.length, 3);
});
test("batch reopens checked items and leaves unchecked matches alone", async () => {
  const { get, send, save, backups } = fixture();
  await change("add", ["milk", "Apples", "Eggs"], get, send, save);
  assert.equal(
    inspect(await get()).markdown,
    original.replace("**Milk**", "**Milk**\n- [ ] Eggs").replace("[x]", "[ ]"),
  );
  await change("add", ["Milk"], get, send, save);
  assert.equal(backups.length, 1);
});
test("conflict re-reads and preserves an unrelated change", async () => {
  const f = fixture();
  let n = 0;
  await change(
    "add",
    ["Eggs"],
    f.get,
    async (u) => {
      if (n++ === 0) {
        f.replace(original.replace("Apples", "Pears"));
        return "CONFLICT";
      }
      return f.send(u);
    },
    f.save,
  );
  assert.equal(f.backups.length, 2);
  assert(inspect(await f.get()).markdown.includes("Pears"));
});
test("stop on target change, backup failure, or lost response", async () => {
  const f = fixture();
  await assert.rejects(
    change(
      "add",
      ["Milk"],
      f.get,
      async () => {
        f.replace(original.replace("Milk", "Tea"));
        return "CONFLICT";
      },
      f.save,
    ),
    /Target changed/,
  );
  let writes = 0;
  const lost = async () => {
    writes++;
    throw Error("lost");
  };
  await assert.rejects(
    change("add", ["Eggs"], f.get, lost, async () => {
      throw Error("disk");
    }),
    /disk/,
  );
  assert.equal(writes, 0);
  await assert.rejects(change("add", ["Eggs"], f.get, lost, f.save), /lost/);
  assert.equal(writes, 1);
});

import { decodeNoteString } from "./notes/noteText.js";
test("repair preserves checklist content and check IDs, and subsequent appends get distinct paragraph IDs", async () => {
  const f = fixture();
  async function identities() {
    const row = await f.get();
    const doc = decodeNoteString(
      Buffer.from(String(row.fields.TextDataEncrypted!.value), "base64"),
    );
    return doc.attributeRun.flatMap((r) =>
      r.paragraphStyle?.todo
        ? [
            {
              item: Buffer.from(r.paragraphStyle.todo.todoUUID).toString("hex"),
              paragraph: Buffer.from(r.paragraphStyle.uuid).toString("hex"),
            },
          ]
        : [],
    );
  }
  const before = await identities();
  assert.equal(
    await change("repair-spacing", [""], f.get, f.send, f.save),
    "Verified",
  );
  assert.equal(inspect(await f.get()).markdown, original);
  const fixed = await identities();
  assert.deepEqual(
    fixed.map((x) => x.item),
    before.map((x) => x.item),
  );
  assert.equal(
    await change("repair-spacing", [""], f.get, f.send, f.save),
    "Already in requested state",
  );
  await change("add", ["Kiwi", "Mango"], f.get, f.send, f.save);
  const after = await identities();
  assert(after.every((x) => x.paragraph.length === 32));
  assert.equal(new Set(after.map((x) => x.paragraph)).size, 4);
});
