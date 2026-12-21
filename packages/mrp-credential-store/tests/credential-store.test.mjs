import assert from "node:assert/strict";
import test from "node:test";
import { CredentialStoreError, parseOsCredentialRef, resolveOsCredential } from "../src/index.mjs";

const credentialRef = "os-credential://mrp/dev-cockpit/copilot-primary";

test("parses an app-scoped OS credential reference", () => {
  assert.deepEqual(parseOsCredentialRef(credentialRef), {
    ref: credentialRef,
    service: "mrp",
    appId: "dev-cockpit",
    credentialId: "copilot-primary",
  });
});

test("rejects malformed or secret-bearing credential references", () => {
  for (const value of [
    "plaintext-secret",
    "os-credential://user:secret@mrp/dev-cockpit/copilot-primary",
    "os-credential://mrp/dev-cockpit/copilot-primary?secret=value",
    "os-credential://another-service/dev-cockpit/copilot-primary",
  ]) {
    assert.throws(
      () => parseOsCredentialRef(value),
      (error) => error instanceof CredentialStoreError && error.code === "invalid_credential_ref",
    );
  }
});

test("maps macOS references to Keychain generic-password lookup", async () => {
  const calls = [];
  const secret = await resolveOsCredential(credentialRef, {
    platform: "darwin",
    runCommand: async (...call) => {
      calls.push(call);
      return { stdout: "pairing-secret\n" };
    },
  });

  assert.equal(secret, "pairing-secret");
  assert.deepEqual(calls[0][0], "security");
  assert.deepEqual(calls[0][1], ["find-generic-password", "-s", "mrp/dev-cockpit", "-a", "copilot-primary", "-w"]);
});

test("maps Linux references to Secret Service lookup attributes", async () => {
  const calls = [];
  const secret = await resolveOsCredential(credentialRef, {
    platform: "linux",
    runCommand: async (...call) => {
      calls.push(call);
      return { stdout: "pairing-secret\n" };
    },
  });

  assert.equal(secret, "pairing-secret");
  assert.equal(calls[0][0], "secret-tool");
  assert.deepEqual(calls[0][1], [
    "lookup",
    "service",
    "mrp",
    "app-id",
    "dev-cockpit",
    "credential-id",
    "copilot-primary",
  ]);
});

test("maps Windows references to a Generic Credential target", async () => {
  const calls = [];
  const secret = await resolveOsCredential(credentialRef, {
    platform: "win32",
    runCommand: async (...call) => {
      calls.push(call);
      return { stdout: "pairing-secret" };
    },
  });

  assert.equal(secret, "pairing-secret");
  assert.equal(calls[0][0], "powershell.exe");
  assert.deepEqual(calls[0][1].slice(0, 4), ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command"]);
  assert.equal(calls[0][1].at(-1), "mrp/dev-cockpit/copilot-primary");
  assert.doesNotMatch(calls[0][1].join(" "), /pairing-secret/);
});

test("returns deterministic sanitized credential-store failures", async () => {
  await assert.rejects(
    resolveOsCredential(credentialRef, {
      platform: "darwin",
      runCommand: async () => {
        throw Object.assign(new Error("raw keychain output"), { code: 44 });
      },
    }),
    (error) =>
      error instanceof CredentialStoreError &&
      error.code === "credential_not_found" &&
      !error.message.includes("raw keychain output"),
  );

  await assert.rejects(
    resolveOsCredential(credentialRef, {
      platform: "linux",
      runCommand: async () => {
        throw Object.assign(new Error("raw service output"), { code: "ENOENT" });
      },
    }),
    (error) =>
      error instanceof CredentialStoreError &&
      error.code === "credential_store_unavailable" &&
      !error.message.includes("raw service output"),
  );
});

test("rejects unsupported platforms and invalid credential values", async () => {
  await assert.rejects(
    resolveOsCredential(credentialRef, { platform: "aix" }),
    (error) => error instanceof CredentialStoreError && error.code === "unsupported_platform",
  );
  await assert.rejects(
    resolveOsCredential(credentialRef, {
      platform: "linux",
      runCommand: async () => ({ stdout: "\n" }),
    }),
    (error) => error instanceof CredentialStoreError && error.code === "credential_value_invalid",
  );
});
