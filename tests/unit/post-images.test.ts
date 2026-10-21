import { describe, expect, it } from "vitest";
import {
  fitsPostImageBudget,
  postImageExtensionFor,
  postImageObjectPath,
} from "@/features/feed/rules";
import {
  postImageFileSchema,
  postImageFiles,
  postKeptImageIds,
} from "@/features/feed/schemas";
import {
  POST_IMAGE_MAX_BYTES,
  POST_IMAGE_MAX_COUNT,
  POST_IMAGE_MAX_TOTAL_BYTES,
  POST_IMAGE_MIME_TYPES,
} from "@/lib/constants";

const USER_ID = "6f9619ff-8b86-d011-b42d-00cf4fc964ff";

/**
 * The shape required by `post_images_object_path`
 * (supabase/migrations/0028_post_images.sql). It is repeated here on purpose:
 * if this rule and that constraint ever disagree, every upload is refused by
 * the database, and this is the only place that would notice before deploying.
 */
const SQL_PATH_PATTERN = /^[0-9a-f-]{36}\/[A-Za-z0-9_-]{1,64}\.(jpg|png|webp)$/;

describe("postImageExtensionFor", () => {
  it("maps each accepted image type to the extension the bucket allows", () => {
    expect(postImageExtensionFor("image/jpeg")).toBe("jpg");
    expect(postImageExtensionFor("image/png")).toBe("png");
    expect(postImageExtensionFor("image/webp")).toBe("webp");
  });

  it("refuses anything else, including a type that merely starts with image/", () => {
    expect(postImageExtensionFor("image/gif")).toBeNull();
    expect(postImageExtensionFor("image/svg+xml")).toBeNull();
    expect(postImageExtensionFor("application/pdf")).toBeNull();
    expect(postImageExtensionFor("")).toBeNull();
  });

  it("covers exactly the three types the bucket and the constraint list", () => {
    for (const type of POST_IMAGE_MIME_TYPES) {
      expect(postImageExtensionFor(type)).not.toBeNull();
    }
  });
});

describe("postImageObjectPath", () => {
  it("puts the object in the uploader's own folder", () => {
    const path = postImageObjectPath(USER_ID, "abc123", "image/png");
    expect(path).toBe(`${USER_ID}/abc123.png`);
    expect(path?.startsWith(`${USER_ID}/`)).toBe(true);
  });

  it("produces a key the database constraint accepts, for every allowed type", () => {
    for (const type of POST_IMAGE_MIME_TYPES) {
      const path = postImageObjectPath(USER_ID, "0a1b2c3d4e5f", type);
      expect(path).not.toBeNull();
      expect(path).toMatch(SQL_PATH_PATTERN);
    }
  });

  it("refuses a type the bucket would reject, rather than inventing an extension", () => {
    expect(postImageObjectPath(USER_ID, "abc123", "image/gif")).toBeNull();
  });

  it("strips anything that is not safe in an object key", () => {
    const path = postImageObjectPath(USER_ID, "../../etc/passwd", "image/jpeg");
    expect(path).toBe(`${USER_ID}/etcpasswd.jpg`);
    expect(path).not.toContain("..");
    expect(path).not.toContain("/etc/");
  });

  it("returns null when the token is empty after sanitising", () => {
    expect(postImageObjectPath(USER_ID, "../", "image/jpeg")).toBeNull();
    expect(postImageObjectPath(USER_ID, "", "image/jpeg")).toBeNull();
  });

  it("gives two uploads two different keys, so a picture is never a cached one", () => {
    const first = postImageObjectPath(USER_ID, "aaaa", "image/webp");
    const second = postImageObjectPath(USER_ID, "bbbb", "image/webp");
    expect(first).not.toBe(second);
  });
});

describe("postImageFileSchema", () => {
  it("accepts a small JPEG", () => {
    const result = postImageFileSchema.safeParse({ size: 24_000, type: "image/jpeg" });
    expect(result.success).toBe(true);
  });

  it("accepts a file exactly at the limit", () => {
    const result = postImageFileSchema.safeParse({
      size: POST_IMAGE_MAX_BYTES,
      type: "image/png",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a file one byte over the limit", () => {
    const result = postImageFileSchema.safeParse({
      size: POST_IMAGE_MAX_BYTES + 1,
      type: "image/png",
    });
    expect(result.success).toBe(false);
  });

  it("rejects an empty file", () => {
    const result = postImageFileSchema.safeParse({
      size: 0,
      type: "application/octet-stream",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a type that is not on the bucket's allow-list", () => {
    const result = postImageFileSchema.safeParse({ size: 1000, type: "image/svg+xml" });
    expect(result.success).toBe(false);
  });
});

describe("postImageFiles", () => {
  it("reads nothing from a form that carried no picture", () => {
    expect(postImageFiles(new FormData())).toEqual([]);
  });

  it("reads the pictures that were offered", () => {
    const formData = new FormData();
    const first = new File(["a"], "one.png", { type: "image/png" });
    const second = new File(["b"], "two.png", { type: "image/png" });
    formData.append("image", first);
    formData.append("image", second);

    expect(postImageFiles(formData)).toHaveLength(2);
  });

  it("ignores an entry that is not a picture at all", () => {
    const formData = new FormData();
    formData.append("image", "not-a-file");

    expect(postImageFiles(formData)).toEqual([]);
  });
});

describe("postKeptImageIds", () => {
  it("reads nothing when the editor sent no list", () => {
    expect(postKeptImageIds(new FormData())).toEqual([]);
  });

  it("reads the ids that are staying on the post", () => {
    const formData = new FormData();
    formData.set("keepImageIds", "11111111-1111-4111-8111-111111111111,22222222-2222-4222-8222-222222222222");

    expect(postKeptImageIds(formData)).toEqual([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
    ]);
  });

  it("drops anything that is not an id, because the list is a request and not a promise", () => {
    const formData = new FormData();
    formData.set("keepImageIds", "11111111-1111-4111-8111-111111111111,not-an-id");

    expect(postKeptImageIds(formData)).toEqual([
      "11111111-1111-4111-8111-111111111111",
    ]);
  });

  it("does not repeat an id that was sent twice", () => {
    const formData = new FormData();
    formData.set(
      "keepImageIds",
      "11111111-1111-4111-8111-111111111111,11111111-1111-4111-8111-111111111111",
    );

    expect(postKeptImageIds(formData)).toEqual([
      "11111111-1111-4111-8111-111111111111",
    ]);
  });
});

describe("fitsPostImageBudget", () => {
  it("accepts a set of pictures that fits in one request", () => {
    expect(fitsPostImageBudget([POST_IMAGE_MAX_BYTES, POST_IMAGE_MAX_BYTES])).toBe(true);
  });

  it("refuses a set that does not, rather than letting the request fail at the server", () => {
    const tooMuch = Math.ceil(POST_IMAGE_MAX_TOTAL_BYTES / 2) + 1;
    expect(fitsPostImageBudget([tooMuch, tooMuch])).toBe(false);
  });

  it("accepts nothing at all", () => {
    expect(fitsPostImageBudget([])).toBe(true);
  });
});

describe("the number of pictures a post may carry", () => {
  it("is the same number the database enforces", () => {
    // `enforce_post_image_limit` in 0028 refuses the fifth picture.
    expect(POST_IMAGE_MAX_COUNT).toBe(4);
  });
});
