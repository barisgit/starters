// Popover stories: a popup opened below its trigger.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Popover, PopoverContent, PopoverTrigger } from "../src";

const meta = {
  title: "Components/Popover",
  component: Popover,
} satisfies Meta<typeof Popover>;
export default meta;

type Story = StoryObj;

export const Open: Story = {
  render: () => (
    <Popover defaultOpen>
      <PopoverTrigger className="h-8 rounded-sm border border-control-line bg-surface px-3 text-md">
        Details
      </PopoverTrigger>
      <PopoverContent aria-label="Details" className="w-64 text-sm">
        The last probe ran three passes and finished in 1.4 s.
      </PopoverContent>
    </Popover>
  ),
};
