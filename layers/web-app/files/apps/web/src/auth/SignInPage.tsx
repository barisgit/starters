import { Button, Field, Input, Notice } from "@__PROJECT__/ui";
import { type FormEvent, useState } from "react";
import { authClient } from "./auth-client";

type Mode = "sign_in" | "sign_up";

const modes = {
  sign_in: { title: "Sign in", submit: "Sign in", other: "sign_up" },
  sign_up: {
    title: "Create account",
    submit: "Create account",
    other: "sign_in",
  },
} as const satisfies Record<
  Mode,
  { title: string; submit: string; other: Mode }
>;

/** Null when signed in, else the message to show. */
async function submit(
  mode: Mode,
  email: string,
  password: string,
): Promise<string | null> {
  try {
    // Both answer a refusal with { data, error }; a failed request throws.
    const { error } =
      mode === "sign_in"
        ? await authClient.signIn.email({ email, password })
        : await authClient.signUp.email({
            email,
            password,
            name: email.split("@")[0] ?? email,
          });
    return error === null ? null : (error.message ?? "Sign-in failed.");
  } catch {
    return "Could not reach the server. Check your connection and try again.";
  }
}

/** Email and password sign-in, with a switch to create an account. */
export function SignInPage() {
  const [mode, setMode] = useState<Mode>("sign_in");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const copy = modes[mode];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    const failure = await submit(
      mode,
      String(form.get("email")),
      String(form.get("password")),
    );
    setPending(false);
    setError(failure);
    // A full load lets the server render read the new session cookie.
    if (failure === null) window.location.assign("/");
  }

  return (
    <div className="flex flex-col gap-4 sm:pt-8">
      <form
        className="panel flex flex-col gap-5 p-6 sm:p-8"
        onSubmit={(event) => void onSubmit(event)}
      >
        <h1 className="font-[650] text-2xl">{copy.title}</h1>
        <div className="flex flex-col gap-4">
          <Field label="Email">
            <Input name="email" type="email" autoComplete="email" required />
          </Field>
          <Field label="Password">
            <Input
              name="password"
              type="password"
              autoComplete={
                mode === "sign_in" ? "current-password" : "new-password"
              }
              minLength={8}
              required
            />
          </Field>
        </div>
        {error !== null && (
          <Notice tone="bad" role="alert">
            {error}
          </Notice>
        )}
        <Button type="submit" loading={pending}>
          {copy.submit}
        </Button>
      </form>
      <Button
        variant="quiet"
        className="self-center"
        onClick={() => {
          setError(null);
          setMode(copy.other);
        }}
      >
        {mode === "sign_in" ? "Create an account instead" : "Sign in instead"}
      </Button>
    </div>
  );
}
