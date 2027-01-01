import assert from "node:assert/strict";
import { test } from "node:test";

import { toolForLink } from "./homeMatch.ts";

test("a pasted link opens the tool that saves it", () => {
  const links = {
    "https://www.instagram.com/reel/abc/": "instagram-reels-download",
    "https://www.instagram.com/someone/reel/abc/": "instagram-reels-download",
    "https://www.instagram.com/p/abc/?img_index=2": "instagram-post-download",
    "https://pin.it/abc": "pinterest-download",
    "https://in.pinterest.com/pin/123/": "pinterest-download",
    " https://www.threads.com/@someone/post/abc ": "threads-download",
    "https://youtu.be/abc": "youtube-mp3",
  };
  for (const [link, slug] of Object.entries(links)) assert.equal(toolForLink(link), slug, link);
});

test("a link no tool can save finds nothing", () => {
  for (const link of ["", "hello", "https://example.com/reel/abc", "https://www.instagram.com/someone/"]) {
    assert.equal(toolForLink(link), null, link);
  }
});
