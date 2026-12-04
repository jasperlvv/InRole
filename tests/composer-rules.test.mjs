import assert from "node:assert/strict";
import test from "node:test";
import { mediaSelectionError, pollIssue, draftMedia } from "../src/lib/composer-rules.ts";

test("media selection rejects mixed and excessive attachments before upload", () => {
  const image = { name: "photo.jpg", type: "image/jpeg", size: 1024 };
  const video = { name: "clip.mp4", type: "video/mp4", size: 1024 };
  assert.equal(mediaSelectionError([image, image], []), null);
  assert.equal(mediaSelectionError([video], []), null);
  assert.ok(mediaSelectionError([image, video], []));
  assert.ok(mediaSelectionError([image], [{ kind: "video" }]));
  assert.ok(mediaSelectionError(Array(7).fill(image), []));
  assert.ok(mediaSelectionError([image], Array(6).fill({ kind: "image" })));
  assert.ok(mediaSelectionError([{ ...image, size: 5 * 1024 * 1024 + 1 }], []));
  assert.ok(mediaSelectionError([{ ...video, size: 30 * 1024 * 1024 + 1 }], []));
  assert.ok(mediaSelectionError([{ ...image, size: 0 }], []));
  assert.ok(mediaSelectionError([{ ...image, type: "image/svg+xml" }], []));
});
test("poll validation catches incomplete and normalized duplicate choices", () => {
  assert.equal(pollIssue("你会怎么选？", ["甲", "乙"]), null);
  assert.ok(pollIssue("", ["甲", "乙"]));
  assert.ok(pollIssue("问题", ["甲", ""]));
  assert.ok(pollIssue("问题", ["Ａ", "a"]));
  assert.equal(pollIssue("问题", ["🙂".repeat(60), "乙"]), null);
});
test("restored media retains only owned-route shaped references and never arbitrary URLs", () => {
  const id = "4ffca576-414b-4fa2-a170-80ad4cc9a825";
  const image = { id, url: `/api/v1/community/media/${id}`, kind: "image", width: 100, height: 100 };
  assert.deepEqual(draftMedia([image, image]), [image]);
  assert.deepEqual(draftMedia([{ ...image, url: "https://example.com/track.png" }]), []);
  assert.deepEqual(draftMedia([{ ...image, url: "javascript:alert(1)" }]), []);
  assert.deepEqual(draftMedia(null), []);
  assert.deepEqual(draftMedia([image, { ...image, id: "9ffca576-414b-4fa2-a170-80ad4cc9a825", url: "/api/v1/community/media/9ffca576-414b-4fa2-a170-80ad4cc9a825", kind: "video" }]), []);
});
