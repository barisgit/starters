// Which Host and Origin headers /rpc accepts: the page itself only.
import { expect, test } from "bun:test";
import { isLocalRequest } from "./origin";

const request = (headers: Record<string, string>) =>
  new Request("http://127.0.0.1:8089/rpc/devices/list", {
    method: "POST",
    headers,
  });

test.each([
  [{ host: "127.0.0.1:8089" }, true],
  [{ host: "localhost:8089" }, true],
  [{ host: "127.0.0.1:8089", origin: "http://127.0.0.1:8089" }, true],
  [{ host: "localhost:8089", origin: "http://localhost:8089" }, true],
  [{ host: "127.0.0.1:8089", origin: "https://evil.example" }, false],
  [{ host: "127.0.0.1:8089", origin: "null" }, false],
  [{ host: "127.0.0.1:8089", origin: "http://127.0.0.1:8090" }, false],
  [{ host: "evil.example:8089" }, false],
  [{ host: "127.0.0.1:9999" }, false],
])("%p allowed: %p", (headers, allowed) => {
  expect(isLocalRequest(request(headers), 8089)).toBe(allowed);
});
