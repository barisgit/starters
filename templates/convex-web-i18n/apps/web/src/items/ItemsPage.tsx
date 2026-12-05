import { api } from "@__PROJECT__/backend/convex/_generated/api";
import type { Doc } from "@__PROJECT__/backend/convex/_generated/dataModel";
import { itemStatuses, itemTitleMaxLength } from "@__PROJECT__/domain";
import { itemStatusKeys } from "@__PROJECT__/i18n";
import { Badge, Button, Field, Input } from "@__PROJECT__/ui";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { useSuspenseQuery } from "@tanstack/react-query";
import { type FormEvent, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { authClient } from "../auth/auth-client";
import { errorMessage } from "../shell/errors";
import { Page } from "../shell/Page";

async function signOut() {
  await authClient.signOut();
  window.location.assign("/sign-in");
}

function NewItemForm() {
  const { t } = useTranslation(["items", "common"]);
  const create = useConvexMutation(api.items.create);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    try {
      await create({ title: String(new FormData(form).get("title")) });
      form.reset();
      setError(null);
    } catch (failure) {
      setError(errorMessage(failure, t("common:error.retry")));
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => void onSubmit(event)}
    >
      <Field
        label={t("items.new.label")}
        className="flex-1"
        error={error ?? undefined}
      >
        {(control) => (
          <Input
            {...control}
            name="title"
            maxLength={itemTitleMaxLength}
            required
          />
        )}
      </Field>
      <Button type="submit" variant="primary" loading={pending}>
        {t("items.new.submit")}
      </Button>
    </form>
  );
}

function ItemRow({ item }: { item: Doc<"items"> }) {
  const { t } = useTranslation(["items", "common"]);
  const setStatus = useConvexMutation(api.items.setStatus);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const status = itemStatuses[item.status];

  async function onChangeStatus() {
    setPending(true);
    setError(null);
    try {
      await setStatus({ id: item._id, status: status.next });
    } catch (failure) {
      setError(errorMessage(failure, t("common:error.retry")));
    } finally {
      setPending(false);
    }
  }

  return (
    <li className="flex flex-wrap items-center gap-2 px-3 py-2">
      <span className="flex-1 truncate">{item.title}</span>
      <Badge tone={status.tone}>{t(itemStatusKeys[item.status].label)}</Badge>
      <Button size="sm" loading={pending} onClick={() => void onChangeStatus()}>
        {t(itemStatusKeys[status.next].action)}
      </Button>
      {error !== null && (
        <p role="alert" className="w-full text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

function ItemList() {
  const { t } = useTranslation("items");
  const { data } = useSuspenseQuery(convexQuery(api.items.list, {}));
  if (data.length === 0)
    return <p className="text-fg-subtle">{t("items.list.empty")}</p>;
  return (
    <ul
      aria-label={t("items.list.label")}
      className="divide-y divide-line rounded-lg border border-line bg-surface"
    >
      {data.map((item) => (
        <ItemRow key={item._id} item={item} />
      ))}
    </ul>
  );
}

/** The signed-in user's Items: the canonical path every feature copies. */
export function ItemsPage() {
  const { t } = useTranslation("items");
  return (
    <Page
      title={t("items.title")}
      actions={
        <Button variant="quiet" onClick={() => void signOut()}>
          {t("items.signOut")}
        </Button>
      }
    >
      <NewItemForm />
      <Suspense
        fallback={<p className="text-fg-subtle">{t("items.list.loading")}</p>}
      >
        <ItemList />
      </Suspense>
    </Page>
  );
}
