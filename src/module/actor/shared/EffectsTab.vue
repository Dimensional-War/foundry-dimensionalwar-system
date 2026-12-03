<template>
  <div class="dw-effects-tab mx-2">
    <EffectEditor
      v-if="editorInitial"
      :initial="editorInitial"
      :title="editingId ? 'Edit Effect' : 'New Effect'"
      :save-label="editingId ? 'Save Changes' : 'Create Effect'"
      show-active-toggle
      @save="onSave"
      @close="closeEditor"
    />

    <template v-else>
      <!-- ─── Header ───────────────────────────────────────────── -->
      <div class="flex items-center justify-between gap-2 mb-3">
        <p class="m-0 text-gray-600 text-sm">
          Effects are buffs, debuffs and conditions that change this character's numbers.
        </p>
        <div v-if="canEdit" class="flex gap-2 shrink-0">
          <button
            v-if="isGM"
            type="button"
            class="px-3 py-2 border border-gray-600 rounded text-gray-700 hover:bg-gray-50 cursor-pointer"
            title="Define the effects that can be applied to any actor"
            @click="openEffectLibrary()"
          >
            <i class="fa-solid fa-book"></i> Library
          </button>
          <button
            type="button"
            class="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 cursor-pointer"
            @click="openEditor(null)"
          >
            <i class="fa-solid fa-plus"></i> New Effect
          </button>
        </div>
      </div>

      <!-- ─── Apply from library ───────────────────────────────── -->
      <div
        v-if="canApplyFromLibrary"
        class="border border-gray-400 rounded mb-3"
      >
        <button
          type="button"
          class="w-full flex items-center justify-between px-3 py-2 cursor-pointer text-left"
          @click="libraryOpen = !libraryOpen"
        >
          <span class="font-bold">
            <i class="fa-solid fa-book-open"></i> Apply from Library
            <span class="font-normal text-gray-500">({{ library.length }})</span>
          </span>
          <i class="fa-solid" :class="libraryOpen ? 'fa-chevron-up' : 'fa-chevron-down'"></i>
        </button>

        <div v-if="libraryOpen" class="px-3 pb-3">
          <p v-if="library.length === 0" class="text-sm text-gray-500 italic m-0">
            The library is empty.
            <template v-if="isGM">
              Click <strong>Library</strong> above to define effects you can apply to any actor.
            </template>
          </p>

          <div v-for="section in librarySections" :key="section.label" class="mb-2 last:mb-0">
            <div class="text-xs uppercase tracking-wide text-gray-500 mb-1">
              {{ section.label }}
            </div>
            <div class="flex flex-wrap gap-1">
              <button
                v-for="entry in section.entries"
                :key="entry.id"
                type="button"
                class="flex items-center gap-1.5 px-2 py-1 border rounded text-sm cursor-pointer transition-colors"
                :class="appliedLibraryIds.has(entry.id)
                  ? 'bg-green-600/15 border-green-700 text-green-900'
                  : 'border-gray-600 text-gray-700 hover:bg-gray-50'"
                :title="libraryTooltip(entry)"
                @click="toggleLibraryEffect(entry)"
              >
                <img :src="entry.img" class="w-5 h-5 object-contain" />
                <span>{{ entry.name }}</span>
                <i v-if="appliedLibraryIds.has(entry.id)" class="fa-solid fa-check"></i>
              </button>
            </div>
          </div>
          <p v-if="library.length" class="text-xs text-gray-500 mt-2 mb-0">
            Click to apply. Click an applied effect (✓) to remove it.
          </p>
        </div>
      </div>

      <!-- ─── Net result ───────────────────────────────────────── -->
      <div
        v-if="netChanges.length"
        class="border border-gray-400 rounded p-2 mb-3 bg-gray-600/5"
      >
        <div class="font-bold mb-1">Currently modified</div>
        <div class="flex flex-wrap gap-x-4 gap-y-1">
          <div v-for="row in netChanges" :key="row.key" class="text-sm">
            <span class="font-medium">{{ row.label }}:</span>
            <template v-if="row.kind === 'boolean'">
              <span :class="row.current ? 'text-green-700' : 'text-red-700'">
                {{ row.current ? " yes" : " no" }}
              </span>
            </template>
            <template v-else>
              {{ fmt(row.base) }} →
              <span :class="deltaClass(row)">{{ fmt(row.current) }}</span>
            </template>
          </div>
        </div>
      </div>

      <!-- ─── Empty state ──────────────────────────────────────── -->
      <div
        v-if="effects.length === 0"
        class="border border-dashed border-gray-400 rounded p-6 text-center text-gray-500"
      >
        <i class="fa-solid fa-wand-sparkles text-2xl mb-2"></i>
        <div class="font-medium text-gray-700 mb-1">No effects yet</div>
        <div class="text-sm">
          Click <strong>New Effect</strong> to add one — for example a spell that gives
          <em>+5 Strength for 3 rounds</em>, or a poison that lowers <em>Max HP</em>.
        </div>
      </div>

      <!-- ─── Effect list ──────────────────────────────────────── -->
      <ul class="list-none p-0 m-0 flex flex-col gap-2">
        <li
          v-for="fx in effects"
          :key="fx.id"
          class="flex items-center gap-3 border rounded p-2 transition-opacity"
          :class="fx.active ? 'border-gray-600' : 'border-gray-400 opacity-60'"
        >
          <img :src="fx.img" class="w-10 h-10 shrink-0 object-contain rounded bg-gray-200" />

          <div class="flex-1 min-w-0">
            <div class="flex items-baseline gap-2 flex-wrap">
              <span class="font-bold truncate">{{ fx.name }}</span>
              <span
                v-if="fx.libraryId"
                class="text-xs text-gray-500"
                title="Applied from the Effect Library"
              ><i class="fa-solid fa-book"></i></span>
              <span
                v-if="fx.expired"
                class="text-xs px-1.5 py-0.5 rounded bg-red-100 text-red-700"
              >Expired</span>
              <span
                v-else-if="fx.temporary"
                class="text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-800"
                :title="'Duration'"
              >
                <i class="fa-regular fa-clock"></i> {{ fx.durationText }}
              </span>
            </div>
            <div v-if="fx.changes.length" class="flex flex-wrap gap-1 mt-1">
              <span
                v-for="(c, i) in fx.changes"
                :key="i"
                class="text-xs px-1.5 py-0.5 rounded bg-gray-600/15"
              >{{ c }}</span>
            </div>
            <div v-else class="text-xs text-gray-500 italic mt-1">No changes</div>
            <div
              v-if="fx.description"
              class="text-xs text-gray-600 mt-1 whitespace-pre-wrap"
            >{{ fx.description }}</div>
          </div>

          <!-- On/off switch -->
          <button
            type="button"
            role="switch"
            :aria-checked="!fx.disabled"
            class="relative shrink-0 w-11 h-6 rounded-full transition-colors"
            :class="[
              !fx.disabled ? 'bg-green-600' : 'bg-gray-400',
              canEdit ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
            ]"
            :title="fx.disabled ? 'Off — click to turn on' : 'On — click to turn off'"
            :disabled="!canEdit"
            @click="toggle(fx.id)"
          >
            <span
              class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform"
              :class="!fx.disabled ? 'translate-x-5' : ''"
            ></span>
          </button>

          <div v-if="canEdit" class="flex gap-1 shrink-0">
            <button
              v-if="isGM"
              type="button"
              class="px-2 py-1 border border-gray-600 rounded text-gray-700 hover:bg-gray-50 cursor-pointer"
              title="Save a copy to the Effect Library"
              @click="addToLibrary(fx.id)"
            ><i class="fa-solid fa-bookmark"></i></button>
            <button
              type="button"
              class="px-2 py-1 border border-gray-600 rounded text-gray-700 hover:bg-gray-50 cursor-pointer"
              title="Edit"
              @click="openEditor(fx.id)"
            ><i class="fa-solid fa-pen"></i></button>
            <button
              type="button"
              class="px-2 py-1 border border-gray-600 rounded text-gray-700 hover:bg-gray-50 cursor-pointer"
              title="Duplicate"
              @click="duplicate(fx.id)"
            ><i class="fa-solid fa-copy"></i></button>
            <button
              type="button"
              class="px-2 py-1 border border-red-600 text-red-600 rounded hover:bg-red-50 cursor-pointer"
              title="Delete"
              @click="remove(fx.id, fx.name)"
            ><i class="fa-solid fa-trash"></i></button>
          </div>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
import { confirmDelete } from "~/module/utils/confirm-delete";
import { computed, inject, ref } from "vue";
import EffectEditor from "./EffectEditor.vue";
import { useActorEffects } from "./useActorEffects";
import {
  describeChange,
  draftFromEffect,
  draftToEffectData,
  emptyDraft,
  type EffectDraft,
  type NetChangeRow
} from "~/module/effects/effect-config";
import {
  canApplyLibraryEffects,
  LIBRARY_FLAG,
  SYSTEM_ID,
  getLibrary,
  libraryVersion,
  removeLibraryEffect,
  applyLibraryEffect,
  saveLibraryEffect,
  toEffectName,
  type LibraryEffect
} from "~/module/effects/effect-library";
import { openEffectLibrary } from "~/module/effects/effect-library-menu";

const actor = inject<any>("actor")!;
const { effects, netChanges, targetIndex } = useActorEffects(actor);

const canEdit = computed(() => !!actor.isOwner);
const isGM = computed(() => !!game.user?.isGM);

// ─── Editor ─────────────────────────────────────────────────────────────────

const editorInitial = ref<EffectDraft | null>(null);
const editingId = ref<string | null>(null);

function openEditor(id: string | null) {
  editingId.value = id;
  const existing = id ? actor.effects.get(id) : null;
  editorInitial.value = existing ? draftFromEffect(existing) : emptyDraft();
}
function closeEditor() {
  editorInitial.value = null;
  editingId.value = null;
}

async function onSave(draft: EffectDraft) {
  const data = draftToEffectData(draft);
  const existing = editingId.value ? actor.effects.get(editingId.value) : null;
  if (existing) {
    await existing.update(data);
  } else {
    await actor.createEmbeddedDocuments("ActiveEffect", [
      { ...data, origin: actor.uuid, transfer: false }
    ]);
  }
  closeEditor();
}

// ─── Library ────────────────────────────────────────────────────────────────

const libraryOpen = ref(false);

const library = computed<LibraryEffect[]>(() => {
  void libraryVersion.value;
  return getLibrary();
});

const canApplyFromLibrary = computed(() => {
  void libraryVersion.value; // the "players can apply" setting also bumps this
  // GMs always see the panel (it explains how to create library effects).
  return canApplyLibraryEffects(actor) && (isGM.value || library.value.length > 0);
});

const appliedLibraryIds = computed(
  () => new Set(effects.value.map(e => e.libraryId).filter(Boolean) as string[])
);

const librarySections = computed(() => {
  const sections: Array<{ label: string; entries: LibraryEffect[] }> = [];
  for (const entry of library.value) {
    const label = entry.group || "Other";
    let section = sections.find(s => s.label === label);
    if (!section) sections.push((section = { label, entries: [] }));
    section.entries.push(entry);
  }
  return sections;
});

function libraryTooltip(entry: LibraryEffect): string {
  const lines = entry.changes.map(c => describeChange(c, targetIndex.value));
  if (entry.description) lines.push("", entry.description);
  return lines.join("\n");
}

async function toggleLibraryEffect(entry: LibraryEffect) {
  if (appliedLibraryIds.value.has(entry.id)) {
    // No confirmation on purpose: clicking an applied library effect is a
    // quick on/off toggle, so it removes immediately.
    await removeLibraryEffect(actor, entry.id);
  } else {
    await applyLibraryEffect(actor, entry);
  }
}

/** GM: copy one of this actor's effects into the world library. */
async function addToLibrary(id: string) {
  const effect = actor.effects.get(id);
  if (!effect) return;
  // Library names are single words (the bot's flag name): "Shield Spell" → "Shield-Spell".
  const draft = draftFromEffect(effect);
  draft.name = toEffectName(draft.name);
  try {
    const saved = await saveLibraryEffect(draft);
    ui.notifications?.info(`Added "${saved.name}" to the Effect Library.`);
  } catch (err) {
    ui.notifications?.error(err instanceof Error ? err.message : "Could not add to the library.");
  }
}

// ─── Effect list actions ────────────────────────────────────────────────────

function fmt(n: unknown): string {
  if (typeof n !== "number") return "—";
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

function deltaClass(row: NetChangeRow): string {
  if (typeof row.base !== "number" || typeof row.current !== "number") return "";
  if (row.current > row.base) return "text-green-700 font-semibold";
  if (row.current < row.base) return "text-red-700 font-semibold";
  return "";
}

async function toggle(id: string) {
  const effect = actor.effects.get(id);
  if (!effect) return;
  await effect.update({ disabled: !effect.disabled });
}

async function duplicate(id: string) {
  const effect = actor.effects.get(id);
  if (!effect) return;
  const data = effect.toObject();
  delete data._id;
  data.name = `${effect.name} (copy)`;
  data.start = null;
  // A copy is a standalone effect: don't let library remove/toggle touch it.
  foundry.utils.deleteProperty(data, `flags.${SYSTEM_ID}.${LIBRARY_FLAG}`);
  await actor.createEmbeddedDocuments("ActiveEffect", [data]);
}

async function remove(id: string, name: string) {
  if (!(await confirmDelete(name, "This can't be undone."))) return;
  await actor.effects.get(id)?.delete();
}
</script>
