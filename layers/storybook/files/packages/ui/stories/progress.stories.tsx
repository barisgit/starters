// Progress stories: a known fraction, and an unknown total.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Progress } from "../src";

const meta = {
  title: "Components/Progress",
  component: Progress,
} satisfies Meta<typeof Progress>;
export default meta;

type Story = StoryObj;

export const States: Story = {
  render: () => (
    <div className="flex w-80 flex-col gap-4">
      <Progress value={40} label="Copying" />
      <Progress value={null} label="Connecting" />
    </div>
  ),
};
