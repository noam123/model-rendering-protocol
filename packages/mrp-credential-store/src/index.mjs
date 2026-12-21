import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { CredentialStoreError } from "./errors/credential-store-error.mjs";

export { CredentialStoreError };

const execFileAsync = promisify(execFile);
const CREDENTIAL_REF_PATTERN = /^os-credential:\/\/mrp\/([a-z0-9]+(?:-[a-z0-9]+)*)\/([a-z0-9]+(?:[._-][a-z0-9]+)*)$/;
const MAX_CREDENTIAL_BYTES = 16 * 1024;
const COMMAND_OPTIONS = Object.freeze({
  encoding: "utf8",
  maxBuffer: MAX_CREDENTIAL_BYTES,
  timeout: 10_000,
  windowsHide: true,
});

export function parseOsCredentialRef(value) {
  if (typeof value !== "string" || value.length > 256) {
    throw new CredentialStoreError("invalid_credential_ref", "The credential reference is invalid.");
  }

  const match = CREDENTIAL_REF_PATTERN.exec(value);
  if (!match) {
    throw new CredentialStoreError(
      "invalid_credential_ref",
      "The credential reference must use the MRP operating-system credential-store scheme.",
    );
  }

  return {
    ref: value,
    service: "mrp",
    appId: match[1],
    credentialId: match[2],
  };
}

export async function resolveOsCredential(
  credentialRef,
  { platform = process.platform, runCommand = runCredentialCommand } = {},
) {
  const parsed = parseOsCredentialRef(credentialRef);
  const request = createPlatformRequest(platform, parsed);

  let stdout;
  try {
    ({ stdout } = await runCommand(request.command, request.args, COMMAND_OPTIONS));
  } catch (error) {
    if (request.notFoundExitCodes.has(error?.code)) {
      throw new CredentialStoreError("credential_not_found", "The referenced credential does not exist.");
    }
    throw new CredentialStoreError(
      "credential_store_unavailable",
      "The operating-system credential store is unavailable.",
    );
  }

  const credential = request.removeTrailingLineEnding ? stdout.replace(/\r?\n$/, "") : stdout;
  if (
    typeof credential !== "string" ||
    credential.length === 0 ||
    credential.includes("\0") ||
    Buffer.byteLength(credential, "utf8") > MAX_CREDENTIAL_BYTES
  ) {
    throw new CredentialStoreError("credential_value_invalid", "The referenced credential value is empty or invalid.");
  }

  return credential;
}

function createPlatformRequest(platform, credential) {
  const serviceName = `mrp/${credential.appId}`;
  const targetName = `${serviceName}/${credential.credentialId}`;

  switch (platform) {
    case "darwin":
      return {
        command: "security",
        args: ["find-generic-password", "-s", serviceName, "-a", credential.credentialId, "-w"],
        notFoundExitCodes: new Set([44]),
        removeTrailingLineEnding: true,
      };
    case "linux":
      return {
        command: "secret-tool",
        args: [
          "lookup",
          "service",
          credential.service,
          "app-id",
          credential.appId,
          "credential-id",
          credential.credentialId,
        ],
        notFoundExitCodes: new Set([1]),
        removeTrailingLineEnding: true,
      };
    case "win32":
      return {
        command: "powershell.exe",
        args: ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", WINDOWS_CREDENTIAL_READER, targetName],
        notFoundExitCodes: new Set([2]),
        removeTrailingLineEnding: false,
      };
    default:
      throw new CredentialStoreError(
        "unsupported_platform",
        "The current platform does not have an MRP credential-store resolver.",
      );
  }
}

async function runCredentialCommand(command, args, options) {
  return execFileAsync(command, args, options);
}

const WINDOWS_CREDENTIAL_READER = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class MrpCredentialReader {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct Credential {
    public UInt32 Flags;
    public UInt32 Type;
    public string TargetName;
    public string Comment;
    public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
    public UInt32 CredentialBlobSize;
    public IntPtr CredentialBlob;
    public UInt32 Persist;
    public UInt32 AttributeCount;
    public IntPtr Attributes;
    public string TargetAlias;
    public string UserName;
  }

  [DllImport("advapi32.dll", EntryPoint = "CredReadW", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern bool CredRead(string target, UInt32 type, Int32 flags, out IntPtr credential);

  [DllImport("advapi32.dll", SetLastError = true)]
  public static extern void CredFree(IntPtr credential);
}
'@

$credentialPointer = [IntPtr]::Zero
if (-not [MrpCredentialReader]::CredRead($args[0], 1, 0, [ref]$credentialPointer)) {
  if ([Runtime.InteropServices.Marshal]::GetLastWin32Error() -eq 1168) {
    exit 2
  }
  exit 3
}

try {
  $credential = [Runtime.InteropServices.Marshal]::PtrToStructure(
    $credentialPointer,
    [type][MrpCredentialReader+Credential]
  )
  if ($credential.CredentialBlobSize -eq 0) {
    exit 4
  }
  $bytes = New-Object byte[] $credential.CredentialBlobSize
  [Runtime.InteropServices.Marshal]::Copy(
    $credential.CredentialBlob,
    $bytes,
    0,
    $credential.CredentialBlobSize
  )
  [Console]::OpenStandardOutput().Write($bytes, 0, $bytes.Length)
} finally {
  [MrpCredentialReader]::CredFree($credentialPointer)
}
`;
