import assert from "node:assert/strict";
import test from "node:test";
import { parseVideoUrl } from "../src/lib/video";

test("reads the usual YouTube links", () => {
  for (const link of [
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10",
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "m.youtube.com/live/dQw4w9WgXcQ",
  ]) {
    const v = parseVideoUrl(link);
    assert.equal(v?.id, "dQw4w9WgXcQ", link);
    assert.equal(v?.vertical, false);
  }
  assert.equal(parseVideoUrl("https://youtube.com/shorts/dQw4w9WgXcQ")?.vertical, true);
});

test("reads Instagram reel and post links", () => {
  const v = parseVideoUrl("https://www.instagram.com/reels/C8abc_-12/?igsh=x");
  assert.equal(v?.embedUrl, "https://www.instagram.com/reel/C8abc_-12/embed/");
  assert.equal(parseVideoUrl("instagram.com/someone/p/C8abc12")?.provider, "instagram");
});

test("rejects other links", () => {
  for (const link of [
    "",
    "not a link",
    "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/@channel",
    "https://www.instagram.com/someone/",
    "javascript:alert(1)",
  ]) {
    assert.equal(parseVideoUrl(link), null, link);
  }
});
