/**
 * Token HUD integration for the Effect Library.
 *
 * Adds a "Custom Effects" button + palette to the token HUD's right column
 * (next to Foundry's status-effects button). Clicking an entry applies that
 * library effect to the token — or to every selected token, when the HUD's
 * token is part of a multi-selection. Clicking an applied entry removes it.
 *
 * The palette uses Foundry's own `palette palette-list` markup, so it picks up
 * the HUD's built-in styling, open/close handling and "active" highlighting.
 */

import {
  canApplyLibraryEffects,
  getLibrary,
  isApplied,
  setLibraryEffectOnActors
} from "./effect-library";

export const HUD_PALETTE = "libraryEffects";
export const HUD_ACTION = "applyLibraryEffect";

/** Called from the `renderTokenHUD` hook. */
export function injectEffectsPalette(hud: any, html: HTMLElement): void {
  const actor = hud?.document?.actor;
  if (!actor || !canApplyLibraryEffects(actor)) return;

  const library = getLibrary();
  if (library.length === 0) return;

  const rightCol = html.querySelector(".col.right");
  if (!rightCol) return;

  // Button
  const button = document.createElement("button");
  button.type = "button";
  button.className = "control-icon";
  button.dataset.action = "togglePalette";
  button.dataset.palette = HUD_PALETTE;
  button.dataset.tooltip = "Custom Effects";
  button.setAttribute("aria-label", "Custom Effects");
  const icon = document.createElement("i");
  icon.className = "fa-solid fa-wand-sparkles";
  icon.setAttribute("inert", "");
  button.append(icon);

  // Palette
  const palette = document.createElement("div");
  palette.className = "palette palette-list";
  palette.dataset.palette = HUD_PALETTE;

  let lastGroup: string | null = null;
  for (const entry of library) {
    const group = entry.group || "";
    // Section headings only when the library actually uses categories.
    if (group !== lastGroup && library.some(e => e.group)) {
      const heading = document.createElement("div");
      heading.className = "dw-palette-heading";
      heading.textContent = group || "Other";
      palette.append(heading);
    }
    lastGroup = group;

    const row = document.createElement("a");
    row.className = "palette-list-entry";
    if (isApplied(actor, entry.id)) row.classList.add("active");
    row.dataset.action = HUD_ACTION;
    row.dataset.effectId = entry.id;
    row.dataset.tooltipText = entry.description || entry.name;

    const label = document.createElement("span");
    const img = document.createElement("img");
    img.src = entry.img;
    img.alt = "";
    label.append(img, document.createTextNode(entry.name));
    row.append(label);
    palette.append(row);
  }

  // Sit right after the core status-effects palette, like core's own buttons.
  const anchor = rightCol.querySelector('.palette[data-palette="effects"]');
  if (anchor) {
    anchor.after(button, palette);
  } else {
    rightCol.append(button, palette);
  }
}

/** The `applyLibraryEffect` HUD action. `hud` is the TokenHUD instance. */
export async function onApplyLibraryEffect(
  hud: any,
  target: HTMLElement
): Promise<void> {
  const entry = getLibrary().find(e => e.id === target.dataset.effectId);
  const hudActor = hud?.document?.actor;
  if (!entry || !hudActor) return;

  // Act on the whole selection if the HUD's token is part of it.
  const controlled: any[] = (canvas as any)?.tokens?.controlled ?? [];
  const hudToken = hud.object;
  const tokens = controlled.some(t => t.id === hudToken?.id)
    ? controlled
    : [hudToken];
  const actors = tokens.map(t => t?.actor).filter(Boolean);

  // Direction follows the HUD token's own state, so a mixed selection
  // converges on "all have it" / "none have it" rather than flip-flopping.
  const apply = !isApplied(hudActor, entry.id);
  // No delete-confirmation here on purpose: the HUD palette is a quick on/off
  // toggle, so removing an applied effect happens immediately.
  await setLibraryEffectOnActors(actors, entry, apply);
  target.classList.toggle("active", apply);
}
