import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  SUPABASE_TOKEN_COOKIE,
  findUserByEmail,
  getSessionCookieOptions,
  getSupabaseConfig,
  signSessionToken,
  supabaseSignIn,
  toPublicUser,
  verifyPassword,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };

    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Please enter both email and password." },
        { status: 400 }
      );
    }

    if (getSupabaseConfig()) {
      const result = await supabaseSignIn(email, password);
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      const response = NextResponse.json({ user: result.user });
      response.cookies.set(
        SUPABASE_TOKEN_COOKIE,
        result.accessToken,
        getSessionCookieOptions(result.expiresIn)
      );
      return response;
    }

    const user = findUserByEmail(email);
    if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password. New here? Create an account." },
        { status: 401 }
      );
    }

    const token = signSessionToken(user.id);
    const response = NextResponse.json({ user: toPublicUser(user) });
    response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return response;
  } catch {
    return NextResponse.json(
      { error: "Could not sign in. Please try again." },
      { status: 500 }
    );
  }
}
