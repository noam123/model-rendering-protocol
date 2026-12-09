import type { MenuItemConstructorOptions } from "electron";

export function createApplicationMenuTemplate(
  platform: NodeJS.Platform,
  toggleFullScreen: () => void,
): MenuItemConstructorOptions[] | null {
  if (platform !== "darwin") {
    return null;
  }
  return [
    { role: "appMenu" },
    { role: "fileMenu" },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        {
          label: "Toggle Full Screen",
          accelerator: "Control+Command+F",
          click: toggleFullScreen,
        },
      ],
    },
    { role: "windowMenu" },
  ];
}
