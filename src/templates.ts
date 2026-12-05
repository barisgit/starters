// The templates the generator can emit. A template is an ordered list of
// layers, each a directory under templates/; later layers overlay earlier
// ones. A flag adds one more layer on top. Every template starts with the
// baseline layer, which holds what every project gets.

/** A choice the user can turn on with `--<flag>`; off by default. */
export type FlagDefinition = {
  readonly summary: string;
  /** The layer the flag adds after the template's own layers. */
  readonly layer: string;
};

export type TemplateDefinition = {
  readonly summary: string;
  readonly layers: readonly string[];
  readonly flags: Readonly<Record<string, FlagDefinition>>;
};

export const templates = {
  "convex-web": {
    summary:
      "Turbo monorepo: TanStack Start web app, Convex backend with Better Auth, Radix + Tailwind UI package, Playwright + axe journeys.",
    layers: ["baseline", "convex-web"],
    flags: {
      "convex-selfhost": {
        summary:
          "Adds a Docker Compose file for a self-hosted Convex backend and dashboard.",
        layer: "convex-web-selfhost",
      },
    },
  },
  station: {
    summary:
      "Turbo + Bun monorepo: local server (page + oRPC) owning devices, agent CLI (stricli), Base UI kit, Rust core behind a napi-rs addon.",
    layers: ["baseline", "station"],
    flags: {},
  },
} as const satisfies Record<string, TemplateDefinition>;

export type TemplateId = keyof typeof templates;

export function isTemplateId(id: string): id is TemplateId {
  return Object.hasOwn(templates, id);
}

/** Every layer a template uses with the given flags turned on, in order. */
export function layersOf(
  template: TemplateDefinition,
  flags: readonly string[],
): string[] {
  const layers = [...template.layers];
  for (const flag of flags) {
    const definition = template.flags[flag];
    if (definition === undefined)
      throw new Error(`Unknown flag --${flag} for this template.`);
    layers.push(definition.layer);
  }
  return layers;
}

/** Every combination of a template's flags: the variants the check generates. */
export function variantsOf(template: TemplateDefinition): string[][] {
  let variants: string[][] = [[]];
  for (const flag of Object.keys(template.flags))
    variants = variants.flatMap((variant) => [variant, [...variant, flag]]);
  return variants;
}
