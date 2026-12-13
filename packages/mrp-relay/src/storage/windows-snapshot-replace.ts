import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);
const script = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class MrpSnapshotMove {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  [return: MarshalAs(UnmanagedType.Bool)]
  public static extern bool MoveFileExW(string source, string destination, uint flags);
}
'@
$replaceExisting = 1
$writeThrough = 8
if (-not [MrpSnapshotMove]::MoveFileExW($env:MRP_SNAPSHOT_SOURCE, $env:MRP_SNAPSHOT_DESTINATION, ($replaceExisting -bor $writeThrough))) {
  throw [System.ComponentModel.Win32Exception]::new([Runtime.InteropServices.Marshal]::GetLastWin32Error())
}
`;

/** Windows cannot fsync directory handles; request a write-through same-volume replacement. */
export async function replaceWindowsSnapshot(source: string, destination: string): Promise<void> {
  if (!process.env.SystemRoot) {
    throw new Error("SystemRoot is required for Windows snapshot persistence");
  }
  await execute(
    path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
    ["-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")],
    {
      windowsHide: true,
      env: { ...process.env, MRP_SNAPSHOT_SOURCE: source, MRP_SNAPSHOT_DESTINATION: destination },
    },
  );
}
