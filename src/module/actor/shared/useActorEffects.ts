import { computed, onScopeDispose, ref } from "vue";
import {
  buildEffectTargetGroups,
  computeNetChanges,
  describeChange,
  describeDuration,
  durationModeOf,
  getEffectChanges,
  indexTargets
} from "~/module/effects/effect-config";
import { LIBRARY_FLAG, SYSTEM_ID } from "~/module/effects/effect-library";

export interface EffectView {
  id: string;
  name: string;
  img: string;
  description: string;
  disabled: boolean;
  active: boolean;
  expired: boolean;
  temporary: boolean;
  durationText: string;
  changes: string[];
  /** Id of the Effect Library entry this was applied from, if any. */
  libraryId: string | null;
}

/**
 * Reactive view of an actor's Active Effects.
 *
 * Foundry documents aren't Vue-reactive (and `actor.effects` is markRaw'd), so
 * this bumps a version counter from Foundry's document hooks and re-derives
 * plain view-models from it.
 */
export function useActorEffects(actor: any) {
  const version = ref(0);
  const bump = () => {
    version.value++;
  };

  const isOurs = (effect: any) => effect?.parent?.id === actor.id;
  const hooks: Array<[string, number]> = [];
  const on = (name: string, fn: (...args: any[]) => void) => {
    hooks.push([name, (Hooks as any).on(name, fn) as number]);
  };

  on("createActiveEffect", (e: any) => isOurs(e) && bump());
  on("updateActiveEffect", (e: any) => isOurs(e) && bump());
  on("deleteActiveEffect", (e: any) => isOurs(e) && bump());
  // Effects change derived values, and durations tick with combat / world time.
  on("updateActor", (a: any) => a?.id === actor.id && bump());
  on("updateCombat", bump);
  on("updateWorldTime", bump);

  onScopeDispose(() => {
    for (const [name, id] of hooks) (Hooks as any).off(name, id);
  });

  const targetGroups = computed(() => {
    void version.value;
    return buildEffectTargetGroups();
  });
  const targetIndex = computed(() => indexTargets(targetGroups.value));

  const effects = computed<EffectView[]>(() => {
    void version.value;
    const index = targetIndex.value;
    const list = (actor.effects?.contents ?? []) as any[];
    return list
      .map(effect => ({
        id: effect.id as string,
        name: effect.name as string,
        img: (effect.img as string) || "icons/svg/aura.svg",
        description: (effect._source?.description as string) ?? "",
        disabled: !!effect.disabled,
        active: !!effect.active,
        expired: !!effect.duration?.expired,
        temporary: durationModeOf(effect) !== "permanent",
        durationText: describeDuration(effect),
        changes: getEffectChanges(effect).map(c => describeChange(c, index)),
        libraryId: (effect.getFlag?.(SYSTEM_ID, LIBRARY_FLAG) as string | undefined) ?? null
      }))
      .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  });

  const netChanges = computed(() => {
    void version.value;
    return computeNetChanges(actor, targetIndex.value);
  });

  return { version, effects, targetGroups, targetIndex, netChanges };
}
