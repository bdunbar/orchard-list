import assert from "node:assert/strict";
import { listAccounts } from "./auth/accountStore.js";
import { bindKnownAccount, bindNewFolderAccount } from "./auth/folderAuth.js";
import {
  lookupRecords,
  updateRecords,
  type RecordUpdate,
} from "./cloudkit/databaseClient.js";
import { shoppingList } from "./shopping.js";
import { configuration } from "./config.js";
import * as errors from "./errors.js";

let pending = false;
async function main() {
  const [action, ...labels] = process.argv.slice(2);
  const edit = ["add", "check", "uncheck"].includes(action ?? "");
  if (
    !action ||
    (edit
      ? !labels.length
      : labels.length ||
        !["repair-spacing", "list", "all", "login"].includes(action))
  )
    throw new Error("Use list, all, login, add, check or uncheck");
  const target = configuration();
  const { id } = target;
  const { inspect, change } = shoppingList(target);
  const accounts = await listAccounts();
  if (action !== "login" && accounts.length !== 1)
    throw new Error("Expected one saved account");
  const auth =
    action === "login"
      ? await bindNewFolderAccount({
          interactive: true,
          onStatus: console.error,
        })
      : await bindKnownAccount(accounts[0]!.dsid, { interactive: false });
  assert(
    (!accounts.length ||
      (accounts.length === 1 && auth.dsid === accounts[0]!.dsid)) &&
      auth.ckdatabasewsUrl,
  );
  const args = [
    auth.session,
    auth.ckdatabasewsUrl,
    auth.dsid,
    "private",
    { zoneName: "Notes" },
  ] as const;
  async function get() {
    const rows = await lookupRecords(...args, [id]);
    assert(rows.length === 1);
    return rows[0]!;
  }
  async function send(update: RecordUpdate) {
    assert(update.recordName === id && update.recordChangeTag);
    pending = true;
    const results = await updateRecords(...args, [update]);
    assert(results.length === 1);
    const result = results[0]!;
    if (!result.ok) {
      pending = false;
      return result.serverErrorCode;
    }
    return "ok";
  }
  if (action === "repair-spacing")
    return console.log(await change(action, [""], get, send));
  if (edit) return console.log(await change(action, labels, get, send));
  const row = await get();
  const before = inspect(row);
  if (action === "login") return console.log("Sign-in verified");
  if (action === "list" || action === "all")
    return console.log(
      JSON.stringify(
        before.items.filter((i) => action === "all" || !i.checked),
      ),
    );
}
main().catch((e) => {
  if (pending)
    console.error(
      "Write outcome uncertain. Read the list before further edits.",
    );
  if (
    [
      errors.AuthenticationExpiredError,
      errors.SilentReauthFailedError,
      errors.InteractiveSignInRefusedError,
      errors.MissingSessionFileError,
      errors.CorruptSessionFileError,
    ].some((t) => e instanceof t)
  )
    console.error("Apple sign-in needed. Run login.");
  else
    console.error(
      [
        "Check ~/.config/orchard-list/config.json (see README)",
        "Item not found",
        "Missing checklist or ambiguous item",
        "Target changed",
        "Repeated conflict",
        "Document verification failed",
        "Unsupported Markdown",
        "Expected one plain checklist item",
        "Expected plain text",
        "Unsafe backup directory",
        "Write rejected",
        "Expected one saved account",
        "Readback mismatch",
      ].includes(e.message)
        ? e.message
        : "Stopped. Check connectivity, account and note format.",
    );
  process.exitCode = 1;
});
