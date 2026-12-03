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

    <template v-else>
      <div class="flex items-center justify-between gap-3 mb-3">
        <p class="m-0 text-gray-600 text-sm">
          Effects defined here can be applied to <strong>any</strong> actor — from its Effects
          tab, or the <i class="fa-solid fa-wand-sparkles"></i> menu on the token HUD.
          Changing an entry doesn't alter effects already applied to actors.
        </p>
        <button
          type="button"
          class="shrink-0 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 cursor-pointer"
          @click="openEditor(null)"
        >
          <i class="fa-solid fa-plus"></i> New Effect
        </button>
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
  buildEffectTargetGroups,
  describeChange,
  indexTargets,
  type EffectDraft
} from "~/module/effects/effect-config";
import {
  deleteLibraryEffect,
  duplicateLibraryEffect,
  getLibrary,
  libraryVersion,
  saveLibraryEffect,
  type LibraryEffect
} from "~/module/effects/effect-library";

const targetIndex = indexTargets(buildEffectTargetGroups());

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
