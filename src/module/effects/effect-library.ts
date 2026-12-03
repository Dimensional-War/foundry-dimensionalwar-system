/**
 * The world-level Effect Library.
 *
 * The GM defines reusable effects here (stored in a world setting). Anyone with
 * permission can then apply them to actors from the Effects tab or the token
 * HUD. Applying copies the effect onto the actor as an ordinary Active Effect,
 * tagged with a flag so we can tell which library entry it came from.
 *
 * All actor types share the same CharacterDataModel, so a library effect's
 * targets (stats, skills, speeds, ...) exist on every actor type.
 */

import { ref } from "vue";
import {
  DEFAULT_EFFECT_ICON,
  DURATION_MODES,
  EXPIRY_OPTIONS,
  NUMBER_OPS,
  PERCENT_CHANGE_TYPE,
  buildEffectTargetGroups,
  draftToEffectData,
  emptyDraft,
  indexTargets,
  type EffectDraft
} from "./effect-config";

export const SYSTEM_ID = "dimensionalwar";
const LIBRARY_SETTING = "effectLibrary";
const PLAYERS_SETTING = "playersCanApplyEffects";
export const LIBRARY_FLAG = "libraryId";

export interface LibraryEffect extends EffectDraft {
  id: string;
}

/** Bumped whenever the stored library changes, so Vue computeds re-run. */
const libraryVersion = ref(0);
export { libraryVersion };

// ─── Settings ───────────────────────────────────────────────────────────────

export function registerEffectLibrarySettings(): void {
  const { ArrayField, ObjectField } = foundry.data.fields;
  const settings = game.settings as any;

  settings.register(SYSTEM_ID, LIBRARY_SETTING, {
    name: "Effect Library",
    scope: "world",
    config: false, // edited through the menu below
    type: new ArrayField(new ObjectField()),
    default: [],
    onChange: () => {
      libraryVersion.value++;
      // Re-render an open token HUD so its Effects palette reflects the change.
      const tokenHud = (canvas as any)?.hud?.token;
      if (tokenHud?.object) tokenHud.render();
    }
  });

  settings.register(SYSTEM_ID, PLAYERS_SETTING, {
    name: "Players Can Apply Library Effects",
    hint: "Let players apply and remove Effect Library effects on actors they own (from the Effects tab and the token HUD). When off, only the GM can.",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: () => {
      libraryVersion.value++;
    }
  });
}

// ─── Names ──────────────────────────────────────────────────────────────────

/** One word: letters, numbers, "-" and "_" (matches the bot's flag-name syntax). */
export function isValidEffectName(name: string): boolean {
  return /^[\w-]+$/.test(name);
}

/** Make an arbitrary name usable as a library effect name ("Shield Spell" → "Shield-Spell"). */
export function toEffectName(name: string): string {
  return name.trim().replace(/\s+/g, "-").replace(/[^\w-]/g, "") || "Effect";
}

// ─── Reading / writing the library ──────────────────────────────────────────

function newId(): string {
  return foundry.utils.randomID(16);
}

/** Coerce a stored entry into a complete, well-typed LibraryEffect. */
function normalize(raw: any): LibraryEffect {
  const base = emptyDraft();
  const changes = Array.isArray(raw?.changes) ? raw.changes : [];
  return {
    ...base,
    id: typeof raw?.id === "string" && raw.id ? raw.id : newId(),
    name: typeof raw?.name === "string" && raw.name.trim() ? raw.name : "Effect",
    img: typeof raw?.img === "string" && raw.img ? raw.img : DEFAULT_EFFECT_ICON,
    description: typeof raw?.description === "string" ? raw.description : "",
    group: typeof raw?.group === "string" ? raw.group.trim() : "",
    removeOnKo: raw?.removeOnKo !== false,
    disabled: false,
    showOnToken: raw?.showOnToken !== false,
    durationMode: raw?.durationMode ?? "permanent",
    durationValue: Number(raw?.durationValue) || base.durationValue,
    expiry: typeof raw?.expiry === "string" ? raw.expiry : base.expiry,
    changes: changes
      .filter((c: any) => c && typeof c.key === "string" && c.key)
      .map((c: any) => ({
        key: c.key as string,
        type: typeof c.type === "string" ? c.type : "add",
        value: typeof c.value === "boolean" ? c.value : Number(c.value) || 0
      }))
  };
}

/** The library, sorted by category then name. Reactive via `libraryVersion`. */
export function getLibrary(): LibraryEffect[] {
  void libraryVersion.value;
  const raw = ((game.settings as any).get(SYSTEM_ID, LIBRARY_SETTING) ?? []) as any[];
  return raw
    .map(normalize)
    .sort(
      (a, b) =>
        // Uncategorised effects sort after every named category.
        Number(!a.group) - Number(!b.group) ||
        a.group.localeCompare(b.group) ||
        a.name.localeCompare(b.name)
    );
}

async function writeLibrary(list: LibraryEffect[]): Promise<void> {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Only the GM can edit the Effect Library.");
    return;
  }
  await (game.settings as any).set(SYSTEM_ID, LIBRARY_SETTING, list);
}

/** Create or replace a library effect (matched by id). Returns the saved entry. */
export async function saveLibraryEffect(
  draft: EffectDraft,
  id?: string | null
): Promise<LibraryEffect> {
  const entry = normalize({ ...draft, id: id ?? newId() });

  // The IRC bot uses a library effect's NAME as its flag name (`!flag <char>
  // <flagname>`), and flag names are single tokens — so a library effect's name
  // must be one word, and unique.
  if (!isValidEffectName(entry.name)) {
    throw new Error(
      `"${entry.name}" can't be used as a library effect name: use one word of letters, numbers, - or _ (no spaces). The IRC bot uses the name as the flag name.`
    );
  }
  const clash = getLibrary().find(
    e => e.id !== entry.id && e.name.toLowerCase() === entry.name.toLowerCase()
  );
  if (clash) {
    throw new Error(`A library effect named "${entry.name}" already exists.`);
  }

  const list = getLibrary().filter(e => e.id !== entry.id);
  list.push(entry);
  await writeLibrary(list);
  return entry;
}

export async function deleteLibraryEffect(id: string): Promise<void> {
  await writeLibrary(getLibrary().filter(e => e.id !== id));
}

export async function duplicateLibraryEffect(id: string): Promise<void> {
  const source = getLibrary().find(e => e.id === id);
  if (!source) return;
  // Names must be unique (and single-word), so number the copy.
  const taken = new Set(getLibrary().map(e => e.name.toLowerCase()));
  let name = `${source.name}-copy`;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${source.name}-copy${n}`;
  await saveLibraryEffect({ ...source, name });
}

// ─── JSON import / export ───────────────────────────────────────────────────

export const EXPORT_TYPE = "dimensionalwar.effectLibrary";
export const EXPORT_VERSION = 1;

/** What an exported effect looks like (no id — ids are local to a world). */
export type ExportedEffect = Omit<LibraryEffect, "id" | "disabled">;

/** Serialise some (or all) library effects to a JSON string. */
export function exportLibraryJson(ids?: string[]): string {
  const wanted = ids ? new Set(ids) : null;
  const effects: ExportedEffect[] = getLibrary()
    .filter(e => !wanted || wanted.has(e.id))
    .map(({ id: _id, disabled: _disabled, ...rest }) => rest);
  return JSON.stringify({ type: EXPORT_TYPE, version: EXPORT_VERSION, effects }, null, 2);
}

/** Offer the library (or a subset) to the browser as a .json download. */
export function downloadLibraryJson(ids?: string[]): void {
  const stamp = new Date().toISOString().slice(0, 10);
  foundry.utils.saveDataToFile(
    exportLibraryJson(ids),
    "application/json",
    `dw-effect-library-${stamp}.json`
  );
}

export interface ParsedImport {
  effects: LibraryEffect[];
  /** Problems that skipped an entry entirely. */
  errors: string[];
  /** Things that were fixed up or look suspicious but were still imported. */
  warnings: string[];
}

/**
 * Parse and validate import text. Accepts the export envelope, a bare array of
 * effects, or a single effect object. Never throws; problems are reported.
 */
export function parseLibraryImport(text: string): ParsedImport {
  const out: ParsedImport = { effects: [], errors: [], warnings: [] };

  let data: any;
  try {
    data = JSON.parse(text);
  } catch (err) {
    out.errors.push(`Not valid JSON (${err instanceof Error ? err.message : err}).`);
    return out;
  }

  const rawList: any[] = Array.isArray(data)
    ? data
    : Array.isArray(data?.effects)
      ? data.effects
      : data && typeof data === "object" && typeof data.name === "string"
        ? [data]
        : [];
  if (!rawList.length) {
    out.errors.push("No effects found in this file.");
    return out;
  }
  if (data?.type && data.type !== EXPORT_TYPE) {
    out.warnings.push(`File type is "${data.type}", expected "${EXPORT_TYPE}". Importing anyway.`);
  }

  const targets = indexTargets(buildEffectTargetGroups());
  const validOps = new Set<string>(NUMBER_OPS.map(o => o.value));

  rawList.forEach((raw, index) => {
    const label = typeof raw?.name === "string" && raw.name ? `"${raw.name}"` : `#${index + 1}`;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      out.errors.push(`Entry ${label} is not an object.`);
      return;
    }
    const warn = (msg: string) => out.warnings.push(`${label}: ${msg}`);

    const name = toEffectName(typeof raw.name === "string" ? raw.name : "");
    if (name !== raw.name) warn(`name changed to "${name}" (one word: letters, numbers, - or _).`);

    let durationMode = raw.durationMode ?? "permanent";
    if (!DURATION_MODES.some(m => m.value === durationMode)) {
      warn(`unknown duration "${durationMode}", using permanent.`);
      durationMode = "permanent";
    }
    let expiry = raw.expiry;
    if (expiry !== undefined && !EXPIRY_OPTIONS.some(e => e.value === expiry)) {
      warn(`unknown expiry "${expiry}", using turnStart.`);
      expiry = undefined;
    }

    const changes: any[] = [];
    for (const c of Array.isArray(raw.changes) ? raw.changes : []) {
      if (!c || typeof c.key !== "string" || !c.key) {
        warn("a change without a path was dropped.");
        continue;
      }
      const target = targets.get(c.key);
      if (!target) warn(`path "${c.key}" is not a known target (kept, but may do nothing).`);

      let type = typeof c.type === "string" ? c.type : "add";
      let value = c.value;
      // Accept the stored form of percent changes (signed) as well as the editor form.
      if (type === PERCENT_CHANGE_TYPE) {
        const n = Number(value) || 0;
        type = n >= 0 ? "percentUp" : "percentDown";
        value = Math.abs(n);
      }
      if (target?.kind === "boolean") {
        if (type !== "override") warn(`"${c.key}" is on/off; type "${type}" changed to "override".`);
        type = "override";
        value = value === true || value === "true" || value === 1;
      } else {
        if (!validOps.has(type)) {
          warn(`unknown change type "${type}" on "${c.key}", using add.`);
          type = "add";
        }
        if (!Number.isFinite(Number(value))) {
          warn(`value "${value}" on "${c.key}" is not a number, using 0.`);
        }
      }
      changes.push({ key: c.key, type, value });
    }

    out.effects.push(normalize({ ...raw, name, durationMode, expiry, changes, id: undefined }));
  });

  return out;
}

export type ImportConflictMode = "rename" | "overwrite" | "skip";

export interface ImportResult {
  added: number;
  overwritten: number;
  renamed: number;
  skipped: number;
}

/** Merge parsed effects into the library with a single write. */
export async function importLibraryEffects(
  incoming: LibraryEffect[],
  mode: ImportConflictMode
): Promise<ImportResult> {
  const result: ImportResult = { added: 0, overwritten: 0, renamed: 0, skipped: 0 };
  if (!game.user?.isGM) {
    ui.notifications?.warn("Only the GM can edit the Effect Library.");
    return result;
  }

  const list = getLibrary();
  const byName = () => new Map(list.map((e, i) => [e.name.toLowerCase(), i]));

  for (const entry of incoming) {
    const existingAt = byName().get(entry.name.toLowerCase());
    if (existingAt === undefined) {
      list.push({ ...entry, id: newId() });
      result.added++;
    } else if (mode === "skip") {
      result.skipped++;
    } else if (mode === "overwrite") {
      list[existingAt] = { ...entry, id: list[existingAt].id };
      result.overwritten++;
    } else {
      const taken = new Set(list.map(e => e.name.toLowerCase()));
      let name = `${entry.name}-2`;
      for (let n = 3; taken.has(name.toLowerCase()); n++) name = `${entry.name}-${n}`;
      list.push({ ...entry, name, id: newId() });
      result.renamed++;
    }
  }

  await writeLibrary(list);
  return result;
}

// ─── Permissions ────────────────────────────────────────────────────────────

/** May the current user apply/remove library effects on this actor? */
export function canApplyLibraryEffects(actor: any): boolean {
  if (!actor) return false;
  if (game.user?.isGM) return true;
  const allowed = (game.settings as any).get(SYSTEM_ID, PLAYERS_SETTING);
  return !!allowed && !!actor.isOwner;
}

// ─── Applying ───────────────────────────────────────────────────────────────

/** The actor's effect that came from this library entry, if any. */
export function findAppliedEffect(actor: any, libraryId: string): any | undefined {
  return (actor.effects?.contents ?? []).find(
    (e: any) => e.getFlag?.(SYSTEM_ID, LIBRARY_FLAG) === libraryId
  );
}

export function isApplied(actor: any, libraryId: string): boolean {
  return !!findAppliedEffect(actor, libraryId);
}

export async function applyLibraryEffect(actor: any, entry: LibraryEffect): Promise<void> {
  if (isApplied(actor, entry.id)) return;
  const data = draftToEffectData(
    { ...entry, disabled: false },
    { origin: actor.uuid, transfer: false, flags: { [SYSTEM_ID]: { [LIBRARY_FLAG]: entry.id } } }
  );
  await actor.createEmbeddedDocuments("ActiveEffect", [data]);
}

export async function removeLibraryEffect(actor: any, libraryId: string): Promise<void> {
  const existing = (actor.effects?.contents ?? []).filter(
    (e: any) => e.getFlag?.(SYSTEM_ID, LIBRARY_FLAG) === libraryId
  );
  if (existing.length) {
    await actor.deleteEmbeddedDocuments(
      "ActiveEffect",
      existing.map((e: any) => e.id)
    );
  }
}

/**
 * Apply (or, if `apply` is false, remove) a library effect on several actors,
 * skipping any the user can't edit and de-duplicating shared actors.
 */
export async function setLibraryEffectOnActors(
  actors: any[],
  entry: LibraryEffect,
  apply: boolean
): Promise<void> {
  const unique = [...new Map(actors.filter(Boolean).map(a => [a.uuid, a])).values()];
  for (const actor of unique) {
    if (!canApplyLibraryEffects(actor)) continue;
    if (apply) await applyLibraryEffect(actor, entry);
    else await removeLibraryEffect(actor, entry.id);
  }
}

// ─── IRC bot API (by call name) ─────────────────────────────────────────────

export type CallnameAction = "on" | "off" | "toggle";

export interface CallnameResult {
  ok: boolean;
  /** Human-readable summary the bot can print straight into IRC. */
  message: string;
}

function sameCallname(a: unknown, b: unknown): boolean {
  return (
    typeof a === "string" &&
    typeof b === "string" &&
    a.trim() !== "" &&
    a.trim().toLowerCase() === b.trim().toLowerCase()
  );
}

/**
 * Actors whose own call name matches. Tokens on the current scene win (so
 * several tokens sharing a call name — e.g. a group of enemies — are all
 * affected, including unlinked ones); if none are on the scene, fall back to
 * world actors.
 */
export function findActorsByCallname(callname: string): any[] {
  const byUuid = new Map<string, any>();
  const sceneTokens: any[] = Array.from((canvas as any)?.scene?.tokens ?? []);
  for (const token of sceneTokens) {
    const actor = token.actor;
    if (actor && sameCallname(actor.system?.callname, callname)) {
      byUuid.set(actor.uuid, actor);
    }
  }
  if (byUuid.size) return [...byUuid.values()];

  for (const actor of (game.actors as any)?.contents ?? []) {
    if (sameCallname(actor.system?.callname, callname)) {
      byUuid.set(actor.uuid, actor);
    }
  }
  return [...byUuid.values()];
}

/** Find a library effect by its name (the bot's "flag name"), ignoring case. */
export function findLibraryEffectByName(name: string): LibraryEffect | undefined {
  return getLibrary().find(e => e.name.toLowerCase() === String(name ?? "").trim().toLowerCase());
}

/**
 * Apply / remove / toggle a library effect on the character(s) with the given
 * call name. `effect` is the library effect's name (the bot's flag name). Meant to run on a GM client (the Kefka sync module calls it for
 * IRC commands), so it ignores the "players can apply" setting.
 */
export async function applyEffectByCallname(opts: {
  character: string;
  effect: string;
  action?: CallnameAction;
}): Promise<CallnameResult> {
  const action: CallnameAction = opts.action ?? "toggle";
  if (!["on", "off", "toggle"].includes(action)) {
    return { ok: false, message: `Unknown action "${action}" (use on, off or toggle).` };
  }
  if (!game.user?.isGM) {
    return { ok: false, message: "Effects can only be applied from a GM client." };
  }

  const entry = findLibraryEffectByName(opts.effect);
  if (!entry) {
    return { ok: false, message: `No library effect named "${opts.effect}".` };
  }
  const actors = findActorsByCallname(opts.character);
  if (!actors.length) {
    return { ok: false, message: `No character with call name "${opts.character}".` };
  }

  const added: string[] = [];
  const removed: string[] = [];
  const unchanged: string[] = [];
  for (const actor of actors) {
    const has = isApplied(actor, entry.id);
    const wantOn = action === "toggle" ? !has : action === "on";
    if (wantOn && !has) {
      await applyLibraryEffect(actor, entry);
      added.push(actor.name);
    } else if (!wantOn && has) {
      await removeLibraryEffect(actor, entry.id);
      removed.push(actor.name);
    } else {
      unchanged.push(actor.name);
    }
  }

  const parts: string[] = [];
  if (added.length) parts.push(`${entry.name} applied to ${added.join(", ")}`);
  if (removed.length) parts.push(`${entry.name} removed from ${removed.join(", ")}`);
  if (unchanged.length) {
    parts.push(
      `${entry.name} already ${action === "off" ? "off" : "on"} for ${unchanged.join(", ")}`
    );
  }
  return { ok: true, message: parts.join("; ") + "." };
}

// ─── KO handling ────────────────────────────────────────────────────────────

export const REMOVE_ON_KO_FLAG = "removeOnKo";

/** Remove every effect on the actor that is set to "Remove effect on KO". */
export async function removeKoEffects(actor: any): Promise<string[]> {
  const doomed = (actor.effects?.contents ?? []).filter(
    (e: any) => e.getFlag?.(SYSTEM_ID, REMOVE_ON_KO_FLAG) === true
  );
  if (doomed.length) {
    await actor.deleteEmbeddedDocuments(
      "ActiveEffect",
      doomed.map((e: any) => e.id)
    );
  }
  return doomed.map((e: any) => e.name as string);
}

/**
 * A character was KO'd (IRC `!ko`): remove its "Remove effect on KO" effects.
 * Like applyEffectByCallname, this is meant to run on a GM client.
 */
export async function koByCallname(opts: { character: string }): Promise<CallnameResult> {
  if (!game.user?.isGM) {
    return { ok: false, message: "Effects can only be changed from a GM client." };
  }
  const actors = findActorsByCallname(opts.character);
  if (!actors.length) {
    return { ok: false, message: `No character with call name "${opts.character}".` };
  }
  const parts: string[] = [];
  for (const actor of actors) {
    const removed = await removeKoEffects(actor);
    if (removed.length) parts.push(`${removed.join(", ")} removed from ${actor.name}`);
  }
  return {
    ok: true,
    message: parts.length ? parts.join("; ") + "." : "No effects to remove on KO."
  };
}
