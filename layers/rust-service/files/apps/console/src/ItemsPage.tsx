// The items screen: add an item, mark one done or open again, remove one.
// Every change refetches the list, so the page shows what the service holds,
// including changes made through the command line.
import { Badge, Button, Field, Input, Notice } from "@__PROJECT__/ui";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { CircleAlert, ListTodo, Plus, Trash2 } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { api, type Item, type Status, unwrap } from "./api/client";

const statuses = {
  open: { label: "Open", tone: "neutral", next: "done" },
  done: { label: "Done", tone: "ok", next: "open" },
} as const satisfies Record<
  Status,
  { label: string; tone: "neutral" | "ok"; next: Status }
>;

const itemsKey = ["items"];

/**
 * Fetches the list again after a change. Returned from `onSuccess`, it keeps
 * the call pending until the new list is in, so no stale row shows.
 */
function useRefetchItems() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: itemsKey });
}

function NewItemForm() {
  const onSuccess = useRefetchItems();
  const add = useMutation({
    mutationFn: (title: string) =>
      unwrap(api.POST("/api/items", { body: { title } })),
    onSuccess,
  });
  const pending = add.isPending;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = String(new FormData(form).get("title"));
    // Text typed while the call ran is the next item, so it stays.
    const keepsTitle = () => new FormData(form).get("title") === title;
    add.mutate(title, { onSuccess: () => keepsTitle() && form.reset() });
  }

  return (
    <form
      className="flex items-start gap-2 border-line border-b p-4 sm:p-5"
      onSubmit={onSubmit}
    >
      <Field label="New item" className="flex-1" error={add.error?.message}>
        <Input name="title" required />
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
  const path = { params: { path: { id: item.id } } };
  const setStatus = useMutation({
    mutationFn: (next: Status) =>
      unwrap(
        api.PUT("/api/items/{id}/status", { ...path, body: { status: next } }),
      ),
    onSuccess,
  });
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/api/items/{id}", path)),
    onSuccess,
  });
  const error = setStatus.error ?? remove.error;
  const status = statuses[item.status];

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
        loading={setStatus.isPending}
        onClick={() => {
          remove.reset();
          setStatus.mutate(status.next);
        }}
      >
        Mark {statuses[status.next].label.toLowerCase()}
      </Button>
      <Button
        variant="quiet"
        size="sm"
        aria-label={`Remove ${item.title}`}
        loading={remove.isPending}
        onClick={() => {
          setStatus.reset();
          remove.mutate();
        }}
      >
        {!remove.isPending && <Trash2 aria-hidden="true" />}
      </Button>
      {error !== null && (
        <p role="alert" className="flex basis-full gap-1.5 text-bad text-sm">
          <CircleAlert
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0"
          />
          {error.message}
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

function ItemList() {
  const list = useQuery({
    queryKey: itemsKey,
    queryFn: () => unwrap(api.GET("/api/items")),
  });
  if (list.isPending) return <ListMessage>Loading items…</ListMessage>;
  if (list.isError)
    return (
      <Notice
        tone="bad"
        role="alert"
        className="m-4 sm:m-5"
        actions={
          <Button variant="secondary" size="sm" onClick={() => list.refetch()}>
            Try again
          </Button>
        }
      >
        {list.error.message}
      </Notice>
    );
  const { items, summary } = list.data;
  if (items.length === 0)
    return (
      <ListMessage>
        <ListTodo aria-hidden="true" className="size-6 text-ink-3" />
        <p>No items yet.</p>
      </ListMessage>
    );
  return (
    <>
      <p className="px-4 pt-3 text-ink-2 text-sm sm:px-5">
        {summary.open} open, {summary.done} done
      </p>
      <ul aria-label="Items" className="divide-y divide-line">
        {items.map((item) => (
          <ItemRow key={item.id} item={item} />
        ))}
      </ul>
    </>
  );
}

export function ItemsPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="font-[650] text-2xl">Items</h1>
      <section className="panel">
        <NewItemForm />
        <ItemList />
      </section>
    </main>
  );
}
