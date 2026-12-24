import { randomUUID } from "node:crypto";
import { mkdir, writeFile, lstat } from "node:fs/promises";
import { join } from "node:path";
import { CONFIG_DIR } from "./configDir.js";
import { classifyNoteRecord } from "./notes/decodeNoteRecord.js";
import { parseNoteMarkdown } from "./notes/parseNoteMarkdown.js";
import { planChecklist } from "./checklist.js";
import type {
  CloudKitRecord,
  RecordUpdate,
} from "./cloudkit/databaseClient.js";

export function shoppingList({ id, title }: { id: string; title: string }) {
  function inspect(row: CloudKitRecord) {
    if (
      row.recordName !== id ||
      row.recordType !== "Note" ||
      row.deleted ||
      !row.recordChangeTag
    )
      throw new Error("Unexpected record");
    const note = classifyNoteRecord(row);
    if (
      note.status !== "ok" ||
      note.titleLine !== title ||
      note.embedSlots.length ||
      !note.publishable
    )
      throw new Error("Unexpected content");
    const parsed = parseNoteMarkdown(note.markdownText);
    if (parsed.status !== "ok") throw new Error("Unexpected format");
    const items = parsed.paragraphs
      .filter((p) => p.kind === "todoList")
      .map((p) => ({ text: p.text, checked: !!p.done }));
    return { markdown: note.markdownText, items };
  }

  async function backup(row: CloudKitRecord, markdown: string) {
    const dir = join(CONFIG_DIR, "orchard-backups");
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const st = await lstat(dir);
    if (!st.isDirectory() || st.uid !== process.getuid?.() || st.mode & 0o077)
      throw new Error("Unsafe backup directory");
    const path = join(dir, Date.now() + "-" + randomUUID() + ".json");
    await writeFile(
      path,
      JSON.stringify({
        id,
        tag: row.recordChangeTag,
        markdown,
        body: row.fields.TextDataEncrypted?.value,
      }),
      { mode: 0o600, flag: "wx", flush: true },
    );
  }

  function targets(
    items: { text: string; checked: boolean }[],
    labels: string[],
  ) {
    const keys = labels.map((s) => s.trim().normalize().toLowerCase());
    return JSON.stringify(
      items.filter((p) =>
        keys.includes(p.text.trim().normalize().toLowerCase()),
      ),
    );
  }

  async function change(
    action: string,
    labels: string[],
    get: () => Promise<CloudKitRecord>,
    send: (update: RecordUpdate) => Promise<string>,
    save = backup,
  ) {
    if (!labels.length) throw new Error("Missing items");
    let initial: string | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      const row = await get();
      const before = inspect(row);
      const state = targets(before.items, labels);
      if (initial !== undefined && initial !== state)
        throw new Error("Target changed");
      initial = state;
      const plan = planChecklist(
        row,
        id,
        title,
        action,
        labels[0]!,
        ...labels.slice(1),
      );
      if (!plan.update) return "Already in requested state";
      await save(row, before.markdown);
      const result = await send(plan.update);
      if (result === "CONFLICT") continue;
      if (result !== "ok") throw new Error("Write rejected");
      if (inspect(await get()).markdown !== plan.expected)
        throw new Error("Readback mismatch");
      return "Verified";
    }
    throw new Error("Repeated conflict");
  }
  return { inspect, change };
}
