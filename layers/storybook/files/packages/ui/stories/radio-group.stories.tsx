// RadioGroup stories: whole-card options, one of them chosen.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { RadioCard, RadioGroup } from "../src";

const meta = {
  title: "Components/RadioGroup",
  component: RadioGroup,
} satisfies Meta<typeof RadioGroup>;
export default meta;

type Story = StoryObj;

export const Cards: Story = {
  render: () => (
    <RadioGroup<string> aria-label="Plan" defaultValue="team" className="w-80">
      <RadioCard<string> value="solo">
        <span className="font-[550]">Solo</span>
      </RadioCard>
      <RadioCard<string> value="team">
        <span className="font-[550]">Team</span>
      </RadioCard>
      <RadioCard<string> value="company" disabled>
        <span className="font-[550]">Company</span>
      </RadioCard>
    </RadioGroup>
  ),
};
