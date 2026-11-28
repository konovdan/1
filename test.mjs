import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";

async function waitForServer(url, attempts = 20) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const reply = await fetch(url);
      if (reply.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Server did not start");
}

test("timeout falls back to manual review", async () => {
  const port = 31000 + (process.pid % 1000);
  const server = spawn(process.execPath, ["server.mjs"], {
    cwd: new URL(".", import.meta.url),
    env: { ...process.env, PORT: String(port) },
    stdio: "ignore",
  });

  try {
    const baseUrl = `http://127.0.0.1:${port}`;
    await waitForServer(baseUrl);

    const startedAt = Date.now();
    const reply = await fetch(`${baseUrl}/api/triage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "[timeout] доставка" }),
    });

    assert.equal(reply.status, 200);
    assert.deepEqual(await reply.json(), {
      status: "manual_review",
      topic: null,
      draft: null,
    });
    assert.ok(Date.now() - startedAt < 900);

    const emptyReply = await fetch(`${baseUrl}/api/triage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "   " }),
    });
    assert.equal(emptyReply.status, 400);
    assert.deepEqual(await emptyReply.json(), { status: "invalid_input" });

    const malformedReply = await fetch(`${baseUrl}/api/triage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });
    assert.equal(malformedReply.status, 400);
    assert.deepEqual(await malformedReply.json(), { status: "invalid_input" });

    const badJsonReply = await fetch(`${baseUrl}/api/triage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "[bad-json]" }),
    });
    assert.equal(badJsonReply.status, 200);
    assert.deepEqual(await badJsonReply.json(), {
      status: "manual_review",
      topic: null,
      draft: null,
    });

    const readyReply = await fetch(`${baseUrl}/api/triage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "вопрос про доставку" }),
    });
    assert.equal(readyReply.status, 200);
    assert.deepEqual(await readyReply.json(), {
      status: "ready",
      topic: "delivery",
      draft: "Спасибо за обращение. Уточним детали заявки.",
    });
  } finally {
    server.kill("SIGTERM");
  }
});
