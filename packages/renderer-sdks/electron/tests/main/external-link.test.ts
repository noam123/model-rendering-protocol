import assert from "node:assert/strict";
import test from "node:test";
import { resolveExternalHttpUrl } from "../../src/main/external-link-utils.js";

test("accepts browser-safe HTTP links", () => {
  assert.equal(
    resolveExternalHttpUrl("https://office.visualstudio.com/Sydney/_git/Sydney/pullrequest/6158079"),
    "https://office.visualstudio.com/Sydney/_git/Sydney/pullrequest/6158079",
  );
  assert.equal(resolveExternalHttpUrl("http://127.0.0.1:47821/status"), "http://127.0.0.1:47821/status");
});

test("rejects renderer-local and executable link schemes", () => {
  assert.equal(resolveExternalHttpUrl("file:///tmp/index.html"), undefined);
  assert.equal(resolveExternalHttpUrl("javascript:alert(1)"), undefined);
  assert.equal(resolveExternalHttpUrl("data:text/plain,hello"), undefined);
  assert.equal(resolveExternalHttpUrl("not a url"), undefined);
});
