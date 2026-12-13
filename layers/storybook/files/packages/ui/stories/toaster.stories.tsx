// Toaster stories: an error toast, shown once the story renders.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button, createToasts, showError, Toaster } from "../src";

const meta = {
  title: "Components/Toaster",
  component: Toaster,
} satisfies Meta<typeof Toaster>;
export default meta;

type Story = StoryObj;

const failure = {
  title: "Probe failed",
  message: "dev-3 stopped answering after the second pass.",
};

function ErrorToast() {
  // Shown on creation rather than in an effect, which StrictMode runs twice.
  const [toasts] = useState(() => {
    const created = createToasts();
    showError(created, failure);
    return created;
  });
  return (
    <>
      <Toaster toasts={toasts} />
      <Button variant="secondary" onClick={() => showError(toasts, failure)}>
        Show again
      </Button>
    </>
  );
}

export const Failure: Story = { render: () => <ErrorToast /> };
