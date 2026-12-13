import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { useSuspenseQuery } from "@tanstack/react-query";
import { api } from "@__PROJECT__/backend/convex/_generated/api";
import type { Doc } from "@__PROJECT__/backend/convex/_generated/dataModel";
import { itemStatuses, itemTitleMaxLength } from "@__PROJECT__/domain";
import { itemStatusKeys } from "@__PROJECT__/i18n";
import { Badge, Button, Field, Input, Notice } from "@__PROJECT__/ui";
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
        <Input name="title" maxLength={itemTitleMaxLength} required />
      </Field>
      {/* Aligns with the input under the label: label height plus its gap. */}
      <Button type="submit" loading={pending} className="mt-6">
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
        variant="secondary"
        size="sm"
        className="ml-auto sm:ml-0"
        loading={pending}
        onClick={() => void onChangeStatus()}
      >
        {t(itemStatusKeys[status.next].action)}
      </Button>
      {error !== null && (
        <p role="alert" className="flex basis-full gap-1.5 text-bad text-sm">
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
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center text-ink-2">
      {children}
    </div>
  );
}

/** The list failed to update after it loaded, so it may be out of date. */
function RefreshFailed() {
  const { t } = useTranslation(["items", "common"]);
  return (
    <Notice
      tone="bad"
      role="alert"
      className="m-4 sm:m-5"
      actions={
        <Button
          variant="secondary"
          size="sm"
          onClick={() => window.location.reload()}
        >
          {t("common:error.reload")}
        </Button>
      }
    >
      {t("items.list.refreshFailed")}
    </Notice>
  );
}

function ItemList() {
  const { t } = useTranslation("items");
  // A failed first load reaches the error page; a failed refresh keeps the
  // last list and sets `error`.
  const { data, error } = useSuspenseQuery(convexQuery(api.items.list, {}));
  return (
    <>
      {error !== null && <RefreshFailed />}
      {data.length === 0 ? (
        <ListMessage>
          <ListTodo aria-hidden="true" className="size-6 text-ink-3" />
          <p>{t("items.list.empty")}</p>
        </ListMessage>
      ) : (
        <ul
          aria-label={t("items.list.label")}
          className="divide-y divide-line"
        >
          {data.map((item) => (
            <ItemRow key={item._id} item={item} />
          ))}
        </ul>
      )}
    </>
  );
}

/** The signed-in user's Items: the canonical path every feature copies. */
export function ItemsPage() {
  const { t } = useTranslation("items");
  return (
    <Page title={t("items.title")}>
      <div className="panel overflow-hidden">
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
