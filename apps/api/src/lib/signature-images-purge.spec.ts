import { describe, expect, it } from "vitest";

import {
  purgeSignatureImages,
  type SignatureImageStore,
} from "./signature-images-purge";

function memoryStore(
  buckets: Record<string, string[]>,
  pageSize = 2,
): SignatureImageStore & {
  objects: Record<string, string[]>;
  prefixes: string[];
} {
  const objects = Object.fromEntries(
    Object.entries(buckets).map(([name, keys]) => [name, [...keys]]),
  );
  return {
    objects,
    prefixes: [],
    async list(bucket, continuationToken) {
      const keys = (objects[bucket] ?? []).filter((key) =>
        key.startsWith("signatures/"),
      );
      const start = continuationToken ? Number(continuationToken) : 0;
      const end = start + pageSize;
      return {
        keys: keys.slice(start, end),
        nextToken: end < keys.length ? String(end) : undefined,
      };
    },
    async remove(bucket, key) {
      objects[bucket] = (objects[bucket] ?? []).filter((item) => item !== key);
    },
  };
}

describe("purgeSignatureImages", () => {
  it("deletes every object under signatures/ in each bucket and nothing else", async () => {
    const store = memoryStore(
      {
        media: [
          "signatures/lab-a-org1/m1.png",
          "signatures/lab-a-org1/m2.png",
          "signatures/lab-b-org2/m3.png",
          "avatars/user_1",
          "organization-logos/lab-a-org1/1-x",
        ],
        documents: [
          "signatures/lab-a-org1/m4.png",
          "org/lab-a-org1/2026/jobs/1/label.pdf",
        ],
      },
      100,
    );
    const lines: string[] = [];

    const removed = await purgeSignatureImages(store, ["media", "documents"], {
      log: (line) => lines.push(line),
    });

    expect(removed).toBe(4);
    expect(store.objects.media).toEqual([
      "avatars/user_1",
      "organization-logos/lab-a-org1/1-x",
    ]);
    expect(store.objects.documents).toEqual([
      "org/lab-a-org1/2026/jobs/1/label.pdf",
    ]);
    expect(lines).toEqual([
      "  media: 3 signature images deleted",
      "  documents: 1 signature image deleted",
    ]);
  });

  it("a dry run counts and deletes nothing", async () => {
    const store = memoryStore({
      media: ["signatures/a/1.png", "signatures/a/2.png", "avatars/u"],
    });

    expect(await purgeSignatureImages(store, ["media"], { dryRun: true })).toBe(
      2,
    );
    expect(store.objects.media).toHaveLength(3);
  });

  it("a second run finds nothing, and one bucket named twice is swept once", async () => {
    const store = memoryStore({ shared: ["signatures/a/1.png", "x"] });

    expect(await purgeSignatureImages(store, ["shared", "shared"])).toBe(1);
    expect(await purgeSignatureImages(store, ["shared", "shared"])).toBe(0);
    expect(store.objects.shared).toEqual(["x"]);
  });

  it("never deletes a key the store returned outside the prefix", async () => {
    const removedKeys: string[] = [];
    const store: SignatureImageStore = {
      async list() {
        return {
          keys: ["signatures/a/1.png", "signatures-other/b.png", "avatars/u"],
          nextToken: undefined,
        };
      },
      async remove(_bucket, key) {
        removedKeys.push(key);
      },
    };

    await purgeSignatureImages(store, ["media"]);

    expect(removedKeys).toEqual(["signatures/a/1.png"]);
  });
});
