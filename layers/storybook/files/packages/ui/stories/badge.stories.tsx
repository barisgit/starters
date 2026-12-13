// Badge stories: every tone, and a label longer than its column.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "../src";

const meta = {
  title: "Components/Badge",
  component: Badge,
} satisfies Meta<typeof Badge>;
export default meta;

type Story = StoryObj;

export const Tones: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Badge>Draft</Badge>
      <Badge tone="accent">New</Badge>
      <Badge tone="ok">Done</Badge>
      <Badge tone="warn">Waiting</Badge>
      <Badge tone="bad">Failed</Badge>
    </div>
  ),
};

export const LongText: Story = {
  render: () => (
    <div className="w-40">
      <Badge>A label longer than its column</Badge>
    </div>
  ),
};
