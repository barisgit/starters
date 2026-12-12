import { api } from "@__PROJECT__/backend/convex/_generated/api";
import type { Doc } from "@__PROJECT__/backend/convex/_generated/dataModel";
import { itemStatuses, itemTitleMaxLength } from "@__PROJECT__/domain";
import { itemStatusKeys } from "@__PROJECT__/i18n";
import { Badge, Button, Field, Input } from "@__PROJECT__/ui";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CircleAlert, ListTodo, Plus } from "lucide-react";
import { type FormEvent, type ReactNode, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorMessage } from "../shell/errors";
import { Page } from "../shell/Page";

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
      className="flex items-start gap-2 border-line border-b p-4 sm:p-5"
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
      {/* Aligns with the input under the label: label height plus its gap. */}
      <Button
        type="submit"
        variant="primary"
        loading={pending}
        className="mt-6"
      >
        {!pending && <Plus aria-hidden="true" />}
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
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
      <span className="min-w-0 basis-full break-words sm:flex-1 sm:basis-0">
        {item.title}
      </span>
      <Badge tone={status.tone}>{t(itemStatusKeys[item.status].label)}</Badge>
      <Button
        size="sm"
        className="ml-auto sm:ml-0"
        loading={pending}
        onClick={() => void onChangeStatus()}
      >
        {t(itemStatusKeys[status.next].action)}
      </Button>
      {error !== null && (
        <p role="alert" className="flex basis-full gap-1.5 text-danger text-sm">
          <CircleAlert
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0"
          />
          {error}
        </p>
      )}
    </li>
  );
}

function ListMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center text-fg-muted">
      {children}
    </div>
  );
}

function ItemList() {
  const { t } = useTranslation("items");
  const { data } = useSuspenseQuery(convexQuery(api.items.list, {}));
  if (data.length === 0)
    return (
      <ListMessage>
        <ListTodo aria-hidden="true" className="size-6 text-fg-subtle" />
        <p>{t("items.list.empty")}</p>
      </ListMessage>
    );
  return (
    <ul aria-label={t("items.list.label")} className="divide-y divide-line">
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
    <Page title={t("items.title")}>
      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        <NewItemForm />
        <Suspense
          fallback={
            <ListMessage>
              <p>{t("items.list.loading")}</p>
            </ListMessage>
          }
        >
          <ItemList />
        </Suspense>
      </div>
    </Page>
  );
}
