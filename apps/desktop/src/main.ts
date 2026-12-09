import { app } from "electron";
import { ElectronMrpConsumerApplication } from "@mrp/electron-sdk";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prepareProfileUserDataDirectory, resolveDesktopLaunchConfiguration } from "./profile-launch-utils.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const assetsDirectory = path.join(currentDirectory, "assets");
const launchConfiguration = await resolveDesktopLaunchConfiguration();
if (launchConfiguration.userDataDirectory) {
  prepareProfileUserDataDirectory(launchConfiguration.userDataDirectory);
  app.setPath("userData", launchConfiguration.userDataDirectory);
}
const consumerApplication = new ElectronMrpConsumerApplication({
  applicationName: launchConfiguration.applicationName,
  ...(launchConfiguration.connection ? { connection: launchConfiguration.connection } : {}),
  icons: {
    dockIconPath: path.join(assetsDirectory, "dock.png"),
    trayIconPath: path.join(assetsDirectory, "tray.png"),
    trayIcon2xPath: path.join(assetsDirectory, "tray@2x.png"),
  },
  appearance: launchConfiguration.appearance,
  layoutCustomization: { enabled: true },
  window: launchConfiguration.window,
});

app.setName(launchConfiguration.applicationName);
app.whenReady().then(() => {
  consumerApplication.start();
});
app.on("activate", () => {
  consumerApplication.activate();
});
app.on("before-quit", () => {
  consumerApplication.stop();
});
