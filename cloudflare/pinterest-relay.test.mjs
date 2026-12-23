import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import relay from "./pinterest-relay.js";

const SECRET = "a-test-secret";
const PATH = "/videos/mc/720p/12/83/f0/a.mp4";
const realFetch = globalThis.fetch;
let asked;

function link({ path = PATH, signedPath = path, lifetime = 60, secret = SECRET } = {}) {
  const expires = Math.floor(Date.now() / 1000) + lifetime;
  const signature = createHmac("sha256", secret).update(`${signedPath}:${expires}`).digest("hex");
  return `https://relay.test${path}?expires=${expires}&signature=${signature}`;
}

const ask = (url, init, env = { RELAY_SECRET: SECRET }) => relay.fetch(new Request(url, init), env);

beforeEach(() => {
  asked = [];
  globalThis.fetch = async (url) => {
    asked.push(url);
    return new Response("video", { headers: { "Content-Type": "video/mp4", "Content-Length": "5", "Set-Cookie": "a=b" } });
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("a signed link gets the video, for any site to read", async () => {
  const response = await ask(link());

  assert.equal(response.status, 200);
  assert.equal(await response.text(), "video");
  assert.deepEqual(asked, [`https://v1.pinimg.com${PATH}`]);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "*");
  assert.equal(response.headers.get("Content-Length"), "5");
  assert.equal(response.headers.get("Set-Cookie"), null);
});

const refused = {
  "no signature": `https://relay.test${PATH}`,
  "a signature that is not hex": `https://relay.test${PATH}?expires=99999999999&signature=zz-!`,
  "an expired link": link({ lifetime: -1 }),
  "another secret": link({ secret: "guess" }),
  "another file": link({ path: "/videos/other.mp4", signedPath: PATH }),
  "a longer lifetime": link().replace(/expires=\d+/, "expires=99999999999"),
};
for (const [what, url] of Object.entries(refused)) {
  test(`${what} is refused without asking Pinterest`, async () => {
    assert.equal((await ask(url)).status, 403);
    assert.deepEqual(asked, []);
  });
}

test("a path can not lead to another server", async () => {
  for (const path of ["//evil.test/a.mp4", "/@evil.test/a.mp4", "/.evil.test/a.mp4"]) await ask(link({ path }));

  assert.equal(asked.length, 3);
  for (const url of asked) assert.equal(new URL(url).host, "v1.pinimg.com");
});

test("nothing works without the secret, or with another method", async () => {
  assert.equal((await ask(link({ secret: "x" }), {}, {})).status, 500);
  assert.equal((await ask(link(), { method: "POST" })).status, 405);
  assert.deepEqual(asked, []);
});

test("a redirect or an error from Pinterest is not passed on", async () => {
  globalThis.fetch = async () => new Response(null, { status: 302, headers: { Location: "https://evil.test/" } });

  const response = await ask(link());

  assert.equal(response.status, 502);
  assert.equal(response.headers.get("Location"), null);
});
