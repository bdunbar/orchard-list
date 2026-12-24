import { randomBytes } from "node:crypto";
import {
  type CloudKitRecord,
  type RecordUpdate,
} from "./cloudkit/databaseClient.js";
import { prepareNoteTextUpdate } from "./commands/push.js";
import { classifyNoteRecord } from "./notes/decodeNoteRecord.js";
import { buildNoteUpdateFields } from "./notes/encodeNoteRecord.js";
import { parseNoteMarkdown } from "./notes/parseNoteMarkdown.js";
import { renderNoteMarkdown } from "./notes/renderNoteMarkdown.js";

export function editChecklist(markdown: string, action: string, item: string) {
  const label = item.trim();
  if (
    !label ||
    /[\p{Cc}\u2028\u2029\ufffc]/u.test(item) ||
    !["add", "check", "uncheck"].includes(action)
  )
    throw new Error("Expected one plain checklist item");
  const parsed = parseNoteMarkdown(markdown);
  if (
    parsed.status !== "ok" ||
    renderNoteMarkdown(parsed.paragraphs) !== markdown
  )
    throw new Error("Unsupported Markdown");
  const items = parsed.paragraphs.filter((p) => p.kind === "todoList");
  const key = (s: string) => s.trim().normalize().toLowerCase();
  const matches = items.filter((p) => key(p.text) === key(label));
  if (!items.length || matches.length > 1)
    throw new Error("Missing checklist or ambiguous item");
  const existing = matches[0];
  if (action === "add" && !existing) {
    const next = parseNoteMarkdown("- [ ] " + label);
    if (
      next.status !== "ok" ||
      next.paragraphs.length !== 1 ||
      next.paragraphs[0]?.text !== label ||
      next.paragraphs[0].kind !== "todoList"
    )
      throw new Error("Expected plain text");
    const last = items.filter((p) => !p.done).at(-1);
    const index = last
      ? parsed.paragraphs.indexOf(last) + 1
      : parsed.paragraphs.indexOf(items[0]!);
    parsed.paragraphs.splice(index, 0, next.paragraphs[0]);
  } else {
    if (!existing) throw new Error("Item not found");
    existing.done = action === "check";
  }
  return renderNoteMarkdown(parsed.paragraphs);
}

export function planChecklist(
  row: CloudKitRecord,
  id: string,
  title: string,
  action: string,
  item: string,
  ...more: string[]
) {
  if (
    row.recordName !== id ||
    row.recordType !== "Note" ||
    !row.recordChangeTag ||
    row.deleted
  )
    throw new Error("Wrong record or no change tag");
  const note = classifyNoteRecord(row);
  if (
    note.status !== "ok" ||
    note.titleLine !== title ||
    !note.publishable ||
    note.embedSlots.length
  )
    throw new Error("Unsafe target");
  const repair = action === "repair-spacing";
  const expected = repair
    ? note.markdownText
    : [item, ...more].reduce(
        (m, i) => editChecklist(m, action, i),
        note.markdownText,
      );
  if (!repair && expected === note.markdownText) return { expected };
  const desired = parseNoteMarkdown(expected);
  if (desired.status !== "ok") throw new Error("Unsupported edit");
  const entry = {
    file: "checklist",
    recordChangeTag: row.recordChangeTag,
    modificationDate: 0,
  };
  const change = prepareNoteTextUpdate(
    row,
    note.bodyText,
    desired,
    [],
    randomBytes(16),
    entry,
    { refused: [], conflicts: [] },
    true,
  );
  if (repair && desired.text !== note.bodyText)
    throw new Error("Text would change");
  if (repair && change?.status === "unchanged") return { expected };
  if (change?.status !== "ok") throw new Error("Document verification failed");
  const update: RecordUpdate = {
    recordName: id,
    recordType: "Note",
    recordChangeTag: row.recordChangeTag,
    parentRecordName: row.parentRecordName,
    fields: buildNoteUpdateFields(
      row,
      change.payloadBase64,
      desired.text,
      Date.now(),
    ),
  };
  return { expected, update };
}
