import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";

export default function LoginPage() {
  return (
    <main
      className="flex flex-1 items-center justify-center px-4 py-16"
      style={{
        background:
          "radial-gradient(circle at 14% -8%, var(--accent-soft) 0%, transparent 40%), radial-gradient(circle at 88% 0%, color-mix(in srgb, var(--blue) 18%, white) 0%, transparent 34%), linear-gradient(180deg, var(--bg) 0%, var(--bg-deep) 100%)",
      }}
    >
      <div className="app-card w-full max-w-md p-8">
        <div className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-xs font-bold text-white"
          style={{ background: "var(--accent)" }}
        >
          CB
        </div>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight" style={{ color: "var(--ink)" }}>
          Cash Book
        </h1>
        <p className="mt-2 text-base" style={{ color: "var(--ink-muted)", fontFamily: "var(--font-body)" }}>
          Sign in with your email and password.
        </p>
        <div className="mt-8">
          <Suspense fallback={null}>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
