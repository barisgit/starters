// Field stories: a plain field, one with help and one with an error.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Field, Input } from "../src";

const meta = {
  title: "Components/Field",
  component: Field,
} satisfies Meta<typeof Field>;
export default meta;

type Story = StoryObj;

export const States: Story = {
  render: () => (
    <div className="flex w-80 flex-col gap-4">
      <Field label="Title">
        <Input placeholder="Buy milk" />
      </Field>
      <Field label="Email" help="We never share it.">
        <Input type="email" />
      </Field>
      <Field label="Password" error="Use at least 8 characters.">
        <Input type="password" defaultValue="short" />
      </Field>
    </div>
  ),
};
