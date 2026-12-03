/**
 * Friendly configuration + helpers for the Effects tab.
 *
 * Foundry's stock Active Effect editor asks the user to type raw data paths
 * ("system.statistics.strength.value") and pick a "change type". This module
 * maps those to plain-language targets and operations so effects can be built
 * by picking from lists. It targets the Foundry v14 effect data shape
 * (`system.changes` with string `type`s and a `phase`).
 */

export type TargetKind = "number" | "boolean";

export interface EffectTarget {
  /** Full path on the actor, e.g. "system.statistics.strength.value". */
  key: string;
  label: string;
  kind: TargetKind;
  /**
   * When the change is applied. Most targets are stored/seed values and use
   * "initial". Calculated totals (see "Totals & Maximums") only exist after the
   * actor finishes preparing its data, so they use "final".
   */
  phase?: "initial" | "final";
}

export interface EffectTargetGroup {
  label: string;
  targets: EffectTarget[];
}

/**
 * Operations offered in the editor. "percentUp"/"percentDown" are editor-only
 * wording for this system's own "percent" change type (see
 * registerPercentChangeType), which stores a signed percentage: +20 / -20.
 */
export type NumberOp =
  | "add"
  | "subtract"
  | "multiply"
  | "percentUp"
  | "percentDown"
  | "override"
  | "upgrade"
  | "downgrade";

export interface OpOption {
  value: NumberOp;
  label: string;
  hint: string;
}

/** Plain-language operations for numeric targets. */
export const NUMBER_OPS: OpOption[] = [
  { value: "add", label: "Increase by", hint: "Adds the amount to the current value." },
  { value: "subtract", label: "Decrease by", hint: "Subtracts the amount from the current value." },
  { value: "multiply", label: "Multiply by", hint: "Multiplies the current value (2 = double, 0.5 = half)." },
  { value: "percentUp", label: "Increase by %", hint: "Raises the value by a percentage (20 = +20%, 100 = double)." },
  { value: "percentDown", label: "Decrease by %", hint: "Lowers the value by a percentage (20 = −20%, 50 = half)." },
  { value: "override", label: "Set to", hint: "Replaces the value, whatever it was." },
  { value: "upgrade", label: "Raise to at least", hint: "Only helps if the current value is lower than this." },
  { value: "downgrade", label: "Lower to at most", hint: "Caps the value so it can't go above this." }
];

/** Shape of a single change as stored on the effect (v14). */
export interface EffectChange {
  key: string;
  type: string;
  value: unknown;
  phase?: string;
  priority?: number | null;
}

const SKILL_CATEGORY_LABELS: Record<string, string> = {
  movement: "Movement",
  senses: "Senses",
  utility: "Utility",
  combat: "Combat",
  magic: "Magic",
  artisan: "Artisan",
  fieldTraining: "Field Training"
};

const STAT_NAMES: Array<[string, string]> = [
  ["health", "Health"],
  ["awareness", "Awareness"],
  ["dexterity", "Dexterity"],
  ["strength", "Strength"],
  ["spirit", "Spirit"],
  ["luck", "Luck"]
];

/**
 * Build the catalog of things an effect can change, grouped for the picker.
 * Skills are read from the data model schema (not from a particular actor), so
 * the list always matches the model and works with no actor at all — every
 * actor type shares the same CharacterDataModel fields.
 */
export function buildEffectTargetGroups(): EffectTargetGroup[] {
  const groups: EffectTargetGroup[] = [];

  groups.push({
    label: "Statistics",
    targets: STAT_NAMES.map(([id, label]) => ({
      key: `system.statistics.${id}.value`,
      label,
      kind: "number" as const
    }))
  });

  groups.push({
    label: "Resources",
    targets: [
      { key: "system.resources.hp.max", label: "Max HP", kind: "number" },
      { key: "system.resources.mp.max", label: "Max MP", kind: "number" }
    ]
  });

  groups.push({
    label: "Soak",
    targets: [
      { key: "system.soak.physicalBase", label: "Physical Soak (base)", kind: "number" },
      { key: "system.soak.magicalBase", label: "Magical Soak (base)", kind: "number" },
      { key: "system.soak.armoredPhysical", label: "Physical Soak (armor)", kind: "number" },
      { key: "system.soak.armoredMagical", label: "Magical Soak (armor)", kind: "number" },
      { key: "system.soak.shieldSoak", label: "Shield Soak", kind: "number" }
    ]
  });

  // Computed by SystemActor.prepareDerivedData, so these apply in the "final"
  // phase (after the totals exist) and stack on top of base + armor + etc.
  groups.push({
    label: "Totals & Maximums (calculated)",
    targets: [
      { key: "system.derived.soak.physical", label: "Total Physical Soak", kind: "number", phase: "final" },
      { key: "system.derived.soak.magical", label: "Total Magical Soak", kind: "number", phase: "final" },
      { key: "system.derived.soak.shield", label: "Shield Soak (per hit)", kind: "number", phase: "final" },
      { key: "system.derived.trance.max", label: "Trance Max", kind: "number", phase: "final" },
      { key: "system.derived.limitBreak.max", label: "Limit Break Max", kind: "number", phase: "final" },
      { key: "system.resources.hp.min", label: "Lowest HP (death threshold)", kind: "number", phase: "final" }
    ]
  });

  groups.push({
    label: "Speed",
    targets: [
      { key: "system.speeds.walking", label: "Walking Speed", kind: "number" },
      { key: "system.speeds.acrobatics", label: "Acrobatics Speed", kind: "number" },
      { key: "system.speeds.swimming", label: "Swimming Speed", kind: "number" },
      { key: "system.speeds.burrowing", label: "Burrowing Speed", kind: "number" },
      { key: "system.speeds.flying", label: "Flying Speed", kind: "number" }
    ]
  });

  groups.push({
    label: "Senses (bonus)",
    targets: ["sight", "hearing", "smell", "taste", "touch"].map(s => ({
      key: `system.bonuses.senses.${s}`,
      label: s.charAt(0).toUpperCase() + s.slice(1),
      kind: "number" as const
    }))
  });

  groups.push({
    label: "Movement Abilities",
    targets: [
      { key: "system.movementFlags.hasFlight", label: "Flight", kind: "boolean" },
      { key: "system.movementFlags.hasImprovedFlight", label: "Improved Flight", kind: "boolean" },
      { key: "system.movementFlags.hasParkour", label: "Parkour", kind: "boolean" },
      { key: "system.movementFlags.hasTeleport", label: "Teleport", kind: "boolean" },
      { key: "system.movementFlags.hasCrossCountry", label: "Cross-Country", kind: "boolean" },
      { key: "system.movementFlags.burrowing", label: "Burrowing Level", kind: "number" }
    ]
  });

  // Skills: one group per category, each skill gets a Level and a Bonus entry.
  // Skills stored as arrays (Breath Weapon, Vehicle Operation) are skipped.
  const { SchemaField } = foundry.data.fields;
  const schema = (CONFIG.Actor.dataModels as any)?.pc?.defineSchema?.();
  const skillCategories = schema?.skills?.fields as Record<string, any> | undefined;
  if (skillCategories) {
    for (const [category, catField] of Object.entries(skillCategories)) {
      if (!(catField instanceof SchemaField)) continue;
      const targets: EffectTarget[] = [];
      for (const [skillName, skillField] of Object.entries<any>(catField.fields)) {
        if (!(skillField instanceof SchemaField) || !skillField.fields?.level) continue;
        targets.push({
          key: `system.skills.${category}.${skillName}.level`,
          label: `${skillName} — Level`,
          kind: "number"
        });
        targets.push({
          key: `system.skills.${category}.${skillName}.bonus`,
          label: `${skillName} — Bonus`,
          kind: "number"
        });
      }
      if (targets.length) {
        groups.push({
          label: `Skills: ${SKILL_CATEGORY_LABELS[category] ?? category}`,
          targets
        });
      }
    }
  }

  return groups;
}

/** Example import/export file, shown in the paths reference. */
export const FORMAT_EXAMPLE = JSON.stringify(
  {
    type: "dimensionalwar.effectLibrary",
    version: 1,
    effects: [
      {
        name: "Haste",
        img: "icons/svg/aura.svg",
        description: "Faster and more agile.",
        group: "Buffs",
        removeOnKo: true,
        showOnToken: true,
        durationMode: "rounds",
        durationValue: 3,
        expiry: "turnStart",
        changes: [
          { key: "system.speeds.walking", type: "add", value: 5 },
          { key: "system.statistics.dexterity.value", type: "percentUp", value: 20 },
          { key: "system.movementFlags.hasParkour", type: "override", value: true }
        ]
      }
    ]
  },
  null,
  2
);

/** The full paths reference as a Markdown document. */
export function buildPathsReferenceMarkdown(): string {
  const esc = (s: string) => s.replace(/\|/g, "\\|");
  const lines: string[] = [
    "# Dimensional War — Effect Paths Reference",
    "",
    "Every path an Effect Library effect can change. Use these as the `key` of a change in import JSON.",
    "",
    "## Change types",
    "",
    "| Type | Label | Description |",
    "| --- | --- | --- |",
    ...NUMBER_OPS.map(o => `| \`${o.value}\` | ${esc(o.label)} | ${esc(o.hint)} |`),
    "| `override` | Set to | Always used for on/off abilities, with value `true` or `false`. |",
    "",
    "## Durations",
    "",
    `- \`durationMode\`: ${DURATION_MODES.map(m => `\`${m.value}\``).join(", ")}`,
    `- \`expiry\` (rounds/turns only): ${EXPIRY_OPTIONS.map(e => `\`${e.value}\``).join(", ")}`,
    "- Effect names must be one word: letters, numbers, `-` or `_`.",
    "",
    "## Paths",
    ""
  ];
  for (const g of buildEffectTargetGroups()) {
    lines.push(`### ${g.label}`, "", "| Name | Path | Kind | Phase |", "| --- | --- | --- | --- |");
    for (const t of g.targets) {
      lines.push(
        `| ${esc(t.label)} | \`${t.key}\` | ${t.kind === "boolean" ? "on/off" : "number"} | ${
          t.phase === "final" ? "calculated" : "initial"
        } |`
      );
    }
    lines.push("");
  }
  lines.push("## JSON format", "", "```json", FORMAT_EXAMPLE, "```", "");
  return lines.join("\n");
}

export function downloadPathsReferenceMarkdown(): void {
  foundry.utils.saveDataToFile(
    buildPathsReferenceMarkdown(),
    "text/markdown",
    "dw-effect-paths-reference.md"
  );
}

let phaseByKey: Map<string, "initial" | "final"> | null = null;

/** Which application phase a target key needs (unknown keys use "initial"). */
export function phaseForKey(key: string): "initial" | "final" {
  if (!phaseByKey) {
    phaseByKey = new Map();
    for (const g of buildEffectTargetGroups()) {
      for (const t of g.targets) phaseByKey.set(t.key, t.phase ?? "initial");
    }
  }
  return phaseByKey.get(key) ?? "initial";
}

/** Flat lookup of every known target by its full key. */
export function indexTargets(groups: EffectTargetGroup[]): Map<string, EffectTarget> {
  const map = new Map<string, EffectTarget>();
  for (const g of groups) for (const t of g.targets) map.set(t.key, t);
  return map;
}

// ─── Reading effects ────────────────────────────────────────────────────────

/** Read an effect's changes regardless of the Foundry data shape. */
export function getEffectChanges(effect: any): EffectChange[] {
  const raw = effect?.system?.changes ?? effect?.changes ?? [];
  return Array.from(raw as EffectChange[]);
}

function fmtNumber(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

/** The change type this system adds for "Increase/Decrease by N%". */
export const PERCENT_CHANGE_TYPE = "percent";

/**
 * Register the "percent" Active Effect change type with Foundry (call from the
 * init hook, before any effect is prepared). The value is a signed percentage
 * applied to the current value: 20 = +20%, -20 = -20%. Applied in the same
 * stage as "multiply".
 */
export function registerPercentChangeType(): void {
  (CONFIG.ActiveEffect as any).changeTypes[PERCENT_CHANGE_TYPE] = {
    label: "Percent",
    defaultPriority: 10,
    handler: (
      doc: any,
      change: any,
      { field, modifyTarget = true }: { field?: any; modifyTarget?: boolean } = {}
    ) => {
      const current = foundry.utils.getProperty(doc, change.key);
      const pct = Number(change.value);
      if (typeof current !== "number" || !Number.isFinite(pct)) return;
      let updated = current * (1 + pct / 100);
      // Let the field tidy the result (e.g. round integer fields), like core does.
      if (field?.clean) updated = field.clean(updated, { persisted: false });
      if (modifyTarget) foundry.utils.setProperty(doc, change.key, updated);
    }
  };
}

/** Short human-readable description of a single change, e.g. "+5 Strength". */
export function describeChange(
  change: EffectChange,
  targets: Map<string, EffectTarget>
): string {
  const target = targets.get(change.key);
  const name = target?.label ?? change.key;

  if (target?.kind === "boolean") {
    const on = change.value === true || change.value === "true";
    return on ? `Gains ${name}` : `Loses ${name}`;
  }

  const num = Number(change.value);
  const val = Number.isFinite(num) ? fmtNumber(num) : String(change.value ?? "");
  switch (change.type) {
    case "add":
      return `${num < 0 ? "−" + fmtNumber(Math.abs(num)) : "+" + val} ${name}`;
    case "subtract":
      return `${num < 0 ? "+" + fmtNumber(Math.abs(num)) : "−" + val} ${name}`;
    case "multiply":
      return `${name} ×${val}`;
    case PERCENT_CHANGE_TYPE:
      return `${num < 0 ? "−" : "+"}${fmtNumber(Math.abs(num))}% ${name}`;
    case "percentUp":
      return `+${val}% ${name}`;
    case "percentDown":
      return `−${val}% ${name}`;
    case "override":
      return `${name} = ${val}`;
    case "upgrade":
      return `${name} at least ${val}`;
    case "downgrade":
      return `${name} at most ${val}`;
    default:
      return `${name}: ${change.type} ${val}`;
  }
}

// ─── Duration ───────────────────────────────────────────────────────────────

export type DurationMode =
  | "permanent"
  | "rounds"
  | "turns"
  | "seconds"
  | "minutes"
  | "hours";

export const DURATION_MODES: Array<{ value: DurationMode; label: string }> = [
  { value: "permanent", label: "Until turned off" },
  { value: "rounds", label: "Rounds" },
  { value: "turns", label: "Turns" },
  { value: "seconds", label: "Seconds" },
  { value: "minutes", label: "Minutes" },
  { value: "hours", label: "Hours" }
];

/** Friendly labels for when a timed effect runs out. */
export const EXPIRY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "turnStart", label: "At the start of its turn" },
  { value: "turnEnd", label: "At the end of its turn" },
  { value: "roundStart", label: "At the start of the round" },
  { value: "roundEnd", label: "At the end of the round" }
];

export function durationModeOf(effect: any): DurationMode {
  const d = effect?._source?.duration ?? effect?.duration ?? {};
  const value = d.value;
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return "permanent";
  }
  const units = d.units as string;
  return (DURATION_MODES.some(m => m.value === units) ? units : "rounds") as DurationMode;
}

/** Compact duration text for the list, e.g. "3 rounds left" or "Permanent". */
export function describeDuration(effect: any): string {
  const mode = durationModeOf(effect);
  if (mode === "permanent") return "Until turned off";
  const d = effect.duration ?? {};
  const label: string | undefined = d.label;
  if (effect.disabled) return `${effect._source?.duration?.value} ${mode}`;
  if (d.expired) return "Expired";
  return label ? `${label} left` : `${effect._source?.duration?.value} ${mode}`;
}

// ─── Building effect data ───────────────────────────────────────────────────

export interface EffectDraft {
  name: string;
  img: string;
  description: string;
  /** Library category used to group effects in pickers (library effects only). */
  group: string;
  /**
   * Remove this effect when the character is KO'd (IRC `!ko`). Stored on the
   * ActiveEffect as flags.dimensionalwar.removeOnKo.
   */
  removeOnKo: boolean;
  disabled: boolean;
  showOnToken: boolean;
  durationMode: DurationMode;
  durationValue: number;
  expiry: string;
  changes: Array<{ key: string; type: string; value: number | boolean }>;
}

export const DEFAULT_EFFECT_ICON = "icons/svg/aura.svg";

export function emptyDraft(): EffectDraft {
  return {
    name: "New Effect",
    img: DEFAULT_EFFECT_ICON,
    description: "",
    group: "",
    removeOnKo: true,
    disabled: false,
    showOnToken: true,
    durationMode: "permanent",
    durationValue: 3,
    expiry: "turnStart",
    changes: []
  };
}

export function draftFromEffect(effect: any): EffectDraft {
  const src = effect._source ?? effect;
  const mode = durationModeOf(effect);
  const showIcon = src.showIcon ?? 1;
  return {
    name: effect.name ?? "Effect",
    img: effect.img ?? DEFAULT_EFFECT_ICON,
    description: src.description ?? "",
    group: "",
    // Effects created before this option existed keep their old behaviour.
    removeOnKo: src.flags?.dimensionalwar?.removeOnKo === true,
    disabled: !!effect.disabled,
    showOnToken: showIcon !== 0,
    durationMode: mode,
    durationValue:
      mode === "permanent" ? 3 : Number(src.duration?.value ?? 3) || 3,
    expiry: src.duration?.expiry ?? "turnStart",
    changes: getEffectChanges({ system: { changes: src.system?.changes ?? [] } }).map(c => {
      const value =
        typeof c.value === "boolean"
          ? c.value
          : c.value === "true"
            ? true
            : c.value === "false"
              ? false
              : Number(c.value);
      // The stored signed percent is shown as "Increase/Decrease by %".
      if (c.type === PERCENT_CHANGE_TYPE && typeof value === "number" && Number.isFinite(value)) {
        return {
          key: c.key,
          type: value >= 0 ? "percentUp" : "percentDown",
          value: Math.abs(value)
        };
      }
      return { key: c.key, type: c.type, value };
    })
  };
}

/** Convert the editor draft into the data Foundry stores on the effect. */
export function draftToEffectData(
  draft: EffectDraft,
  extra: Record<string, unknown> = {}
): Record<string, unknown> {
  const temporary = draft.durationMode !== "permanent";
  return {
    ...extra,
    // Merge with any flags the caller passed (e.g. the library id).
    flags: {
      ...((extra.flags as Record<string, unknown> | undefined) ?? {}),
      dimensionalwar: {
        ...(((extra.flags as any)?.dimensionalwar as object | undefined) ?? {}),
        removeOnKo: draft.removeOnKo
      }
    },
    name: draft.name.trim() || "Effect",
    img: draft.img || DEFAULT_EFFECT_ICON,
    description: draft.description,
    disabled: draft.disabled,
    // 2 = always show on the token, 0 = never
    showIcon: draft.showOnToken ? 2 : 0,
    duration: {
      value: temporary ? Math.max(1, Math.floor(draft.durationValue || 1)) : null,
      units: temporary ? draft.durationMode : "seconds",
      expiry: temporary ? draft.expiry || "turnStart" : null
    },
    system: {
      changes: draft.changes
        .filter(c => c.key)
        .map(c => {
          const percent = c.type === "percentUp" || c.type === "percentDown";
          const pct = Number(c.value) || 0;
          return {
            key: c.key,
            type: percent ? PERCENT_CHANGE_TYPE : c.type,
            value: percent ? (c.type === "percentDown" ? -pct : pct) : c.value,
            phase: phaseForKey(c.key)
          };
        })
    }
  };
}

// ─── Net result summary ─────────────────────────────────────────────────────

export interface NetChangeRow {
  key: string;
  label: string;
  kind: TargetKind;
  base: number | boolean | null;
  current: number | boolean | null;
}

/**
 * For every stat touched by an active effect, work out the base value and the
 * effective one so the tab can show "Strength 10 → 15".
 */
export function computeNetChanges(
  actor: any,
  targets: Map<string, EffectTarget>
): NetChangeRow[] {
  const keys = new Set<string>();
  for (const effect of actor.effects ?? []) {
    if (!effect.active) continue;
    for (const c of getEffectChanges(effect)) keys.add(c.key);
  }

  const rows: NetChangeRow[] = [];
  for (const key of keys) {
    const target = targets.get(key);
    const kind: TargetKind = target?.kind ?? "number";
    const current = foundry.utils.getProperty(actor, key) as any;
    const base = actor.getBaseValue?.(key) as any;
    rows.push({
      key,
      label: target?.label ?? key,
      kind,
      base: base ?? null,
      current: current ?? null
    });
  }
  return rows.sort((a, b) => a.label.localeCompare(b.label));
}
