// loadEnv on plain objects: the defaults, flag words, and one error naming
// every bad key.
import { expect, test } from "bun:test";
import { loadEnv } from "./env";

test("an empty environment gets the defaults", () => {
  expect(loadEnv({})).toEqual({
    __PROJECT_ENV___PORT: 8089,
    __PROJECT_ENV___CACHE: expect.stringMatching(/\.cache\/__PROJECT__$/),
    __PROJECT_ENV___TRACE: false,
  });
});

test("values are typed: a port number, a flag word, an owner pid", () => {
  expect(
    loadEnv({
      __PROJECT_ENV___PORT: "0",
      __PROJECT_ENV___CACHE: "/tmp/cache",
      __PROJECT_ENV___TRACE: "TRUE",
      __PROJECT_ENV___FAKE_OWNER: "4242",
    }),
  ).toEqual({
    __PROJECT_ENV___PORT: 0,
    __PROJECT_ENV___CACHE: "/tmp/cache",
    __PROJECT_ENV___TRACE: true,
    __PROJECT_ENV___FAKE_OWNER: 4242,
  });
  expect(loadEnv({ __PROJECT_ENV___TRACE: "" }).__PROJECT_ENV___TRACE).toBe(false);
  for (const word of ["2", "yes", "on"])
    expect(() => loadEnv({ __PROJECT_ENV___TRACE: word })).toThrow(
      `__PROJECT_ENV___TRACE="${word}"`,
    );
});

test("bad values throw one error naming each bad key and its value", () => {
  const bad = () =>
    loadEnv({
      __PROJECT_ENV___PORT: "80a",
      __PROJECT_ENV___TRACE: "maybe",
      __PROJECT_ENV___CACHE: "/ok",
    });
  expect(bad).toThrow('__PROJECT_ENV___PORT="80a": expected a whole number');
  expect(bad).toThrow(
    '__PROJECT_ENV___TRACE="maybe": expected 1, true, 0, false or empty',
  );
  expect(() => loadEnv({ __PROJECT_ENV___PORT: "70000" })).toThrow(
    /__PROJECT_ENV___PORT="70000": expected a port/,
  );
});
