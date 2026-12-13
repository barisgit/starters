// Notice stories: every tone, with a title and actions, and long text.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Notice } from "../src";

const meta = {
  title: "Components/Notice",
  component: Notice,
} satisfies Meta<typeof Notice>;
export default meta;

type Story = StoryObj;

export const Tones: Story = {
  render: () => (
    <div className="flex w-[28rem] flex-col gap-3">
      <Notice>Items are private to your account.</Notice>
      <Notice tone="ok" role="status">
        Item saved.
      </Notice>
      <Notice tone="warn" title="Unsaved changes">
        This item changed in another tab.
      </Notice>
      <Notice
        tone="bad"
        role="alert"
        title="Could not mark the item done"
        actions={
          <Button variant="secondary" size="sm">
            Try again
          </Button>
        }
      >
        The connection dropped before the change was saved.
      </Notice>
    </div>
  ),
};

export const LongText: Story = {
  render: () => (
    <Notice
      tone="warn"
      title="This item was changed elsewhere"
      className="w-80"
    >
      Someone signed in to the same account changed the title while you were
      editing it; reload to see their version before saving yours.
    </Notice>
  ),
};
