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
      <Button variant="primary">
        <Plus aria-hidden="true" />
        Add item
      </Button>
      <Button>Mark done</Button>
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
      <Button size="lg">Large</Button>
    </div>
  ),
};

export const Disabled: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="primary" disabled>
        Add item
      </Button>
      <Button disabled>Mark done</Button>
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
      <Button variant="primary" loading>
        Saving
      </Button>
      <Button loading>Signing in</Button>
    </div>
  ),
};

export const AsLink: Story = {
  render: () => (
    <Button asChild variant="primary">
      <a href="#sign-in">Sign in</a>
    </Button>
  ),
};
