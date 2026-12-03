/**
 * The one confirmation prompt used before anything is deleted or removed.
 * Every delete/remove action in the system should go through this so the
 * wording and behaviour stay consistent.
 */

function esc(text: string): string {
  return foundry.utils.escapeHTML?.(text) ?? text;
}

/**
 * Ask the user to confirm a deletion.
 *
 * @param what    Name of the thing being deleted (shown in bold; escaped).
 * @param detail  Optional extra sentence, e.g. what will and won't be affected.
 * @param verb    "Delete" (default) or "Remove" — purely wording.
 * @returns true only if the user explicitly confirmed.
 */
export async function confirmDelete(
  what: string,
  detail?: string,
  verb: "Delete" | "Remove" = "Delete"
): Promise<boolean> {
  const confirmed = await foundry.applications.api.DialogV2.confirm({
    window: { title: `Confirm ${verb}` },
    content:
      `<p>${verb} <strong>${esc(what)}</strong>?</p>` +
      (detail ? `<p>${esc(detail)}</p>` : ""),
    modal: true,
    rejectClose: false
  });
  return confirmed === true;
}
