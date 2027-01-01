import assert from "node:assert/strict";
import { test } from "node:test";

import { toolForLink, toolsForFile } from "./homeMatch.ts";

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

test("a file is matched by its type, or by its name when the browser gives no type", () => {
  const first = (name, type = "") => toolsForFile({ name, type })[0];
  assert.equal(first("contract.pdf", "application/pdf"), "compress-pdf");
  assert.equal(first("IMG_0001.HEIC"), "remove-background");
  assert.equal(first("clip.mov", "video/quicktime"), "trim-video");
  assert.equal(first("note.m4a"), "cut-audio");
  assert.equal(first("book.epub", "application/epub+zip"), "epub-to-pdf");
  assert.equal(first("photos.zip", "application/x-zip-compressed"), "zip-to-pdf");
  assert.equal(first("table.csv", "text/csv"), "csv-to-pdf");
  assert.equal(first("unknown.xyz"), "files-to-zip");
});
