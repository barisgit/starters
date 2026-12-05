import type { Decorator, Preview } from "@storybook/react-vite";
import "./preview.css";

// The tokens follow the system colour scheme (prefers-color-scheme), as the
// web app does, so there is no theme toolbar: switch the system or browser
// theme to see the dark set. `test:stories` renders both.
const withCanvas: Decorator = (Story) => (
  <div className="min-h-screen bg-canvas p-6 text-fg">
    <Story />
  </div>
);

const preview: Preview = {
  decorators: [withCanvas],
  parameters: {
    layout: "fullscreen",
    backgrounds: { disable: true },
  },
};

export default preview;
