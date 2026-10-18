import { afterEach, describe, expect, it } from "vitest";
import {
  AVATAR_MAX_LABEL,
  avatarExtensionFor,
  avatarObjectPath,
} from "@/features/profiles/rules";
import { avatarFileSchema } from "@/features/profiles/schemas";
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES } from "@/lib/constants";
import { avatarPublicUrl } from "@/lib/supabase/storage";

const USER_ID = "6f9619ff-8b86-d011-b42d-00cf4fc964ff";

/**
 * The shape required by `profiles_avatar_path_owned_folder`
 * (supabase/migrations/0005_profile_avatars.sql). It is repeated here on purpose:
 * if this rule and that constraint ever disagree, every upload is refused by the
 * database, and this is the only place that would notice before deploying.
 */
const SQL_PATH_PATTERN = /^[0-9a-f-]{36}\/[A-Za-z0-9_-]{1,64}\.(jpg|png|webp)$/;

describe("avatarExtensionFor", () => {
  it("maps each accepted image type to the extension the bucket allows", () => {
    expect(avatarExtensionFor("image/jpeg")).toBe("jpg");
    expect(avatarExtensionFor("image/png")).toBe("png");
    expect(avatarExtensionFor("image/webp")).toBe("webp");
  });

  it("refuses anything else, including a type that merely starts with image/", () => {
    expect(avatarExtensionFor("image/gif")).toBeNull();
    expect(avatarExtensionFor("image/svg+xml")).toBeNull();
    expect(avatarExtensionFor("application/pdf")).toBeNull();
    expect(avatarExtensionFor("")).toBeNull();
  });

  it("covers exactly the three types the bucket and the constraints list", () => {
    for (const type of AVATAR_MIME_TYPES) {
      expect(avatarExtensionFor(type)).not.toBeNull();
    }
  });
});

describe("avatarObjectPath", () => {
  it("puts the object in the owner's own folder", () => {
    const path = avatarObjectPath(USER_ID, "abc123", "image/png");
    expect(path).toBe(`${USER_ID}/abc123.png`);
    expect(path?.startsWith(`${USER_ID}/`)).toBe(true);
  });

  it("produces a key the database constraint accepts, for every allowed type", () => {
    for (const type of AVATAR_MIME_TYPES) {
      const path = avatarObjectPath(USER_ID, "0a1b2c3d4e5f", type);
      expect(path).not.toBeNull();
      expect(path).toMatch(SQL_PATH_PATTERN);
    }
  });

  it("refuses a type the bucket would reject, rather than inventing an extension", () => {
    expect(avatarObjectPath(USER_ID, "abc123", "image/gif")).toBeNull();
  });

  it("strips anything that is not safe in an object key", () => {
    const path = avatarObjectPath(USER_ID, "../../etc/passwd", "image/jpeg");
    expect(path).toBe(`${USER_ID}/etcpasswd.jpg`);
    expect(path).not.toContain("..");
    expect(path).not.toContain("/etc/");
  });

  it("returns null when the token is empty after sanitising", () => {
    expect(avatarObjectPath(USER_ID, "../", "image/jpeg")).toBeNull();
    expect(avatarObjectPath(USER_ID, "", "image/jpeg")).toBeNull();
  });

  it("gives two uploads two different keys, so a replacement is never cached", () => {
    const first = avatarObjectPath(USER_ID, "aaaa", "image/webp");
    const second = avatarObjectPath(USER_ID, "bbbb", "image/webp");
    expect(first).not.toBe(second);
  });
});

describe("avatarFileSchema", () => {
  it("accepts a small JPEG", () => {
    const result = avatarFileSchema.safeParse({ size: 24_000, type: "image/jpeg" });
    expect(result.success).toBe(true);
  });

  it("accepts a file exactly at the limit", () => {
    const result = avatarFileSchema.safeParse({ size: AVATAR_MAX_BYTES, type: "image/png" });
    expect(result.success).toBe(true);
  });

  it("rejects a file one byte over the limit and says what the limit is", () => {
    const result = avatarFileSchema.safeParse({
      size: AVATAR_MAX_BYTES + 1,
      type: "image/png",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain(AVATAR_MAX_LABEL);
  });

  it("rejects an empty file, which is what an untouched file input submits", () => {
    const result = avatarFileSchema.safeParse({ size: 0, type: "application/octet-stream" });
    expect(result.success).toBe(false);
  });

  it("rejects a type that is not on the bucket's allow-list", () => {
    const result = avatarFileSchema.safeParse({ size: 1000, type: "image/svg+xml" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain("JPEG");
  });
});

describe("avatarPublicUrl", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalKey;
  });

  it("returns null when the member has no picture", () => {
    expect(avatarPublicUrl(null)).toBeNull();
    expect(avatarPublicUrl(undefined)).toBeNull();
    expect(avatarPublicUrl("")).toBeNull();
  });

  it("returns null when the project is not configured, so the UI falls back to initials", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    expect(avatarPublicUrl(`${USER_ID}/abc.png`)).toBeNull();
  });

  it("builds the public object URL for a configured project", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-key";
    expect(avatarPublicUrl(`${USER_ID}/abc.webp`)).toBe(
      `https://example.supabase.co/storage/v1/object/public/avatars/${USER_ID}/abc.webp`,
    );
  });
});
