import { markRaw } from "vue";
import { ActorType } from "./enums";
import { computeDerivedStats } from "./utils/apply-damage";

export class SystemActor<
  SubType extends Actor.SubType = ActorType
> extends Actor<SubType> {
  constructor(
    data: ConstructorParameters<typeof Actor>[0],
    context: ConstructorParameters<typeof Actor>[1]
  ) {
    super(data, context);
    markRaw(this.items);
    markRaw(this.effects);
  }
  /**
   * Pre-create hook to set default token settings for actors
   */
  protected override async _preCreate(
    data: any,
    options: any,
    user: any
  ): Promise<boolean | void> {
    await super._preCreate(data, options, user);

    // Set default token settings based on actor type
    const prototypeToken = {
      bar1: { attribute: "resources.hp" },
      bar2: { attribute: "resources.mp" }
    };

    // PC and Ally: bars always visible, linked to owning actor (player-controlled characters)
    if (data.type === ActorType.Pc || data.type === ActorType.Ally) {
      this.updateSource({
        prototypeToken: {
          ...prototypeToken,
          displayBars: CONST.TOKEN_DISPLAY_MODES.ALWAYS,
          actorLink: true
        }
      });
    }

    // NPC, Enemy, Boss: bars visible to GM only
    if (data.type === "npc" || data.type === "enemy" || data.type === "boss") {
      this.updateSource({
        prototypeToken: {
          ...prototypeToken,
          displayBars: CONST.TOKEN_DISPLAY_MODES.OWNER
        }
      });
    }
  }

  /**
   * Raises the `dimensionalwar.actorKO` hook the moment a character is KO'd:
   * HP going from above 0 to 0 or below. This covers every way HP changes
   * (damage, sheet edits, macros) and unlinked tokens, since their synthetic
   * actors run _onUpdate too. It fires on every client; listeners that talk to
   * the outside world (the Kefka sync module) must only act on one of them.
   */
  protected override _onUpdate(changed: any, options: any, userId: string): void {
    super._onUpdate(changed, options, userId);
    const hp = (this.system as any)?.resources?.hp?.value;
    const previous = (this as any)._dwSeenHp;
    (this as any)._dwSeenHp = hp;
    if (
      typeof previous === "number" &&
      typeof hp === "number" &&
      previous > 0 &&
      hp <= 0
    ) {
      (Hooks as any).callAll("dimensionalwar.actorKO", this);
    }
  }

  override prepareDerivedData(): void {
    super.prepareDerivedData();

    // Clamp health within the appropriate range.
    const system = this.system as unknown as {
      resources: {
        hp: { min: number; value: number; max: number };
        mp: { min: number; value: number; max: number };
      };
    };
    if (!system.resources) return;
    const { hp, mp } = system.resources;

    hp.min = -(hp.max * 3);
    hp.value = Math.clamp(hp.value, hp.min, hp.max);

    // Seed the HP this client last saw (see _onUpdate); assigned dynamically
    // for the same reason as _baseSpeeds (runs inside the Actor constructor).
    if ((this as any)._dwSeenHp === undefined) (this as any)._dwSeenHp = hp.value;

    mp.min = 0;
    mp.value = Math.clamp(mp.value, mp.min, mp.max);

    // Calculated totals that Active Effects can target. Effects in the "final"
    // phase run right after this method, so they modify these computed values.
    // (Not in the data schema: rebuilt from scratch on every prepare.)
    (system as any).derived = computeDerivedStats(system);
    // Remember pre-effect values so the Effects tab can show base → current.
    (this as any)._baseDerived = {
      "system.resources.hp.min": hp.min,
      "system.derived.soak.physical": (system as any).derived.soak.physical,
      "system.derived.soak.magical": (system as any).derived.soak.magical,
      "system.derived.soak.shield": (system as any).derived.soak.shield,
      "system.derived.trance.max": (system as any).derived.trance.max,
      "system.derived.limitBreak.max": (system as any).derived.limitBreak.max
    };
  }

  override prepareBaseData(): void {
    super.prepareBaseData();
    const system = this.system as any;

    // Clear speeds so the getters below compute fresh from skills,
    // then seed system.speeds with those base values so Active Effects
    // (applied after prepareBaseData) can ADD/OVERRIDE them.
    system.speeds = undefined;
    system.speeds = {
      walking: this.walkingSpeed,
      acrobatics: this.acrobaticsSpeed,
      swimming: this.swimmingSpeed,
      burrowing: this.burrowingSpeed,
      flying: this.flyingSpeed
    };
    // Remember the pre-effect speeds so the Effects tab can show base → current.
    // NOTE: assigned dynamically (no class field / #private) because Foundry
    // runs prepareBaseData from inside the Actor constructor, before field
    // initializers would run (and useDefineForClassFields would reset them).
    (this as any)._baseSpeeds = { ...system.speeds };
  }

  /**
   * The value at `key` before any Active Effects were applied.
   * `key` is a full actor path such as "system.statistics.strength.value".
   * Speeds are computed in prepareBaseData (not stored), so they're special-cased.
   */
  getBaseValue(key: string): unknown {
    const derivedBase = (this as any)._baseDerived;
    if (derivedBase && key in derivedBase) return derivedBase[key];
    if (key.startsWith("system.speeds.")) {
      return (this as any)._baseSpeeds?.[key.slice("system.speeds.".length)];
    }
    if (key.startsWith("system.")) {
      return foundry.utils.getProperty(
        (this.system as any)._source ?? {},
        key.slice("system.".length)
      );
    }
    return foundry.utils.getProperty((this as any)._source ?? {}, key);
  }

  /**
   * Get the skill level from actor.system.skills.movement[skillName]
   * Handles both simple structure {level, bonus} and complex structure with statistics array
   */
  getMovementSkillLevel(skillName: string): number {
    const system = this.system as any;
    const skill = system?.skills?.movement?.[skillName];
    if (!skill) return 0;

    // Handle both simple structure {level, bonus} and complex structure with statistics array
    if (Array.isArray(skill)) {
      return skill[0]?.level ?? 0;
    }
    return skill.level ?? 0;
  }

  /**
   * Calculate speed from skill level using the formula: 20 + (ceil(level / 3) * 5)
   */
  calculateSpeedFromLevel(skillLevel: number): number {
    return 20 + Math.ceil(skillLevel / 3) * 5;
  }

  get walkingSpeed(): number {
    const speeds = (this.system as any)?.speeds;
    if (speeds?.walking !== undefined) return speeds.walking;
    return this.calculateSpeedFromLevel(
      this.getMovementSkillLevel("Athletics")
    );
  }
  set walkingSpeed(value: number) {
    (this.system as any).speeds.walking = value;
  }

  get acrobaticsSpeed(): number {
    const speeds = (this.system as any)?.speeds;
    if (speeds?.acrobatics !== undefined) return speeds.acrobatics;
    return this.calculateSpeedFromLevel(
      this.getMovementSkillLevel("Acrobatics")
    );
  }
  set acrobaticsSpeed(value: number) {
    (this.system as any).speeds.acrobatics = value;
  }

  get swimmingSpeed(): number {
    const speeds = (this.system as any)?.speeds;
    if (speeds?.swimming !== undefined) return speeds.swimming;
    return this.calculateSpeedFromLevel(this.getMovementSkillLevel("Swimming"));
  }
  set swimmingSpeed(value: number) {
    (this.system as any).speeds.swimming = value;
  }

  get burrowingSpeed(): number {
    const system = this.system as any;
    if (system?.speeds?.burrowing !== undefined) return system.speeds.burrowing;
    const burrowingLevel = system?.movementFlags?.burrowing ?? 0;
    return burrowingLevel > 0
      ? this.calculateSpeedFromLevel(burrowingLevel)
      : 0;
  }
  set burrowingSpeed(value: number) {
    (this.system as any).speeds.burrowing = value;
  }

  get flyingSpeed(): number {
    const speeds = (this.system as any)?.speeds;
    if (speeds?.flying !== undefined) return speeds.flying;
    if ((this as SystemActor<ActorType>).system?.movementFlags?.hasFlight) {
      if (
        (this as SystemActor<ActorType>).system?.movementFlags
          ?.hasImprovedFlight
      ) {
        return this.walkingSpeed * 5;
      } else {
        return this.walkingSpeed * 2;
      }
    }
    return 0;
  }
  set flyingSpeed(value: number) {
    (this.system as any).speeds.flying = value;
  }

  is_pc(): this is SystemActor<ActorType.Pc> {
    return this.type === ActorType.Pc;
  }

  is_npc(): this is SystemActor<ActorType.Npc> {
    return this.type === ActorType.Npc;
  }

  is_ally(): this is SystemActor<ActorType.Ally> {
    return this.type === ActorType.Ally;
  }

  is_enemy(): this is SystemActor<ActorType.Enemy> {
    return this.type === ActorType.Enemy;
  }

  is_boss(): this is SystemActor<ActorType.Boss> {
    return this.type === ActorType.Boss;
  }

  is_character(): this is SystemActor<
    | ActorType.Pc
    | ActorType.Npc
    | ActorType.Ally
    | ActorType.Enemy
    | ActorType.Boss
  > {
    return (
      this.is_pc() ||
      this.is_npc() ||
      this.is_ally() ||
      this.is_enemy() ||
      this.is_boss()
    );
  }
}

export function isSystemActor(
  actor: SystemActor,
  type: ActorType
): asserts actor is SystemActor<typeof type> {
  if (actor.type !== type) {
    throw new Error(`Actor is not of type ${type}`);
  }
}
