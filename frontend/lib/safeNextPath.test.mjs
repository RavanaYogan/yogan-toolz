import assert from "node:assert/strict";
import { test } from "node:test";

import { safeNextPath } from "./safeNextPath.ts";

const SITE = "https://site.test";

const LEAVING = [
  "//evil.com",
  "/\\evil.com",
  "\\\\evil.com",
  "/\\/evil.com",
  "/\t/evil.com",
  "/\n/evil.com",
  "/\r\\evil.com",
  "\t//evil.com",
  "/.//evil.com",
  "/x/..//evil.com",
  "/.\\\\evil.com",
  "/%2e//evil.com",
  "///evil.com",
  "https://evil.com",
  "https:evil.com",
  "javascript:alert(1)",
  "evil.com",
  " /pdf",
  "//[bad",
  "",
  null,
];

for (const next of LEAVING) {
  test(`${JSON.stringify(next)} goes to the home page`, () => {
    assert.equal(safeNextPath(next), "/");
  });
}

for (const next of ["/", "/pdf", "/compress-pdf?level=low#top", "/a%2F%2Fb", "/login?next=//evil.com"]) {
  test(`${next} is kept`, () => {
    assert.equal(safeNextPath(next), next);
  });
}

test("no mix of slashes, dots and blanks leaves the site", () => {
  const pieces = ["/", "\\", ".", "..", "\t", "\n", " ", "%2e", "%5c", "@", ":", "evil.com"];
  const tryAll = (text, depth) => {
    const path = safeNextPath(text);
    assert.equal(new URL(path, SITE).origin, SITE, JSON.stringify(text));
    assert.equal(safeNextPath(path), path, JSON.stringify(text));
    if (depth > 0) pieces.forEach((piece) => tryAll(text + piece, depth - 1));
  };
  tryAll("/", 4);
});
