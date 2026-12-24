import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export function parseConfig(input: unknown) {
  const { id, title } = (input ?? {}) as { id?: unknown; title?: unknown };
  if (
    typeof id !== "string" ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) ||
    typeof title !== "string" ||
    !title.trim() ||
    /[\r\n]/.test(title)
  ) {
    throw new Error("Expected a private note UUID and exact first line");
  }
  return { id, title };
}

export function configuration() {
  try {
    return parseConfig(
      JSON.parse(
        readFileSync(
          join(homedir(), ".config/orchard-list/config.json"),
          "utf8",
        ),
      ),
    );
  } catch {
    throw new Error("Check ~/.config/orchard-list/config.json (see README)");
  }
}
