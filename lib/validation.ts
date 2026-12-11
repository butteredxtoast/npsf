import { NextRequest, NextResponse } from "next/server";
import type { AccessLevel } from "@/types/user";
import type { SidebarCategory, SidebarData, SidebarLink } from "@/types/sidebar";

const VALID_ACCESS_LEVELS: ReadonlySet<string> = new Set<AccessLevel>([
  "active",
  "retired",
  "admin",
]);

const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function isValidEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && EMAIL_REGEX.test(value.trim());
}

export function isValidAccessLevel(value: unknown): value is AccessLevel {
  return typeof value === "string" && VALID_ACCESS_LEVELS.has(value);
}

export function isSafeUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  // Allow relative paths like /dashboard or /resources/routes (but not protocol-relative //evil.com)
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isValidSidebarLink(value: unknown): value is SidebarLink {
  if (!value || typeof value !== "object") return false;
  const link = value as Record<string, unknown>;
  return (
    typeof link.id === "string" &&
    link.id.trim().length > 0 &&
    typeof link.title === "string" &&
    link.title.trim().length > 0 &&
    isSafeUrl(link.url)
  );
}

export function isValidSidebarCategory(value: unknown): value is SidebarCategory {
  if (!value || typeof value !== "object") return false;
  const cat = value as Record<string, unknown>;
  if (typeof cat.id !== "string" || cat.id.trim().length === 0) return false;
  if (typeof cat.title !== "string" || cat.title.trim().length === 0) return false;
  if (cat.links !== undefined) {
    if (!Array.isArray(cat.links) || !cat.links.every(isValidSidebarLink)) {
      return false;
    }
  }
  return true;
}

export function isValidSidebarData(value: unknown): value is SidebarData {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  return Array.isArray(data.categories) && data.categories.every(isValidSidebarCategory);
}

export async function parseJsonBody<T = Record<string, unknown>>(
  req: NextRequest
): Promise<{ body: T; response?: never } | { body?: never; response: NextResponse }> {
  try {
    const body = (await req.json()) as T;
    if (!body || typeof body !== "object") {
      return {
        response: NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 }),
      };
    }
    return { body };
  } catch {
    return {
      response: NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 }),
    };
  }
}
