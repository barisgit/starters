// Button stories: variants, sizes, disabled and loading states, and a link
// styled as a button.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "../src";

const meta = {
  title: "Components/Button",
  component: Button,
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj;

export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button>
        <Plus aria-hidden="true" />
        Add item
      </Button>
      <Button variant="secondary">Mark done</Button>
      <Button variant="quiet">Cancel</Button>
      <Button variant="danger">
        <Trash2 aria-hidden="true" />
        Delete item
      </Button>
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm">Small</Button>
      <Button size="md">Medium</Button>
    </div>
  ),
};

export const Disabled: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button disabled>Add item</Button>
      <Button variant="secondary" disabled>
        Mark done
      </Button>
      <Button variant="quiet" disabled>
        Cancel
      </Button>
      <Button variant="danger" disabled>
        Delete item
      </Button>
    </div>
  ),
};

export const Loading: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button loading>Saving</Button>
      <Button variant="secondary" loading>
        Signing in
      </Button>
    </div>
  ),
};

export const AsLink: Story = {
  render: () => (
    <Button render={<a href="#sign-in" />} nativeButton={false}>
      Sign in
    </Button>
  ),
};
