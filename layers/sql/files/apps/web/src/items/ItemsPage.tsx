import type { Item } from "@__PROJECT__/contract";
import { itemStatuses, itemTitleMaxLength } from "@__PROJECT__/domain";
import { Badge, Button, Field, Input, Notice } from "@__PROJECT__/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { CircleAlert, ListTodo, Plus } from "lucide-react";
import { type FormEvent, type ReactNode, Suspense } from "react";
import { orpc } from "../orpc";
import { errorMessage } from "../shell/errors";
import { Page } from "../shell/Page";

/**
 * Fetches the list again after a change. Returned from `onSuccess`, it keeps
 * the call pending until the new list is in, so no stale row shows.
 */
function useRefetchItems() {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: orpc.items.list.key() });
}

function NewItemForm() {
  const onSuccess = useRefetchItems();
  const create = useMutation(orpc.items.create.mutationOptions({ onSuccess }));
  const error = create.error === null ? null : errorMessage(create.error);
  const pending = create.isPending;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = String(new FormData(form).get("title"));
    // Text typed while the call ran is the next item, so it stays.
    const keepsTitle = () => new FormData(form).get("title") === title;
    create.mutate(
      { title },
      { onSuccess: () => keepsTitle() && form.reset() },
    );
  }

  return (
    <form
      className="flex items-start gap-2 border-line border-b p-4 sm:p-5"
      onSubmit={onSubmit}
    >
      <Field label="New item" className="flex-1" error={error ?? undefined}>
        <Input name="title" maxLength={itemTitleMaxLength} required />
      </Field>
      {/* Aligns with the input under the label: label height plus its gap. */}
      <Button type="submit" loading={pending} className="mt-6">
        {!pending && <Plus aria-hidden="true" />}
        Add
      </Button>
    </form>
  );
}

function ItemRow({ item }: { item: Item }) {
  const onSuccess = useRefetchItems();
  const setStatus = useMutation(
    orpc.items.setStatus.mutationOptions({ onSuccess }),
  );
  const error = setStatus.error === null ? null : errorMessage(setStatus.error);
  const pending = setStatus.isPending;
  const status = itemStatuses[item.status];
  const next = itemStatuses[status.next];

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
      <span className="min-w-0 basis-full break-words sm:flex-1 sm:basis-0">
        {item.title}
      </span>
      <Badge tone={status.tone}>{status.label}</Badge>
      <Button
        variant="secondary"
        size="sm"
        className="ml-auto sm:ml-0"
        loading={pending}
        onClick={() => setStatus.mutate({ id: item.id, status: status.next })}
      >
        Mark {next.label.toLowerCase()}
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
          Reload page
        </Button>
      }
    >
      The list could not be refreshed, so it may be out of date.
    </Notice>
  );
}

function ItemList() {
  // A failed first load reaches the error page; a failed refresh keeps the
  // last list and sets `error`.
  const { data, error } = useSuspenseQuery(orpc.items.list.queryOptions());
  return (
    <>
      {error !== null && <RefreshFailed />}
      {data.length === 0 ? (
        <ListMessage>
          <ListTodo aria-hidden="true" className="size-6 text-ink-3" />
          <p>No items yet.</p>
        </ListMessage>
      ) : (
        <ul aria-label="Items" className="divide-y divide-line">
          {data.map((item) => (
            <ItemRow key={item.id} item={item} />
          ))}
        </ul>
      )}
    </>
  );
}

/** The signed-in user's Items: the canonical path every feature copies. */
export function ItemsPage() {
  return (
    <Page title="Items">
      <div className="panel overflow-hidden">
        <NewItemForm />
        <Suspense
          fallback={
            <ListMessage>
              <p>Loading items...</p>
            </ListMessage>
          }
        >
          <ItemList />
        </Suspense>
      </div>
    </Page>
  );
}
