import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
const dir = homedir() + "/.local/share/orchard-list/";
const cli = fileURLToPath(
  new URL("../.engine/dist/shopping-list.js", import.meta.url),
);
const page = readFileSync(new URL("index.html", import.meta.url));
const exec = promisify(execFile);
function authorized(header = "") {
  if (!/^Bearer [a-f0-9]{64}$/.test(header)) return false;
  for (const who of ["primary", "secondary"]) {
    try {
      const token = readFileSync(dir + who + ".key");
      if (
        token.length === 64 &&
        timingSafeEqual(token, Buffer.from(header.slice(7)))
      )
        return true;
    } catch {}
  }
  return false;
}
export function command(text) {
  if (
    typeof text !== "string" ||
    text.length > 500 ||
    /[\p{Cc}\u2028\u2029]/u.test(text)
  )
    return;
  const input = text
    .trim()
    .replace(/[.!?]$/, "")
    .trim();
  if (
    /^(list|show (the |my )?(shopping )?list|what['’]?s (left|on (the |my )?(shopping )?list))$/i.test(
      input,
    )
  )
    return ["list"];
  const match = /^(add|check off|check|uncheck) (.+)$/i.exec(input);
  if (!match) return;
  const verb = match[1].toLowerCase().split(" ")[0];
  const items = match[2]
    .replace(/ to (the |my )?shopping list$/i, "")
    .split(/,\s*(?:and\s+)?/i)
    .map((x) => x.trim());
  if (items.length > 12 || items.some((x) => !x || x.length > 100)) return;
  return [verb, ...items];
}
export async function run(args) {
  const { stdout } = await exec(process.execPath, [cli, ...args], {
    env: { ...process.env, ORCHARD_LOCAL: "1" },
    timeout: 120000,
    maxBuffer: 65536,
  });
  if (args[0] === "list")
    return (
      JSON.parse(stdout)
        .map((x) => x.text)
        .join("\n") || "Nothing left to buy."
    );
  if (!["Verified", "Already in requested state"].includes(stdout.trim()))
    throw Error();
  return stdout.trim() + " — " + args.slice(1).join(", ");
}
export function makeServer(auth = authorized, invoke = run) {
  let busy = false;
  return createServer({ requestTimeout: 10000 }, async (req, res) => {
    const start = Date.now();
    const route =
      req.url === "/command" ? "command" : req.url === "/" ? "page" : "other";
    console.info(route, "received");
    res.once("finish", () =>
      console.info(route, "HTTP", res.statusCode, Date.now() - start, "ms"),
    );
    res.once("close", () => {
      if (!res.writableFinished) console.warn(route, "client disconnected");
    });
    function send(code, text, type = "text/plain") {
      res.writeHead(code, {
        "Content-Type": type + "; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy":
          "default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      });
      res.end(text);
    }
    if (req.method === "GET" && req.url === "/")
      return send(200, page, "text/html");
    if (req.method !== "POST" || req.url !== "/command")
      return send(404, "Unknown request");
    if (req.headers["content-type"]?.split(";")[0] !== "application/json")
      return send(415, "JSON required");
    let args;
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 2048) return send(413, "Too long");
      }
      const body = JSON.parse(raw);
      const credential = req.headers.authorization ?? body?.authorization;
      if (typeof credential !== "string" || !auth(credential.trim()))
        return send(401, "Pair this phone again.");
      args = command(body.command);
    } catch {}
    if (!args)
      return send(
        400,
        "Try add coffee, check off coffee, uncheck coffee or list.",
      );
    if (busy) return send(409, "List busy. Try again shortly.");
    busy = true;
    try {
      send(200, await invoke(args));
    } catch (e) {
      console.warn(
        e.stderr?.includes("Apple sign-in needed")
          ? "Apple sign-in needed"
          : e.killed
            ? "Connector timeout"
            : "Connector failed",
      );
      send(
        503,
        "Could not verify. Check Apple Notes before retrying. Check sign-in on the host.",
      );
    } finally {
      busy = false;
    }
  });
}
if (import.meta.main) {
  process.umask(0o077);
  makeServer().listen(39179, "127.0.0.1");
}
