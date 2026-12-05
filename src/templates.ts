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
      i18n: {
        summary:
          "Adds English and Slovenian copy (i18next + react-i18next) in packages/i18n, typed keys and a locale switcher.",
        layer: "convex-web-i18n",
      },
      storybook: {
        summary:
          "Adds a Storybook app with a story for every packages/ui component, built by the check.",
        layer: "convex-web-storybook",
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

/**
 * From this many flags on, the check covers flag pairs instead of every
 * combination, which doubles with each flag.
 */
export const pairwiseFrom = 4;

/**
 * The flag sets the check generates for a template. Below `pairwiseFrom`
 * flags, every combination. From there, a pairwise cover: every two flags
 * appear in all four on/off combinations in some variant. No flags and all
 * flags cover off/off and on/on; for each bit of a flag's index, the flags
 * with that bit set and those without separate every pair both ways, since
 * two indices differ in some bit. That is 2 + 2 * ceil(log2(n)) variants.
 */
export function variantsOf(template: TemplateDefinition): string[][] {
  const flags = Object.keys(template.flags);
  if (flags.length < pairwiseFrom) {
    let variants: string[][] = [[]];
    for (const flag of flags)
      variants = variants.flatMap((variant) => [variant, [...variant, flag]]);
    return variants;
  }
  const variants: string[][] = [[], flags];
  for (let bit = 1; bit < flags.length; bit *= 2) {
    variants.push(flags.filter((_, index) => (index & bit) !== 0));
    variants.push(flags.filter((_, index) => (index & bit) === 0));
  }
  return variants;
}

/** How the check covers a template's flags. */
export function coverageOf(template: TemplateDefinition): "all" | "pairwise" {
  return Object.keys(template.flags).length < pairwiseFrom ? "all" : "pairwise";
}
