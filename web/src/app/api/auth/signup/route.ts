import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  SUPABASE_TOKEN_COOKIE,
  createUser,
  getSessionCookieOptions,
  getSupabaseConfig,
  signSessionToken,
  supabaseSignUp,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string;
      email?: string;
      password?: string;
    };

    const name = (body.name ?? "").trim();
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (name.length < 2) {
      return NextResponse.json(
        { error: "Please enter your full name (at least 2 characters)." },
        { status: 400 }
      );
    }
    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    if (getSupabaseConfig()) {
      const result = await supabaseSignUp(name, email, password);
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      if (!result.accessToken) {
        return NextResponse.json(
          {
            user: result.user,
            requiresEmailConfirmation: true,
            message:
              "Account created! Please check your email inbox to confirm your account, then sign in.",
          },
          { status: 202 }
        );
      }
      const response = NextResponse.json({ user: result.user }, { status: 201 });
      response.cookies.set(
        SUPABASE_TOKEN_COOKIE,
        result.accessToken,
        getSessionCookieOptions(result.expiresIn)
      );
      return response;
    }

    const user = createUser(name, email, password);
    const token = signSessionToken(user.id);
    const response = NextResponse.json({ user }, { status: 201 });
    response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return response;
  } catch (err) {
    if (err instanceof Error && err.message === "EMAIL_EXISTS") {
      return NextResponse.json(
        { error: "An account with this email already exists. Please sign in instead." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Could not create account. Please try again." },
      { status: 500 }
    );
  }
}
