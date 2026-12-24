import { test } from "node:test";
import assert from "node:assert/strict";
import { makeServer, command } from "./server.mjs";
test("only supported requests, with literal item arguments", () => {
  assert.deepEqual(command("Add tea, eggs, and milk."), [
    "add",
    "tea",
    "eggs",
    "milk",
  ]);
  assert.deepEqual(command("check off milk"), ["check", "milk"]);
  assert.deepEqual(command("Uncheck salt and pepper"), [
    "uncheck",
    "salt and pepper",
  ]);
  assert.deepEqual(command("What’s left?"), ["list"]);
  for (const x of [
    "login",
    "self-test",
    "delete apples",
    "add tea\ncheck milk",
    "add milk,,tea",
    "add ",
    null,
  ])
    assert.equal(command(x), undefined);
});
test("unauthorized and invalid input never reach the CLI", async (t) => {
  let calls = 0;
  const s = makeServer(
    (a) => a === "Bearer test",
    async (args) => {
      calls++;
      return args.join(" ");
    },
  );
  await new Promise((resolve) => s.listen(0, "127.0.0.1", resolve));
  t.after(() => s.close());
  const post = (a, c) =>
    fetch("http://127.0.0.1:" + s.address().port + "/command", {
      method: "POST",
      headers: { Authorization: a, "Content-Type": "application/json" },
      body: JSON.stringify({ command: c }),
    });
  assert.equal((await post("bad", "list")).status, 401);
  assert.equal((await post("Bearer test", "login")).status, 400);
  assert.equal(calls, 0);
  assert.equal(
    await (await post("Bearer test", "add coffee")).text(),
    "add coffee",
  );
  assert.equal(calls, 1);
});
test("Shortcuts JSON authorization still requires the paired key", async (t) => {
  let calls = 0;
  const s = makeServer(
    (a) => a === "Bearer test",
    async (args) => {
      calls++;
      return args.join(" ");
    },
  );
  await new Promise((resolve) => s.listen(0, "127.0.0.1", resolve));
  t.after(() => s.close());
  const post = (authorization) =>
    fetch("http://127.0.0.1:" + s.address().port + "/command", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command: "list", authorization }),
    });
  for (const bad of [undefined, "wrong", ["Bearer test"]])
    assert.equal((await post(bad)).status, 401);
  assert.equal(calls, 0);
  assert.equal(await (await post("Bearer test")).text(), "list");
  assert.equal(calls, 1);
});
