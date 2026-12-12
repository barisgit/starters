import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDown, Copy, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  Button,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "../src";

const meta = {
  title: "Components/Menu",
  component: Menu,
} satisfies Meta<typeof Menu>;
export default meta;

type Story = StoryObj;

export const Actions: Story = {
  render: () => (
    <Menu defaultOpen modal={false}>
      <MenuTrigger asChild>
        <Button>
          Item actions
          <ChevronDown aria-hidden="true" />
        </Button>
      </MenuTrigger>
      <MenuContent align="start">
        <MenuLabel>Launch announcement</MenuLabel>
        <MenuItem>
          <Pencil aria-hidden="true" />
          Rename
        </MenuItem>
        <MenuItem>
          <Copy aria-hidden="true" />
          Duplicate
        </MenuItem>
        <MenuItem disabled>
          <Trash2 aria-hidden="true" />
          Delete
        </MenuItem>
      </MenuContent>
    </Menu>
  ),
};

function SortMenu() {
  const [sort, setSort] = useState("newest");
  return (
    <Menu defaultOpen modal={false}>
      <MenuTrigger asChild>
        <Button variant="quiet" size="sm">
          Sort
          <ChevronDown aria-hidden="true" />
        </Button>
      </MenuTrigger>
      <MenuContent align="start">
        <MenuRadioGroup value={sort} onValueChange={setSort}>
          <MenuRadioItem value="newest">Newest first</MenuRadioItem>
          <MenuRadioItem value="oldest">Oldest first</MenuRadioItem>
          <MenuRadioItem value="title">By title</MenuRadioItem>
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}

export const Choice: Story = { render: () => <SortMenu /> };
