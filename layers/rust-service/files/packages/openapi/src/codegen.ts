// Writes schema.gen.ts from the service's committed OpenAPI document
// (`bun run generate`); codegen.test.ts fails while the two differ.
//
// The output is the `paths`, `components` and `operations` types
// openapi-fetch takes, written as text: no TypeScript compiler API, so the
// project stays on TypeScript 7 alone. It covers the JSON Schema the
// service's document uses (aide and schemars) and throws on anything else,
// rather than typing it loosely: extend `typeOf` when the document grows.
import { join } from "node:path";

export const documentPath = join(
  import.meta.dir,
  "../../../crates/service/openapi.json",
);
export const schemaPath = join(import.meta.dir, "schema.gen.ts");

const header =
  "// Generated from crates/service/openapi.json by `bun run generate`; do not edit.\n";

export interface Schema {
  $ref?: string;
  type?: string | string[];
  const?: unknown;
  enum?: unknown[];
  oneOf?: Schema[];
  anyOf?: Schema[];
  items?: Schema;
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean | Schema;
  description?: string | undefined;
}

interface Parameter {
  in: "query" | "path" | "header" | "cookie";
  name: string;
  required?: boolean;
  description?: string;
  schema: Schema;
}

interface Content {
  content?: Record<string, { schema: Schema }>;
  description?: string;
  required?: boolean;
}

interface Operation {
  operationId: string;
  summary?: string;
  parameters?: Parameter[];
  requestBody?: Content;
  responses: Record<string, Content>;
}

export interface Document {
  paths: Record<string, Record<string, Operation>>;
  components?: { schemas?: Record<string, Schema> };
}

const methods = ["get", "put", "post", "delete", "patch", "head", "options"];
const schemaRef = "#/components/schemas/";

/** A doc comment, or nothing; the text is the document's, unchanged. */
function doc(text: string | undefined, indent: string): string {
  if (!text) return "";
  const lines = text.replaceAll("*/", "*\\/").split("\n");
  if (lines.length === 1) return `${indent}/** ${lines[0]} */\n`;
  return `${indent}/**\n${lines.map((line) => `${indent} * ${line}`.trimEnd()).join("\n")}\n${indent} */\n`;
}

function key(name: string): string {
  return /^([A-Za-z_$][\w$]*|[1-9]\d*)$/.test(name)
    ? name
    : JSON.stringify(name);
}

const primitives: Record<string, string> = {
  string: "string",
  integer: "number",
  number: "number",
  boolean: "boolean",
  null: "null",
};

// The keywords `typeOf` reads, and those that only validate or annotate a
// value of the type it writes.
const keywords = new Set([
  ...["$ref", "type", "const", "enum", "oneOf", "anyOf", "items"],
  ...["properties", "required", "additionalProperties", "description"],
  ...["format", "minimum", "maximum", "minLength", "maxLength", "pattern"],
  ...["minItems", "maxItems", "uniqueItems", "default", "examples", "title"],
]);

// Each of these decides the type alone; `type` may only sit beside an
// `enum` or a `const`.
const shapes = ["$ref", "const", "enum", "oneOf", "anyOf", "structure"];

/** The keywords of `schema` that each decide its type, as `shapes` names. */
function shapesOf(schema: Schema): string[] {
  const structure = ["properties", "items", "additionalProperties"];
  const has = (name: string) => Object.hasOwn(schema, name);
  const found = shapes.filter((name) =>
    name === "structure" ? structure.some(has) : has(name),
  );
  const typed =
    has("type") && !found.some((n) => n === "const" || n === "enum");
  return typed && found.some((n) => n !== "structure")
    ? [...found, "type"]
    : found;
}

/** Throws on a schema `typeOf` would type loosely. */
function check(schema: Schema): void {
  const unknown = Object.keys(schema).find((name) => !keywords.has(name));
  if (unknown) throw new Error(`unsupported schema keyword ${unknown}`);
  const combined = shapesOf(schema);
  if (combined.length > 1)
    throw new Error(`unsupported schema combining ${combined.join(", ")}`);
}

/** The TypeScript type of a schema, at an indent for object members. */
export function typeOf(schema: Schema, indent = ""): string {
  check(schema);
  if (schema.$ref !== undefined) {
    if (!schema.$ref.startsWith(schemaRef))
      throw new Error(`unsupported $ref ${schema.$ref}`);
    return `components["schemas"][${JSON.stringify(schema.$ref.slice(schemaRef.length))}]`;
  }
  if (schema.const !== undefined) return JSON.stringify(schema.const);
  if (schema.enum) return schema.enum.map((v) => JSON.stringify(v)).join(" | ");
  const union = schema.oneOf ?? schema.anyOf;
  if (union) return union.map((member) => typeOf(member, indent)).join(" | ");
  if (Array.isArray(schema.type))
    return schema.type
      .map((type) => typeOf({ ...schema, type }, indent))
      .join(" | ");
  if (schema.type === "array") {
    if (!schema.items) throw new Error("an array schema without items");
    return `${wrap(typeOf(schema.items, indent))}[]`;
  }
  if (schema.type === "object") return objectOf(schema, indent);
  const primitive = primitives[schema.type ?? ""];
  if (primitive) return primitive;
  throw new Error(`unsupported schema ${JSON.stringify(schema)}`);
}

function wrap(type: string): string {
  return type.includes(" | ") ? `(${type})` : type;
}

function objectOf(schema: Schema, indent: string): string {
  const properties = Object.entries(schema.properties ?? {});
  const extra = schema.additionalProperties;
  if (properties.length === 0 && typeof extra !== "object")
    return extra === true ? "Record<string, unknown>" : "Record<string, never>";
  const inner = `${indent}  `;
  const required = new Set(schema.required);
  const members = properties.map(
    ([name, property]) =>
      `${doc(property.description, inner)}${inner}${key(name)}${required.has(name) ? "" : "?"}: ${typeOf(property, inner)};\n`,
  );
  if (typeof extra === "object")
    members.push(`${inner}[key: string]: ${typeOf(extra, inner)};\n`);
  return `{\n${members.join("")}${indent}}`;
}

/** A JSON body's type, the one media type the service speaks. */
function bodyOf(content: Content, indent: string): string {
  const json = content.content?.["application/json"];
  if (!json) return "never";
  return `{\n${indent}  content: {\n${indent}    "application/json": ${typeOf(json.schema, `${indent}    `)};\n${indent}  };\n${indent}}`;
}

function parametersOf(parameters: Parameter[], indent: string): string {
  const locations = ["query", "header", "path", "cookie"] as const;
  const members = locations.flatMap((location) => {
    const here = parameters.filter((parameter) => parameter.in === location);
    if (here.length === 0) return [];
    const required = here.some((parameter) => parameter.required);
    const schema: Schema = {
      type: "object",
      properties: Object.fromEntries(
        here.map((parameter) => [
          parameter.name,
          { ...parameter.schema, description: parameter.description },
        ]),
      ),
      required: here.flatMap((parameter) =>
        parameter.required ? [parameter.name] : [],
      ),
    };
    return [
      `${indent}  ${location}${required ? "" : "?"}: ${objectOf(schema, `${indent}  `)};\n`,
    ];
  });
  return members.length === 0 ? "{}" : `{\n${members.join("")}${indent}}`;
}

function operationOf(operation: Operation): string {
  const indent = "    ";
  let text = `  ${key(operation.operationId)}: {\n`;
  text += `${indent}parameters: ${parametersOf(operation.parameters ?? [], indent)};\n`;
  const body = operation.requestBody;
  if (body)
    text += `${indent}requestBody${body.required ? "" : "?"}: ${bodyOf(body, indent)};\n`;
  text += `${indent}responses: {\n`;
  for (const [status, response] of Object.entries(operation.responses)) {
    text += doc(response.description, `${indent}  `);
    text += `${indent}  ${key(status)}: ${bodyOf(response, `${indent}  `)};\n`;
  }
  return `${text}${indent}};\n  };\n`;
}

/** The TypeScript a document generates. */
export function render(document: Document): string {
  let paths = "";
  let operations = "";
  for (const [path, item] of Object.entries(document.paths)) {
    paths += `  ${JSON.stringify(path)}: {\n`;
    for (const method of methods) {
      const operation = item[method];
      if (!operation) continue;
      paths += doc(operation.summary, "    ");
      paths += `    ${method}: operations[${JSON.stringify(operation.operationId)}];\n`;
      operations += operationOf(operation);
    }
    paths += "  };\n";
  }
  let schemas = "";
  for (const [name, schema] of Object.entries(
    document.components?.schemas ?? {},
  ))
    schemas += `${doc(schema.description, "    ")}    ${key(name)}: ${typeOf(schema, "    ")};\n`;
  return [
    header,
    `export interface paths {\n${paths}}\n`,
    `export interface components {\n  schemas: {\n${schemas}  };\n}\n`,
    `export interface operations {\n${operations}}\n`,
  ].join("\n");
}

/** The TypeScript the committed document generates. */
export async function generateSchema(): Promise<string> {
  return render(await Bun.file(documentPath).json());
}

if (import.meta.main) await Bun.write(schemaPath, await generateSchema());
