<template>
  <div class="dw-effect-library p-3" style="min-width: 520px">
    <EffectEditor
      v-if="editorInitial"
      :initial="editorInitial"
      :title="editingId ? 'Edit Library Effect' : 'New Library Effect'"
      :save-label="editingId ? 'Save Changes' : 'Add to Library'"
      show-group
      @save="onSave"
      @close="closeEditor"
    />

    <!-- ─── Paths reference ────────────────────────────────────── -->
    <template v-else-if="view === 'reference'">
      <div class="flex items-center gap-3 mb-3">
        <button type="button" :class="btnClass" @click="view = 'list'">
          <i class="fa-solid fa-arrow-left"></i> Back
        </button>
        <h3 class="font-bold text-lg m-0 flex-1">Effect Paths Reference</h3>
        <button
          type="button"
          :class="btnClass"
          title="Download this reference as a Markdown file"
          @click="downloadPathsReferenceMarkdown()"
        >
          <i class="fa-solid fa-download"></i> Markdown
        </button>
      </div>
      <p class="text-sm text-gray-600 mt-0">
        Every path an effect can change. Use these as the <code>key</code> of a change when
        writing JSON for import. Click a path to copy it.
      </p>
      <input
        type="text"
        v-model="refFilter"
        placeholder="Filter by name or path…"
        class="px-3 py-1.5 border border-gray-600 rounded text-gray-700 w-full mb-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <div style="max-height: 60vh; overflow-y: auto">
        <div class="mb-4 text-sm">
          <div class="text-xs uppercase tracking-wide text-gray-500 mb-1">Change types</div>
          <table class="w-full border-collapse">
            <tr v-for="op in NUMBER_OPS" :key="op.value" class="border-b border-gray-300">
              <td class="py-0.5 pr-2"><code>{{ op.value }}</code></td>
              <td class="py-0.5 pr-2 font-medium">{{ op.label }}</td>
              <td class="py-0.5 text-gray-600">{{ op.hint }}</td>
            </tr>
            <tr>
              <td class="py-0.5 pr-2"><code>override</code></td>
              <td class="py-0.5 pr-2 font-medium" colspan="2">
                Always used for on/off abilities, with value <code>true</code> or <code>false</code>.
              </td>
            </tr>
          </table>
        </div>
        <div v-for="g in filteredGroups" :key="g.label" class="mb-3">
          <div class="text-xs uppercase tracking-wide text-gray-500 mb-1">{{ g.label }}</div>
          <table class="w-full text-sm border-collapse">
            <tr v-for="t in g.targets" :key="t.key" class="border-b border-gray-300">
              <td class="py-0.5 pr-2 font-medium">{{ t.label }}</td>
              <td class="py-0.5 pr-2">
                <code class="cursor-pointer" title="Click to copy" @click="copyPath(t.key)">{{ t.key }}</code>
              </td>
              <td class="py-0.5 pr-2 text-gray-600 whitespace-nowrap">
                {{ t.kind === "boolean" ? "on/off" : "number" }}
              </td>
              <td class="py-0.5 text-gray-500 whitespace-nowrap">
                {{ t.phase === "final" ? "calculated" : "" }}
              </td>
            </tr>
          </table>
        </div>
        <div v-if="!filteredGroups.length" class="text-gray-500 italic">No matching paths.</div>

        <div class="text-xs uppercase tracking-wide text-gray-500 mb-1 mt-4">JSON format</div>
        <pre class="text-xs bg-gray-100 rounded p-2 overflow-x-auto m-0">{{ formatExample }}</pre>
        <p class="text-xs text-gray-600">
          <code>durationMode</code>: {{ DURATION_MODES.map(m => m.value).join(", ") }}.
          <code>expiry</code> (rounds/turns only): {{ EXPIRY_OPTIONS.map(e => e.value).join(", ") }}.
          Names must be one word. Paths marked "calculated" apply after the actor's totals are computed.
        </p>
      </div>
    </template>

    <!-- ─── Import ─────────────────────────────────────────────── -->
    <template v-else-if="view === 'import'">
      <div class="flex items-center gap-3 mb-3">
        <button type="button" :class="btnClass" @click="closeImport">
          <i class="fa-solid fa-arrow-left"></i> Back
        </button>
        <h3 class="font-bold text-lg m-0">Import Effects</h3>
      </div>
      <div class="flex gap-2 mb-2">
        <button type="button" :class="btnClass" @click="fileInput?.click()">
          <i class="fa-solid fa-file-import"></i> Choose .json file…
        </button>
        <input ref="fileInput" type="file" accept=".json,application/json" class="hidden" @change="onFile" />
      </div>
      <textarea
        rows="8"
        v-model="importText"
        placeholder="…or paste JSON here"
        class="px-3 py-1.5 border border-gray-600 rounded text-gray-700 w-full font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
      ></textarea>

      <div v-if="importText.trim()" class="mt-3">
        <div v-if="parsed.errors.length" class="text-sm text-red-700 mb-2">
          <div v-for="(e, i) in parsed.errors" :key="i"><i class="fa-solid fa-circle-xmark"></i> {{ e }}</div>
        </div>
        <div v-if="parsed.effects.length" class="text-sm mb-2">
          <strong>{{ parsed.effects.length }}</strong> effect(s) ready:
          {{ parsed.effects.map(e => e.name).join(", ") }}
          <span v-if="conflictCount" class="text-amber-700">
            — {{ conflictCount }} already exist{{ conflictCount === 1 ? "s" : "" }}.
          </span>
        </div>
        <ul v-if="parsed.warnings.length" class="text-xs text-amber-800 m-0 mb-2 pl-4" style="max-height: 20vh; overflow-y: auto">
          <li v-for="(w, i) in parsed.warnings" :key="i">{{ w }}</li>
        </ul>
        <div v-if="parsed.effects.length" class="flex items-center gap-2 flex-wrap">
          <label class="text-sm">If a name already exists:</label>
          <select v-model="conflictMode" class="px-2 py-1.5 border border-gray-600 rounded text-gray-700">
            <option value="rename">Keep both (rename the new one)</option>
            <option value="overwrite">Overwrite the existing one</option>
            <option value="skip">Skip the new one</option>
          </select>
          <button
            type="button"
            class="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 cursor-pointer"
            @click="doImport"
          >
            Import
          </button>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="flex items-start justify-between gap-3 mb-3">
        <p class="m-0 text-gray-600 text-sm">
          Effects defined here can be applied to <strong>any</strong> actor — from its Effects
          tab, or the <i class="fa-solid fa-wand-sparkles"></i> menu on the token HUD.
          Changing an entry doesn't alter effects already applied to actors.
        </p>
        <div class="flex flex-col gap-1 shrink-0">
          <button
            type="button"
            class="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 cursor-pointer"
            @click="openEditor(null)"
          >
            <i class="fa-solid fa-plus"></i> New Effect
          </button>
          <div class="flex gap-1">
            <button type="button" :class="btnClass" title="Import from JSON" @click="view = 'import'">
              <i class="fa-solid fa-file-import"></i>
            </button>
            <button
              type="button"
              :class="btnClass"
              title="Export the whole library as JSON"
              :disabled="!library.length"
              @click="downloadLibraryJson()"
            >
              <i class="fa-solid fa-file-export"></i>
            </button>
            <button type="button" :class="btnClass" title="Paths reference" @click="view = 'reference'">
              <i class="fa-solid fa-circle-question"></i>
            </button>
          </div>
        </div>
      </div>

      <div
        v-if="library.length === 0"
        class="border border-dashed border-gray-400 rounded p-6 text-center text-gray-500"
      >
        <i class="fa-solid fa-book text-2xl mb-2"></i>
        <div class="font-medium text-gray-700 mb-1">The library is empty</div>
        <div class="text-sm">
          Click <strong>New Effect</strong> to define your first one — or use the
          <i class="fa-solid fa-bookmark"></i> button on an actor's Effects tab to save one that
          already exists.
        </div>
      </div>

      <div style="max-height: 60vh; overflow-y: auto">
        <div v-for="section in sections" :key="section.label" class="mb-3 last:mb-0">
          <div class="text-xs uppercase tracking-wide text-gray-500 mb-1">
            {{ section.label }}
          </div>
          <ul class="list-none p-0 m-0 flex flex-col gap-2">
            <li
              v-for="entry in section.entries"
              :key="entry.id"
              class="flex items-center gap-3 border border-gray-600 rounded p-2"
            >
              <img :src="entry.img" class="w-10 h-10 shrink-0 object-contain rounded bg-gray-200" />
              <div class="flex-1 min-w-0">
                <div class="flex items-baseline gap-2 flex-wrap">
                  <span class="font-bold truncate">{{ entry.name }}</span>
                  <span
                    v-if="entry.durationMode !== 'permanent'"
                    class="text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-800"
                  >
                    <i class="fa-regular fa-clock"></i>
                    {{ entry.durationValue }} {{ entry.durationMode }}
                  </span>
                </div>
                <div v-if="entry.changes.length" class="flex flex-wrap gap-1 mt-1">
                  <span
                    v-for="(c, i) in entry.changes"
                    :key="i"
                    class="text-xs px-1.5 py-0.5 rounded bg-gray-600/15"
                  >{{ describeChange(c, targetIndex) }}</span>
                </div>
                <div v-else class="text-xs text-gray-500 italic mt-1">No changes</div>
              </div>
              <div class="flex gap-1 shrink-0">
                <button
                  type="button"
                  class="px-2 py-1 border border-gray-600 rounded text-gray-700 hover:bg-gray-50 cursor-pointer"
                  title="Edit"
                  @click="openEditor(entry.id)"
                ><i class="fa-solid fa-pen"></i></button>
                <button
                  type="button"
                  class="px-2 py-1 border border-gray-600 rounded text-gray-700 hover:bg-gray-50 cursor-pointer"
                  title="Export this effect as JSON"
                  @click="downloadLibraryJson([entry.id])"
                ><i class="fa-solid fa-file-export"></i></button>
                <button
                  type="button"
                  class="px-2 py-1 border border-gray-600 rounded text-gray-700 hover:bg-gray-50 cursor-pointer"
                  title="Duplicate"
                  @click="duplicateLibraryEffect(entry.id)"
                ><i class="fa-solid fa-copy"></i></button>
                <button
                  type="button"
                  class="px-2 py-1 border border-red-600 text-red-600 rounded hover:bg-red-50 cursor-pointer"
                  title="Delete"
                  @click="remove(entry)"
                ><i class="fa-solid fa-trash"></i></button>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { confirmDelete } from "~/module/utils/confirm-delete";
import { computed, ref } from "vue";
import EffectEditor from "./EffectEditor.vue";
import {
  DURATION_MODES,
  EXPIRY_OPTIONS,
  FORMAT_EXAMPLE,
  NUMBER_OPS,
  buildEffectTargetGroups,
  describeChange,
  downloadPathsReferenceMarkdown,
  indexTargets,
  type EffectDraft
} from "~/module/effects/effect-config";
import {
  deleteLibraryEffect,
  downloadLibraryJson,
  duplicateLibraryEffect,
  getLibrary,
  importLibraryEffects,
  libraryVersion,
  parseLibraryImport,
  saveLibraryEffect,
  type ImportConflictMode,
  type LibraryEffect
} from "~/module/effects/effect-library";

const targetGroups = buildEffectTargetGroups();
const targetIndex = indexTargets(targetGroups);

const btnClass =
  "px-2 py-1 border border-gray-600 rounded text-gray-700 hover:bg-gray-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

const view = ref<"list" | "reference" | "import">("list");

// ── Paths reference ──
const refFilter = ref("");
const filteredGroups = computed(() => {
  const q = refFilter.value.trim().toLowerCase();
  if (!q) return targetGroups;
  return targetGroups
    .map(g => ({
      ...g,
      targets: g.targets.filter(
        t => t.key.toLowerCase().includes(q) || t.label.toLowerCase().includes(q)
      )
    }))
    .filter(g => g.targets.length);
});

const formatExample = FORMAT_EXAMPLE;

async function copyPath(key: string) {
  try {
    await navigator.clipboard.writeText(key);
    ui.notifications?.info(`Copied ${key}`);
  } catch {
    ui.notifications?.warn("Could not copy to the clipboard.");
  }
}

// ── Import ──
const fileInput = ref<HTMLInputElement | null>(null);
const importText = ref("");
const conflictMode = ref<ImportConflictMode>("rename");

const parsed = computed(() => parseLibraryImport(importText.value));
const conflictCount = computed(() => {
  const names = new Set(library.value.map(e => e.name.toLowerCase()));
  return parsed.value.effects.filter(e => names.has(e.name.toLowerCase())).length;
});

async function onFile(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) importText.value = await foundry.utils.readTextFromFile(file);
  input.value = "";
}

function closeImport() {
  importText.value = "";
  view.value = "list";
}

async function doImport() {
  const r = await importLibraryEffects(parsed.value.effects, conflictMode.value);
  const bits = [
    r.added && `${r.added} added`,
    r.overwritten && `${r.overwritten} overwritten`,
    r.renamed && `${r.renamed} renamed`,
    r.skipped && `${r.skipped} skipped`
  ].filter(Boolean);
  ui.notifications?.info(`Effect Library import: ${bits.join(", ") || "nothing to import"}.`);
  closeImport();
}

const library = computed<LibraryEffect[]>(() => {
  void libraryVersion.value;
  return getLibrary();
});

const sections = computed(() => {
  const out: Array<{ label: string; entries: LibraryEffect[] }> = [];
  for (const entry of library.value) {
    const label = entry.group || "Uncategorised";
    let section = out.find(s => s.label === label);
    if (!section) out.push((section = { label, entries: [] }));
    section.entries.push(entry);
  }
  return out;
});

const editorInitial = ref<EffectDraft | null>(null);
const editingId = ref<string | null>(null);

function openEditor(id: string | null) {
  editingId.value = id;
  const existing = id ? library.value.find(e => e.id === id) : null;
  editorInitial.value = existing
    ? { ...foundry.utils.deepClone(existing) }
    : {
        name: "New-Effect",
        img: "icons/svg/aura.svg",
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
function closeEditor() {
  editorInitial.value = null;
  editingId.value = null;
}

async function onSave(draft: EffectDraft) {
  await saveLibraryEffect(draft, editingId.value);
  closeEditor();
}

async function remove(entry: LibraryEffect) {
  const confirmed = await confirmDelete(
    entry.name,
    "Removes it from the library. Copies already applied to actors are not affected.",
    "Remove"
  );
  if (!confirmed) return;
  await deleteLibraryEffect(entry.id);
}
</script>
