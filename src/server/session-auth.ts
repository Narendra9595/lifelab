import crypto from "crypto";
import { cookies } from "next/headers";

export const GUEST_COOKIE_NAME = "lifelab_guest_token";

export async function getOrCreateGuestToken(): Promise<{
  token: string;
  isNew: boolean;
}> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(GUEST_COOKIE_NAME)?.value;
  if (existing && /^[a-f0-9]{32,64}$/.test(existing)) {
    return { token: existing, isNew: false };
  }
  return {
    token: crypto.randomBytes(24).toString("hex"),
    isNew: true,
  };
}

export async function readGuestToken(): Promise<string | null> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(GUEST_COOKIE_NAME)?.value;
  if (existing && /^[a-f0-9]{32,64}$/.test(existing)) {
    return existing;
  }
  return null;
}

export function attachGuestCookie<T extends { cookies: { set: (...args: never[]) => unknown } }>(
  response: T,
  token: string
): T {
  (
    response.cookies as unknown as {
      set: (
        name: string,
        value: string,
        opts: {
          httpOnly: boolean;
          sameSite: "lax";
          secure: boolean;
          path: string;
          maxAge: number;
        }
      ) => void;
    }
  ).set(GUEST_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return response;
}
