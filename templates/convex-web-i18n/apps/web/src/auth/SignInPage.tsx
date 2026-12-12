import { Button, Field, Input, Notice } from "@__PROJECT__/ui";
import type { ParseKeys, TFunction } from "i18next";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { authClient } from "./auth-client";

type Mode = "sign_in" | "sign_up";

const modes = {
  sign_in: {
    title: "auth.signIn.title",
    submit: "auth.signIn.submit",
    switch: "auth.signIn.switch",
    other: "sign_up",
  },
  sign_up: {
    title: "auth.signUp.title",
    submit: "auth.signUp.submit",
    switch: "auth.signUp.switch",
    other: "sign_in",
  },
} as const satisfies Record<
  Mode,
  {
    title: ParseKeys<"auth">;
    submit: ParseKeys<"auth">;
    switch: ParseKeys<"auth">;
    other: Mode;
  }
>;

// Better Auth's codes for the failures a reader can fix; other failures show
// the server's message, which is written for users but only in English.
const errorKeys: Readonly<Record<string, ParseKeys<"auth">>> = {
  INVALID_EMAIL_OR_PASSWORD: "auth.error.invalidCredentials",
  USER_ALREADY_EXISTS: "auth.error.userExists",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "auth.error.userExists",
};

async function submit(
  mode: Mode,
  email: string,
  password: string,
  t: TFunction<"auth">,
): Promise<string | null> {
  // Both answer with { data, error } rather than throwing.
  const { error } =
    mode === "sign_in"
      ? await authClient.signIn.email({ email, password })
      : await authClient.signUp.email({
          email,
          password,
          name: email.split("@")[0] ?? email,
        });
  if (error === null) return null;
  const key = error.code === undefined ? undefined : errorKeys[error.code];
  if (key !== undefined) return t(key);
  return error.message ?? t("auth.error.failed");
}

/** Email and password sign-in, with a switch to create an account. */
export function SignInPage() {
  const { t } = useTranslation("auth");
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
      t,
    );
    setPending(false);
    setError(failure);
    // A full load lets the server render read the new session cookie.
    if (failure === null) window.location.assign("/");
  }

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-4 sm:pt-8">
      <form
        className="flex flex-col gap-5 rounded-lg border border-line bg-surface p-6 sm:p-8"
        onSubmit={(event) => void onSubmit(event)}
      >
        <h1 className="font-semibold text-2xl tracking-tight">
          {t(copy.title)}
        </h1>
        <div className="flex flex-col gap-4">
          <Field label={t("auth.field.email")}>
            {(control) => (
              <Input
                {...control}
                name="email"
                type="email"
                autoComplete="email"
                required
              />
            )}
          </Field>
          <Field label={t("auth.field.password")}>
            {(control) => (
              <Input
                {...control}
                name="password"
                type="password"
                autoComplete={
                  mode === "sign_in" ? "current-password" : "new-password"
                }
                minLength={8}
                required
              />
            )}
          </Field>
        </div>
        {error !== null && (
          <Notice tone="danger" role="alert">
            {error}
          </Notice>
        )}
        <Button type="submit" variant="primary" size="lg" loading={pending}>
          {t(copy.submit)}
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
        {t(copy.switch)}
      </Button>
    </div>
  );
}
