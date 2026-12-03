<template>
  <div class="dw-effect-editor">
    <!-- ─── Title row ──────────────────────────────────────────── -->
    <div class="flex items-center gap-3 mb-3">
      <button
        type="button"
        class="px-2 py-1 border border-gray-600 rounded text-gray-700 hover:bg-gray-50 cursor-pointer"
        title="Back to effects"
        @click="emit('close')"
      >
        <i class="fa-solid fa-arrow-left"></i> Back
      </button>
      <h3 class="font-bold text-lg m-0">
        {{ title }}
      </h3>
    </div>

    <!-- ─── Name + icon ────────────────────────────────────────── -->
    <div class="flex items-center gap-3 mb-3">
      <img
        :src="draft.img"
        class="w-12 h-12 border border-gray-600 rounded cursor-pointer bg-gray-200 object-contain"
        title="Click to change the icon"
        @click="pickIcon"
      />
      <div class="flex-1">
        <label class="block mb-1 font-medium">Name</label>
        <input
          type="text"
          class="px-3 py-1.5 border border-gray-600 rounded text-gray-700 w-full focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          placeholder="e.g. Haste, Shield Spell, Poisoned"
          v-model="draft.name"
        />
        <p v-if="showGroup" class="text-xs text-gray-500 mt-1 mb-0">
          One word — letters, numbers, - or _. The IRC bot uses this name as the flag name
          (<code>!flag character {{ draft.name || "name" }}</code>).
        </p>
      </div>
    </div>

    <div v-if="showGroup" class="mb-3">
      <label class="block mb-1 font-medium">Category <span class="text-gray-500 font-normal">(optional)</span></label>
      <input
        type="text"
        list="dw-effect-groups"
        class="px-3 py-1.5 border border-gray-600 rounded text-gray-700 w-full focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        placeholder="e.g. Buffs, Debuffs, Conditions — used to group the library"
        v-model="draft.group"
      />
      <datalist id="dw-effect-groups">
        <option v-for="g in existingGroups" :key="g" :value="g"></option>
      </datalist>
    </div>

    <div class="mb-4">
      <label class="block mb-1 font-medium">Notes <span class="text-gray-500 font-normal">(optional)</span></label>
      <textarea
        rows="2"
        class="px-3 py-1.5 border border-gray-600 rounded text-gray-700 w-full focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        placeholder="What is this effect? Where does it come from?"
        v-model="draft.description"
      ></textarea>
    </div>

    <!-- ─── Changes ────────────────────────────────────────────── -->
    <fieldset class="border border-gray-400 rounded p-3 mb-4">
      <legend class="font-bold px-1">What does it change?</legend>

      <p v-if="draft.changes.length === 0" class="text-gray-500 italic mb-2">
        Nothing yet — add a change below, for example "Increase Strength by 5".
      </p>

      <div
        v-for="(change, i) in draft.changes"
        :key="i"
        class="mb-2 pb-2 border-b border-gray-300 last:border-b-0 last:mb-0"
      >
        <div class="flex flex-wrap items-center gap-2">
          <!-- What -->
          <select
            class="px-2 py-1.5 border border-gray-600 rounded text-gray-700 grow basis-48 focus:outline-none focus:ring-2 focus:ring-blue-500"
            :value="change.key"
            @change="onTargetChange(i, ($event.target as HTMLSelectElement).value)"
          >
            <optgroup v-for="g in targetGroups" :key="g.label" :label="g.label">
              <option v-for="t in g.targets" :key="t.key" :value="t.key">
                {{ t.label }}
              </option>
            </optgroup>
            <optgroup v-if="!targetIndex.has(change.key)" label="Other">
              <option :value="change.key">{{ change.key || "Choose…" }}</option>
            </optgroup>
          </select>

          <!-- How (numbers) -->
          <template v-if="kindOf(change.key) === 'number'">
            <select
              class="px-2 py-1.5 border border-gray-600 rounded text-gray-700 basis-44 focus:outline-none focus:ring-2 focus:ring-blue-500"
              v-model="change.type"
              :title="NUMBER_OPS.find(o => o.value === change.type)?.hint"
            >
              <option v-for="op in NUMBER_OPS" :key="op.value" :value="op.value">
                {{ op.label }}
              </option>
              <option
                v-if="!NUMBER_OPS.some(o => o.value === change.type)"
                :value="change.type"
              >
                {{ change.type }}
              </option>
            </select>
            <input
              type="number"
              step="any"
              class="px-2 py-1.5 border border-gray-600 rounded text-gray-700 w-24 focus:outline-none focus:ring-2 focus:ring-blue-500"
              v-model.number="change.value"
            />
            <span
              v-if="change.type === 'percentUp' || change.type === 'percentDown'"
              class="text-gray-600 -ml-1"
            >%</span>
          </template>

          <!-- How (on/off abilities) -->
          <template v-else>
            <select
              class="px-2 py-1.5 border border-gray-600 rounded text-gray-700 basis-44 focus:outline-none focus:ring-2 focus:ring-blue-500"
              :value="change.value ? 'on' : 'off'"
              @change="change.value = ($event.target as HTMLSelectElement).value === 'on'"
            >
              <option value="on">Grants this ability</option>
              <option value="off">Removes this ability</option>
            </select>
          </template>

          <button
            type="button"
            class="px-2 py-1 border border-red-600 text-red-600 rounded hover:bg-red-50 cursor-pointer"
            title="Remove this change"
            @click="removeChange(i)"
          >
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <!-- Live preview -->
        <div class="text-sm text-gray-600 mt-1 ml-1">
          {{ previewText(change) }}
        </div>
      </div>

      <button
        type="button"
        class="mt-2 px-3 py-1.5 border border-gray-600 rounded text-gray-700 hover:bg-gray-50 cursor-pointer"
        @click="addChange"
      >
        <i class="fa-solid fa-plus"></i> Add a change
      </button>
    </fieldset>

    <!-- ─── Duration ───────────────────────────────────────────── -->
    <fieldset class="border border-gray-400 rounded p-3 mb-4">
      <legend class="font-bold px-1">How long does it last?</legend>
      <div class="flex flex-wrap items-center gap-2">
        <input
          v-if="draft.durationMode !== 'permanent'"
          type="number"
          min="1"
          step="1"
          class="px-2 py-1.5 border border-gray-600 rounded text-gray-700 w-20 focus:outline-none focus:ring-2 focus:ring-blue-500"
          v-model.number="draft.durationValue"
        />
        <select
          class="px-2 py-1.5 border border-gray-600 rounded text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          v-model="draft.durationMode"
        >
          <option v-for="m in DURATION_MODES" :key="m.value" :value="m.value">
            {{ m.label }}
          </option>
        </select>
        <template v-if="draft.durationMode === 'rounds' || draft.durationMode === 'turns'">
          <span class="text-gray-600">ends</span>
          <select
            class="px-2 py-1.5 border border-gray-600 rounded text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            v-model="draft.expiry"
          >
            <option v-for="e in EXPIRY_OPTIONS" :key="e.value" :value="e.value">
              {{ e.label }}
            </option>
          </select>
        </template>
      </div>
      <p class="text-sm text-gray-500 mt-1 mb-0">
        <template v-if="draft.durationMode === 'permanent'">
          The effect stays on until you switch it off or delete it.
        </template>
        <template v-else-if="draft.durationMode === 'rounds' || draft.durationMode === 'turns'">
          Counts down during combat and switches itself off when it runs out.
        </template>
        <template v-else>
          Counts down with in-game world time and switches itself off when it runs out.
        </template>
      </p>
    </fieldset>

    <!-- ─── Options ────────────────────────────────────────────── -->
    <div class="flex flex-col gap-1 mb-4">
      <label v-if="showActiveToggle" class="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" v-model="activeNow" />
        <span>Turn this effect on right away</span>
      </label>
      <label class="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" v-model="draft.removeOnKo" />
        <span>Remove effect on KO</span>
      </label>
      <label class="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" v-model="draft.showOnToken" />
        <span>Show its icon on the token</span>
      </label>
    </div>

    <!-- ─── Footer ─────────────────────────────────────────────── -->
    <div class="flex gap-2">
      <button
        type="button"
        class="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        :disabled="saving"
        @click="save"
      >
        {{ saveLabel }}
      </button>
      <button
        type="button"
        class="px-4 py-2 border border-gray-600 rounded text-gray-700 hover:bg-gray-50 cursor-pointer"
        @click="emit('close')"
      >
        Cancel
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { confirmDelete } from "~/module/utils/confirm-delete";
import { computed, inject, reactive, ref } from "vue";
import {
  DURATION_MODES,
  EXPIRY_OPTIONS,
  NUMBER_OPS,
  buildEffectTargetGroups,
  indexTargets,
  type EffectDraft
} from "~/module/effects/effect-config";
import { getLibrary } from "~/module/effects/effect-library";

/**
 * Presentational effect editor. The parent supplies the starting draft and
 * handles persistence in `save` — an actor's effects tab writes an
 * ActiveEffect, the library manager writes the world setting.
 */
const props = withDefaults(
  defineProps<{
    initial: EffectDraft;
    title?: string;
    saveLabel?: string;
    /** Show the "turn on right away" option (actor effects only). */
    showActiveToggle?: boolean;
    /** Show the library Category field (library effects only). */
    showGroup?: boolean;
  }>(),
  {
    title: "Effect",
    saveLabel: "Save",
    showActiveToggle: false,
    showGroup: false
  }
);
const emit = defineEmits<{
  (e: "close"): void;
  (e: "save", draft: EffectDraft): void | Promise<void>;
}>();

// An actor is only present when editing from a sheet; it lets the live preview
// show real base values. In the library manager there is none.
const actor = inject<any>("actor", null);

const targetGroups = buildEffectTargetGroups();
const targetIndex = indexTargets(targetGroups);

const draft = reactive<EffectDraft>(foundry.utils.deepClone(props.initial));
const saving = ref(false);

const existingGroups = computed(() =>
  [...new Set(getLibrary().map(e => e.group).filter(Boolean))].sort()
);

// The draft stores "disabled"; the UI is friendlier phrased as "on right away".
const activeNow = computed({
  get: () => !draft.disabled,
  set: v => {
    draft.disabled = !v;
  }
});

function kindOf(key: string) {
  return targetIndex.get(key)?.kind ?? "number";
}

function addChange() {
  draft.changes.push({ key: "system.statistics.strength.value", type: "add", value: 1 });
}

async function removeChange(i: number) {
  const change = draft.changes[i];
  const label = targetIndex.get(change.key)?.label ?? change.key ?? "this change";
  if (!(await confirmDelete(label, "Removes this change from the effect.", "Remove"))) return;
  draft.changes.splice(i, 1);
}

function onTargetChange(i: number, key: string) {
  const change = draft.changes[i];
  const before = kindOf(change.key);
  change.key = key;
  const after = kindOf(key);
  if (before !== after) {
    // Switching between a number and an on/off ability resets how it's applied.
    if (after === "boolean") {
      change.type = "override";
      change.value = true;
    } else {
      change.type = "add";
      change.value = 1;
    }
  }
}

/** "Strength: 10 → 15" using the actor's base value (before any effects). */
function previewText(change: EffectDraft["changes"][number]): string {
  const target = targetIndex.get(change.key);
  const name = target?.label ?? change.key;

  if (target?.kind === "boolean") {
    return change.value ? `${name}: gained while active.` : `${name}: removed while active.`;
  }
  const base = actor?.getBaseValue?.(change.key);
  if (typeof base !== "number") return "";

  const v = Number(change.value) || 0;
  let result: number;
  switch (change.type) {
    case "add": result = base + v; break;
    case "subtract": result = base - v; break;
    case "multiply": result = base * v; break;
    case "percentUp": result = base * (1 + v / 100); break;
    case "percentDown": result = base * (1 - v / 100); break;
    case "override": result = v; break;
    case "upgrade": result = Math.max(base, v); break;
    case "downgrade": result = Math.min(base, v); break;
    default: return "";
  }
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));
  return `${name}: ${fmt(base)} → ${fmt(result)}`;
}

async function pickIcon() {
  const fp = new foundry.applications.apps.FilePicker.implementation({
    type: "image",
    current: draft.img,
    callback: (path: string) => {
      draft.img = path;
    }
  });
  fp.browse();
}

async function save() {
  if (saving.value) return;
  saving.value = true;
  try {
    // Make sure numeric inputs that were cleared don't save as "".
    for (const c of draft.changes) {
      if (kindOf(c.key) === "number") c.value = Number(c.value) || 0;
    }
    await emit("save", foundry.utils.deepClone(draft));
  } catch (err) {
    console.error("Failed to save effect", err);
    ui.notifications?.error(
      err instanceof Error && err.message
        ? err.message
        : "Could not save the effect — see the console for details."
    );
  } finally {
    saving.value = false;
  }
}
</script>
