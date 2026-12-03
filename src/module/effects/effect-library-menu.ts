/**
 * Effect Library management window (GM only).
 * Registered as a settings menu and also openable from the Effects tab.
 */

import { VueDialog } from "@/module/applications/vue-dialog";
import EffectLibraryManager from "@/module/actor/shared/EffectLibraryManager.vue";

const WINDOW_OPTIONS = {
  window: {
    title: "Effect Library",
    icon: "fas fa-book",
    minimizable: false,
    resizable: false
  },
  position: { width: 640 }
};

/** Settings-menu entry point (Game Settings → Configure Settings → System). */
export class EffectLibraryMenu extends VueDialog {
  constructor(options = {}) {
    super(EffectLibraryManager, {}, { ...options, ...WINDOW_OPTIONS });
  }
}

let openWindow: VueDialog | null = null;

/** Open the library window, or bring it to the front if it's already open. */
export async function openEffectLibrary(): Promise<void> {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Only the GM can edit the Effect Library.");
    return;
  }
  if (openWindow?.rendered) {
    openWindow.bringToFront();
    return;
  }
  openWindow = new EffectLibraryMenu();
  await openWindow.render(true);
}
