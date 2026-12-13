// Picker stories: a chosen value, nothing chosen yet, and disabled.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Picker } from "../src";

const meta = {
  title: "Components/Picker",
  component: Picker,
} satisfies Meta<typeof Picker>;
export default meta;

type Story = StoryObj;

const passes = [1, 2, 3].map((count) => ({
  value: String(count),
  label: count === 1 ? "1 pass" : `${count} passes`,
}));

function PassesPicker({ initial }: { initial: string | null }) {
  const [value, setValue] = useState(initial);
  return (
    <Picker label="Passes" value={value} options={passes} onPick={setValue} />
  );
}

export const States: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2.5">
      <PassesPicker initial="1" />
      <PassesPicker initial={null} />
      <Picker
        label="Device"
        value="2"
        options={passes}
        onPick={() => undefined}
        disabled
      />
    </div>
  ),
};
