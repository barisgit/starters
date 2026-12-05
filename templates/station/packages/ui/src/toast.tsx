// Error toasts: a manager callable outside React, and the toaster that shows
// them.
import { Toast } from "@base-ui/react/toast";
import { Cross } from "./icons";

/**
 * Toasts reachable outside React, so a run streaming in the background can
 * report its failure. The page's composition root makes one.
 */
export const createToasts = () => Toast.createToastManager<object>();
export type Toasts = ReturnType<typeof createToasts>;

/** An error toast: the title in the error tone, the detail below it. */
export function showError(
  toasts: Toasts,
  { title, message }: { title: string; message: string },
) {
  toasts.add({ title, description: message, type: "error", priority: "high" });
}

function ToastList() {
  const { toasts: list } = Toast.useToastManager();
  return list.map((toast) => (
    <Toast.Root
      key={toast.id}
      toast={toast}
      className="relative grid gap-0.5 rounded-sm border border-bad-line bg-surface py-3 pr-10 pl-4 shadow-pop transition-[opacity,translate] duration-150 ease-out data-ending-style:opacity-0 data-starting-style:translate-y-2 data-starting-style:opacity-0"
    >
      <Toast.Title className="font-[650] text-bad text-sm" />
      <Toast.Description className="text-ink-2 text-sm" />
      <Toast.Close
        aria-label="Close"
        className="absolute top-2.5 right-2.5 grid size-6 place-items-center rounded-sm text-ink-3 hover:bg-surface-hover hover:text-ink"
      >
        <Cross />
      </Toast.Close>
    </Toast.Root>
  ));
}

/** Bottom right, at most four, each gone after 4 s. */
export function Toaster({ toasts }: { toasts: Toasts }) {
  return (
    <Toast.Provider toastManager={toasts} limit={4} timeout={4000}>
      <Toast.Portal>
        <Toast.Viewport className="fixed right-4 bottom-4 z-50 flex w-110 max-w-[calc(100%-2rem)] flex-col-reverse gap-2">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}
