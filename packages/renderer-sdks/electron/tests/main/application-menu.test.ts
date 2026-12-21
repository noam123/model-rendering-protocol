import assert from "node:assert/strict";
import test from "node:test";
import { createApplicationMenuTemplate } from "../../src/main/application-menu-utils.js";

test("enables the native macOS view menu", () => {
  const toggleFullScreen = () => undefined;
  const template = createApplicationMenuTemplate("darwin", toggleFullScreen);

  assert.ok(template);
  assert.deepEqual(
    template.slice(0, 3).map((item) => item.role),
    ["appMenu", "fileMenu", "editMenu"],
  );
  const viewMenu = template.at(3);
  assert.ok(viewMenu);
  assert.equal(viewMenu.label, "View");
  assert.ok(Array.isArray(viewMenu.submenu));
  const fullScreenItem = viewMenu.submenu.find(
    (item) => typeof item === "object" && item.label === "Toggle Full Screen",
  );
  assert.ok(fullScreenItem && typeof fullScreenItem === "object");
  assert.equal(fullScreenItem.accelerator, "Control+Command+F");
  assert.equal(fullScreenItem.click, toggleFullScreen);
  assert.equal(template.at(4)?.role, "windowMenu");
});

test("leaves application menus unchanged on other platforms", () => {
  assert.equal(
    createApplicationMenuTemplate("win32", () => undefined),
    null,
  );
});
