// Input stories: empty, filled, invalid and disabled.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input } from "../src";

const meta = {
  title: "Components/Input",
  component: Input,
} satisfies Meta<typeof Input>;
export default meta;

type Story = StoryObj;

// Inputs always sit in a Field in screens; aria-label stands in for its label here.
export const States: Story = {
  render: () => (
    <div className="flex w-80 flex-col gap-3">
      <Input aria-label="Empty" placeholder="Placeholder" />
      <Input aria-label="Filled" defaultValue="Buy milk" />
      <Input aria-label="Invalid" aria-invalid defaultValue="not an email" />
      <Input aria-label="Disabled" disabled defaultValue="Read only" />
    </div>
  ),
};
