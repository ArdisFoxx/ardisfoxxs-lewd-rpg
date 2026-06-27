// ===============================
// AFLP System Adapter - Daggerheart / Foundryborne (daggerheart-adapter.js)
// ===============================
// AFLP System Adapter - Daggerheart / Foundryborne (daggerheart-adapter.js)
// ===============================
// Daggerheart / Foundryborne support (system id "daggerheart"). Implemented:
// actor classification, condition mapping (flags + native statuses), the
// Stress-as-arousal bridge (Lust Haze; with Vulnerable-at-max handling), the
// Duality edge resist (Hope die vs Fear die -> gain Hope / GM gains Fear), the
// DH-native climax resource verbs (mark/clear Stress, gain Hope, Defeat /
// Bimbofied / Bullified token tracks), and effect application routed through the
// aflr-dh-items content pack via resolveContentUuid. Outcome resolution is
// pass/fail (capabilities.degreesOfSuccess = false); a Hope/Fear-graded mapping
// is a possible later refinement. Methods are dormant until AFLP mechanics fire,
// so nothing here affects module load.
//
// Verified against a live Foundryborne world: Actor types are base / character /
// companion / adversary / npc / environment / party; status ids include
// restrained, vulnerable, hidden. The character data model exposes a top-level
// "resources" container (Stress / Hope / HP live there) for the future bridge.
// ===============================

(() => {
  window.AFLP = window.AFLP || {};
  if (!AFLP.SystemAdapter) {
    console.error("AFLP | daggerheart adapter loaded before SystemAdapter base.");
    return;
  }
  if (AFLP.DaggerheartAdapter) return;

  class DaggerheartAdapter extends AFLP.SystemAdapter {
    get id() { return "daggerheart"; }

    // Daggerheart marks and clears its tracks (Stress, HP, Hope, and AFLR's
    // Arousal), rather than gaining / losing them.
    get markVerb()  { return "mark"; }
    get clearVerb() { return "clear"; }
    resetText(label = "Arousal") { return `${label} clears to 0`; }
    contentPackIds() { return ["aflr-dh-items"]; }

    get capabilities() {
      return {
        degreesOfSuccess: false,  // Hope/Fear outcome mapping pending; pass/fail for now
        valuedConditions: false,
        nativeArousal: "stress",  // Lust Haze: Stress doubles as arousal (toggleable)
        resistKind: "duality",    // Edge resisted via a Duality roll (Hope holds, Fear cums)
      };
    }

    // Verified against the Foundryborne system's declared Actor types:
    // base, character, companion, adversary, npc, environment, party.
    // PC = the player's hero. companion/party/base are treated as neither
    // (not scene creatures), matching how 5e vehicles fall outside both.
    isPC(actor) { return actor?.type === "character"; }
    isNPC(actor) {
      const t = actor?.type;
      return t === "adversary" || t === "npc" || t === "environment";
    }
    isMonster(actor) { return actor?.type === "adversary" && !actor?.hasPlayerOwner; }

    // Map a DH actor's size to a key in AFLP.BASE_CUM_BY_SIZE (cum volume by
    // size). DH does not lean on size the way pf2e does, so most actors fall
    // back to "med" (1 unit / shot). Larger breeders that carry an explicit
    // size scale up.
    cumSizeKey(actor) {
      const raw = String(actor?.system?.size ?? actor?.system?.traits?.size?.value ?? "").toLowerCase();
      const map = {
        tiny: "tiny", small: "sm", sm: "sm", medium: "med", med: "med",
        large: "lg", lg: "lg", huge: "huge", gargantuan: "grg", grg: "grg",
      };
      return map[raw] ?? "med";
    }

    // Daggerheart tier (1-4) for loads scaling. Adversaries carry an explicit
    // tier; player characters map level 1-10 onto the four tiers (1 / 2-4 / 5-7 / 8-10).
    tierOfActor(actor) {
      const t = Number(actor?.system?.tier);
      if (Number.isFinite(t) && t >= 1) return Math.min(4, Math.max(1, Math.round(t)));
      const lvl = Number(actor?.system?.level?.value ?? actor?.system?.level ?? 1) || 1;
      return lvl <= 1 ? 1 : lvl <= 4 ? 2 : lvl <= 7 ? 3 : 4;
    }

    // Brood Roll on Daggerheart: a Duality roll (two d12, Hope die + Fear die) vs
    // the Brood Difficulty. The four outcomes fold onto the same degrees the rest
    // of AFLR uses: success-with-Hope (and a DH crit, rolled doubles) is the
    // critical success; success-with-Fear is a plain success; fail-with-Hope is a
    // failure; fail-with-Fear is a "safe day". Keeps breeding identical to pf2e.
    async rollBrood(dc) {
      const roll = await new Roll("1d12 + 1d12").evaluate();
      const d12s = roll.dice.filter(d => d.faces === 12).flatMap(d => d.results.map(x => x.result));
      const hope = d12s[0] ?? 0, fear = d12s[1] ?? 0;
      const total = hope + fear;
      const isCrit = hope === fear;
      const withHope = isCrit || hope > fear;
      const success = isCrit || total >= dc;
      let degree;
      if (success) degree = withHope ? "crit" : "success";
      else degree = withHope ? "fail" : "safe";
      return { degree, detail: `Hope <strong>${hope}</strong> / Fear <strong>${fear}</strong> = ${total} vs Difficulty ${dc}` };
    }

    // Map AFLP / pf2e-flavored condition keys to Daggerheart conditions.
    // null = no DH equivalent (skip).
    conditionSlug(key) {
      const map = {
        restrained: "restrained",
        grabbed: "restrained",     // DH has no grab; restrained is the closest
        immobilized: "restrained",
        "off-guard": "vulnerable",
        "flat-footed": "vulnerable",
        exposed: "vulnerable",     // stripped clothes -> Vulnerable (Lust Haze)
        hidden: "hidden",
      };
      return map[key] ?? null;
    }

    async applyNativeCondition(actor, slug, value = null, tokenId = null) {
      const target = tokenId ? this.liveActor(actor, tokenId) : actor;
      const statusId = this.conditionSlug(slug);
      if (!statusId || typeof target?.toggleStatusEffect !== "function") return;
      try { await target.toggleStatusEffect(statusId, { active: true }); }
      catch (e) { /* swallow */ }
    }

    async removeCondition(actor, slug, tokenId = null) {
      const target = this.liveActor(actor, tokenId);
      const statusId = this.conditionSlug(slug);
      if (statusId) {
        if (typeof target?.toggleStatusEffect === "function") {
          try { await target.toggleStatusEffect(statusId, { active: false }); } catch (e) { /* swallow */ }
        }
        return;
      }
      // Non-native AFLP condition: clear it from the flag store. setFlag merges
      // recursively, so re-setting a reduced object would NOT drop the key - use
      // the -= deletion syntax to actually remove it.
      const conds = this._aflpConds(target);
      if (conds[slug] != null) {
        try {
          await target.update({ [`flags.${AFLP.FLAG_SCOPE}.aflpConditions.-=${slug}`]: null });
        } catch (e) { /* ignore */ }
      }
    }

    async applyCondition(actor, slug, uuid = null, value = null, tokenId = null) {
      // Lust Haze: Afterglow maps to gaining Hope. PCs only - adversaries have
      // no Hope pool, so for them Afterglow is simply a no-op.
      if (slug === "afterglow") {
        if (!this.isPC(actor)) return;
        try {
          const hope = actor.system?.resources?.hope;
          if (hope) {
            const nv = Math.min(hope.max ?? 6, (hope.value ?? 0) + 1);
            await actor.update({ "system.resources.hope.value": nv });
            await ChatMessage.create({
              speaker: ChatMessage.getSpeaker({ actor }),
              content: `<div class="aflp-chat-card"><p><strong>${actor.name}</strong> basks in the afterglow and gains a Hope (now ${nv}).</p></div>`,
            });
          }
        } catch (e) { /* ignore */ }
        return;
      }
      // Conditions with a native DH status (restrained/vulnerable) toggle it.
      if (this.conditionSlug(slug)) {
        return this.applyNativeCondition(actor, slug, value, tokenId);
      }
      // Other AFLP custom conditions (Mind Break, Defeated, Submitting,
      // Dominating, ...) have no DH equivalent: store them in a flag keyed by
      // slug -> numeric value. Valued conditions add; binary ones land at 1.
      const target = this.liveActor(actor, tokenId);
      const conds = foundry.utils.duplicate(this._aflpConds(target));
      conds[slug] = (conds[slug] ?? 0) + (value ?? 1);
      try { await target.setFlag(AFLP.FLAG_SCOPE, "aflpConditions", conds); } catch (e) { /* ignore */ }
    }

    // --- AFLP custom condition state (flag-backed on DH) ---
    // Conditions with a native DH status resolve against that status; the rest
    // live in an AFLP flag keyed by slug -> numeric value.
    _aflpConds(actor) {
      return actor?.getFlag?.(AFLP.FLAG_SCOPE, "aflpConditions") ?? {};
    }

    hasCondition(actor, key, tokenId = null) {
      const native = this.conditionSlug(key);
      const t = this.liveActor(actor, tokenId);
      if (native) return !!t?.statuses?.has?.(native);
      return (this._aflpConds(t)[key] ?? 0) > 0;
    }

    conditionValue(actor, key, tokenId = null) {
      const native = this.conditionSlug(key);
      const t = this.liveActor(actor, tokenId);
      if (native) return t?.statuses?.has?.(native) ? 1 : 0;
      return this._aflpConds(t)[key] ?? 0;
    }

    async setConditionValue(actor, key, value, tokenId = null) {
      if (this.conditionSlug(key)) return; // native statuses are binary
      const t = this.liveActor(actor, tokenId);
      if (!(value > 0)) {
        // Removal: setFlag merges recursively, so re-setting a reduced object
        // would NOT drop the key - use the -= deletion syntax to actually
        // remove it (same trap removeCondition guards against).
        const conds = this._aflpConds(t);
        if (conds[key] != null) {
          try { await t.update({ [`flags.${AFLP.FLAG_SCOPE}.aflpConditions.-=${key}`]: null }); } catch (e) { /* ignore */ }
        }
        return;
      }
      const conds = foundry.utils.duplicate(this._aflpConds(t));
      conds[key] = value;
      try { await t.setFlag(AFLP.FLAG_SCOPE, "aflpConditions", conds); } catch (e) { /* ignore */ }
    }

    // --- Arousal backing: optional Stress bridge (OFF by default) ---
    // Off by default. Under the standard model, Stress is the will to resist
    // (draining toward Mind Break) and Arousal is its own scene track. ONLY when
    // "Stress as Arousal" is explicitly enabled does arousal read and write
    // Daggerheart Stress (system.resources.stress) instead of the AFLP flag,
    // making the two one track. Off keeps them decoupled.
    get _bridgeOn() {
      return AFLP.Settings?.stressAsArousal === true;
    }

    _stress(actor) {
      return actor?.system?.resources?.stress ?? null;
    }

    getArousalCurrent(actor) {
      if (this._bridgeOn) {
        const s = this._stress(actor);
        if (s) return s.value ?? 0;
      }
      return super.getArousalCurrent(actor);
    }

    nativeArousalMax(actor) {
      if (this._bridgeOn) {
        const s = this._stress(actor);
        if (s) return s.max ?? 6;
      }
      return null;
    }

    async setArousalCurrent(actor, value, max = null) {
      if (this._bridgeOn) {
        const s = this._stress(actor);
        if (s) {
          const smax = s.max ?? 6;
          const wasMaxed = (s.value ?? 0) >= smax;
          const v = Math.max(0, Math.min(Math.round(value), smax));
          await actor.update({ "system.resources.stress.value": v });
          // Mirror into the AFLP flag so any not-yet-rerouted flag reads stay
          // consistent during the migration. Stress remains source of truth.
          try {
            const fa = structuredClone(actor.getFlag(AFLP.FLAG_SCOPE, "arousal") ?? AFLP.arousalDefaults);
            fa.current = v; fa.max = smax;
            await actor.setFlag(AFLP.FLAG_SCOPE, "arousal", fa);
          } catch (e) { /* compendium / read-only */ }
          // DH rule: marking your last Stress makes you Vulnerable until you
          // clear at least 1 Stress. The system auto-applies that Vulnerable at
          // max but does not remove it when Stress drops, so it sticks after a
          // climax clears Stress. Relieve it ourselves on the maxed -> below-max
          // transition. Gated on wasMaxed so a Vulnerable applied while NOT
          // maxed (e.g. a scene's Exposed mapping) is left untouched.
          if (wasMaxed && v < smax) {
            try {
              const target = this.liveActor(actor);
              if (target?.statuses?.has?.("vulnerable")) {
                await target.toggleStatusEffect("vulnerable", { active: false });
              }
            } catch (e) { /* ignore */ }
          }
          return { current: v, max: smax };
        }
      }
      return super.setArousalCurrent(actor, value, max);
    }

    // DH effects: resolve the (canonical PF2e) UUID to this system's tagged
    // equivalent in aflr-dh-items, then create it on the actor - mirroring the
    // PF2e item path. badgeValue applies only when the DH item carries a badge
    // (most don't; DH valued conditions live in AFLP flags), so it is a safe
    // no-op otherwise. systemMerge / flagProps / name still apply.
    async applyEffect(actor, uuid, { badgeValue = null, systemMerge = null, flagProps = null, name = null, noHook = false } = {}) {
      if (!uuid) return null;
      const doc = await fromUuid(this.resolveContentUuid(uuid) || uuid);
      if (!doc) return null;
      const data = doc.toObject();
      if (name !== null) data.name = name;
      if (badgeValue !== null && data.system?.badge !== undefined) data.system.badge.value = badgeValue;
      if (systemMerge !== null) data.system = foundry.utils.mergeObject(data.system ?? {}, systemMerge);
      if (flagProps) for (const [path, val] of Object.entries(flagProps)) foundry.utils.setProperty(data, path, val);
      return actor.createEmbeddedDocuments("Item", [data], noHook ? { noHook: true } : {});
    }

    // --- Climax reward/penalty primitives (DH-native) ---
    async gainHope(actor, n = 1) {
      const a = this.liveActor(actor);
      const hope = a?.system?.resources?.hope;
      if (!hope) return null;
      const nv = Math.min(hope.max ?? 6, (hope.value ?? 0) + n);
      await a.update({ "system.resources.hope.value": nv });
      return nv;
    }
    async clearStress(actor, n = 1) {
      const a = this.liveActor(actor);
      const st = a?.system?.resources?.stress;
      if (!st) return null;
      const nv = Math.max(0, (st.value ?? 0) - n);
      await a.update({ "system.resources.stress.value": nv });
      return nv;
    }
    // Mark Stress as a debuff: cap at max, never spill into HP - a kink penalty
    // should not deal damage the way a combat Stress overflow does.
    async markStress(actor, n = 1) {
      const a = this.liveActor(actor);
      const st = a?.system?.resources?.stress;
      if (!st) return null;
      const nv = Math.min(st.max ?? 6, (st.value ?? 0) + n);
      await a.update({ "system.resources.stress.value": nv });
      return nv;
    }
    // The disadvantage-token spiral: Defeat is the valued condition that makes a
    // creature resist Carnal actions at disadvantage. Capped at 3; keep any
    // Defeat feature resource track in step with the flag count.
    async markSpiralToken(actor, n = 1) {
      const a = this.liveActor(actor);
      // Anti-stack: a Bimbofied creature cannot accrue Defeat on top - the
      // bimbo's permanent tokens replace the Defeat spiral. Leave Defeat as-is.
      if ((this.conditionValue(a, "bimbofied") ?? 0) > 0) return this.conditionValue(a, "defeat") ?? 0;
      const cur = this.conditionValue(a, "defeat") ?? 0;
      const next = Math.min(3, cur + n);
      await this.setConditionValue(a, "defeat", next);
      try {
        const feat = a.items?.find?.(i =>
          i.getFlag?.(AFLP.FLAG_SCOPE, "aflrKey") === "defeat" || /^defeat$/i.test(i.name ?? ""));
        if (feat?.system?.resource?.type) await feat.update({ "system.resource.value": next });
      } catch (e) { /* feature absent; flag is source of truth */ }
      return next;
    }

    // Bimbofied: its own valued token condition (cap 3), more permanent than
    // Defeat and never stacked with it. Set to an absolute level - the
    // Bimbomancer conversion computes the new total. Keeps any Bimbofied feature
    // resource track in step with the flag count.
    async setBimbofied(actor, level) {
      const a = this.liveActor(actor);
      const next = Math.max(0, Math.min(3, level ?? 0));
      await this.setConditionValue(a, "bimbofied", next);
      try {
        const feat = a.items?.find?.(i =>
          i.getFlag?.(AFLP.FLAG_SCOPE, "aflrKey") === "bimbofied" || /^bimbofied$/i.test(i.name ?? ""));
        if (feat?.system?.resource?.type) await feat.update({ "system.resource.value": next });
      } catch (e) { /* feature absent; flag is source of truth */ }
      return next;
    }

    // Bullified - the dominant counterpart to Bimbofied. Token track (cap 3);
    // its disadvantage points outward at the Bull's Carnal targets.
    async setBullified(actor, level) {
      const a = this.liveActor(actor);
      const next = Math.max(0, Math.min(3, level ?? 0));
      await this.setConditionValue(a, "bullified", next);
      try {
        const feat = a.items?.find?.(i =>
          i.getFlag?.(AFLP.FLAG_SCOPE, "aflrKey") === "bullified" || /^bullified$/i.test(i.name ?? ""));
        if (feat?.system?.resource?.type) await feat.update({ "system.resource.value": next });
      } catch (e) { /* feature absent; flag is source of truth */ }
      return next;
    }

    // Edge resist - Daggerheart Duality (Lust Haze: "Hope holds, Fear cums").
    // A PC rolls a Duality roll (Hope die vs Fear die): with Hope holds the
    // edge, with Fear cums, matching dice is a critical hold. With Hope the PC
    // gains a Hope; with Fear the GM gains a Fear. The duality axis decides the
    // outcome, so the level-based DC only shapes the returned `total` (the
    // shared edge flow reads succeeded = total>=dc, crit = total>=dc+10) - no
    // system branching is needed in _rollEdge. Adversaries have no Hope/Fear, so
    // they roll a flat d20 vs the DC like any other creature.
    async rollResist(actor, { dc = 15, kind = null, flavor = "", options = [] } = {}) {
      const name = actor?.name ?? "The character";

      // Hooked (chemical/lewd dependence) imposes disadvantage on edge-resist
      // rolls: the body is primed to give in. The module does not track which
      // substance, so any edge resist while Hooked takes the penalty.
      const hooked = (this.conditionValue?.(actor, "hooked") ?? 0) > 0;

      // Adversaries / NPCs: flat d20 vs DC (no Duality). Hooked applies a
      // Daggerheart disadvantage die (-1d6).
      if (!this.isPC(actor)) {
        const roll = await new Roll(hooked ? "1d20 - 1d6" : "1d20").evaluate();
        const total = Math.max(1, roll.total ?? 0);
        await roll.toMessage({
          speaker: ChatMessage.getSpeaker({ actor }),
          flavor: `${name} resists the edge (${hooked ? "d20 - d6, Hooked" : "d20"} vs DC ${dc})`,
        });
        return { total, roll, native: true };
      }

      // PC: Duality roll - a Hope d12 vs a Fear d12. While Hooked the climax
      // presses harder: the Fear die is rolled at advantage (two d12s, keep the
      // higher), biasing the resist toward breaking - the edge-axis expression
      // of disadvantage on the resist roll.
      const hopeRoll = await new Roll("1d12").evaluate();
      const fearRoll = await new Roll(hooked ? "2d12kh" : "1d12").evaluate();
      const hopeDie  = hopeRoll.dice[0]?.results?.[0]?.result ?? hopeRoll.total ?? 0;
      const fearDie  = fearRoll.total ?? 0;
      const duality  = hopeRoll;                       // returned roll handle
      const isCrit   = hopeDie === fearDie;            // matching dice = critical, with Hope
      const withHope = isCrit || hopeDie > fearDie;

      // Encode the duality outcome into a total the shared edge flow reads.
      const total = isCrit ? (dc + 10) : (withHope ? dc : dc - 1);

      let resourceNote = "";
      if (withHope) {
        try {
          const hope = actor.system?.resources?.hope;
          if (hope) {
            const nv = Math.min(hope.max ?? 6, (hope.value ?? 0) + 1);
            await actor.update({ "system.resources.hope.value": nv });
            resourceNote = `<p style="font-size:11px;color:#4a8a6a;">${name} gains a Hope (now ${nv}).</p>`;
          }
        } catch (e) { /* ignore */ }
      } else {
        // GM gains a Fear (core system resource). Only the GM client may write a
        // world setting; AFLP automation generally runs GM-side, but guard anyway.
        try {
          if (game.user?.isGM) {
            const cur = Number(game.settings.get("daggerheart", "ResourcesFear") ?? 0);
            await game.settings.set("daggerheart", "ResourcesFear", cur + 1);
            resourceNote = `<p style="font-size:11px;color:#a05050;">The GM gains a Fear (now ${cur + 1}).</p>`;
          } else {
            resourceNote = `<p style="font-size:11px;color:#a05050;">The GM gains a Fear.</p>`;
          }
        } catch (e) { /* ignore */ }
      }

      const outcomeLabel = isCrit ? "critical, with Hope" : (withHope ? "with Hope" : "with Fear");
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="aflp-chat-card">
          <p><strong>${name}</strong> rolls Duality to Edge${hooked ? " (Hooked - Fear at advantage)" : ""}: Hope <strong>${hopeDie}</strong> / Fear <strong>${fearDie}</strong> - <strong>${outcomeLabel}</strong>.</p>
          <p>${withHope ? "Hope holds the edge." : "Fear breaks through - the climax comes."}</p>
          ${resourceNote}
        </div>`,
      });

      return { total, roll: duality, native: true };
    }

    // Hope/Fear-aware degree mapping for read message contexts is a later DH
    // pass; pass/fail is sufficient for the edge flow, which reads the total.
    degreeOf(total, dc, dieResult = null) {
      return total >= dc ? "success" : "fail";
    }

    readMessageContext(msg) {
      return null;
    }
  }

  AFLP.DaggerheartAdapter = DaggerheartAdapter;

  // External Stress sync: the system (or GM clicks on the DH sheet) can change
  // Stress outside AFLP. When the bridge is on, keep the AFLP mirror flag and
  // any visible arousal bars in step. AFLP's own writes also land here, but the
  // mirror already matches by then, so the setFlag is skipped (no loop: a flag
  // update does not carry system.resources.stress in `changed`).
  Hooks.on("updateActor", (actor, changed) => {
    try {
      if (!(AFLP.system instanceof DaggerheartAdapter)) return;
      if (!AFLP.system._bridgeOn) return;
      const sv = foundry.utils.getProperty(changed, "system.resources.stress.value");
      if (sv === undefined) return;
      const s = actor.system?.resources?.stress;
      if (!s) return;
      const fa = actor.getFlag(AFLP.FLAG_SCOPE, "arousal");
      if (fa && (fa.current !== s.value || fa.max !== s.max)) {
        const c = foundry.utils.duplicate(fa);
        c.current = s.value; c.max = s.max ?? c.max;
        actor.setFlag(AFLP.FLAG_SCOPE, "arousal", c).catch(() => {});
      }
      if (AFLP.Settings?.hsceneEnabled) AFLP.HScene?.refreshArousalForActor?.(actor.id);
    } catch (e) { /* never break other updateActor listeners */ }
  });

  // ===============================
  // Condition manager integration
  // ===============================
  // Surface AFLR's flag-backed conditions (Submitting, Dominating, Mind Break,
  // Horny, Bimbofied, ...) in the Daggerheart condition manager / token HUD, and
  // keep the HUD status and the aflpConditions flag in sync BOTH ways. Conditions
  // with a native DH status (Exposed -> Vulnerable) are already controllable and
  // are not duplicated here; Afterglow (a one-shot Hope gain) and Arousal (a
  // numeric track, not a toggle) are intentionally excluded.
  const AFLR_HUD_CONDS = [
    "submitting", "dominating", "mind-break", "horny", "horny-always",
    "bimbofied", "bullified", "breeding", "denied", "birth-control", "exposed-nude",
    "entranced", "hooked",
  ];
  const AFLR_HUD_IDS = new Set(AFLR_HUD_CONDS);
  const _AFLR_FALLBACK_ICON = "icons/svg/aura.svg";
  const _titleCase = (s) => s.replace(/(^|-)([a-z])/g, (m, a, b) => (a ? " " : "") + b.toUpperCase());

  // Register the status effects at ready (the token HUD reads CONFIG.statusEffects
  // when it renders, which is after ready). Pull each condition's label/icon from
  // its registry def, or from the content pack (aflrKey) for conditions that live
  // only in the pack - Entranced, Hooked.
  Hooks.once("ready", async () => {
    if (!(AFLP.system instanceof DaggerheartAdapter)) return;
    for (const slug of AFLR_HUD_CONDS) {
      if (CONFIG.statusEffects.some(s => s.id === slug)) continue;
      const def = AFLP.conditions?.[slug] ?? {};
      const uuid = def.uuid ?? AFLP.system.contentUuid?.(slug) ?? null;
      let name = def.name ?? null;
      let img  = _AFLR_FALLBACK_ICON;
      try {
        const doc = uuid ? await fromUuid(uuid) : null;
        if (doc) { name = name ?? doc.name; if (doc.img) img = doc.img; }
      } catch (e) { /* fallback */ }
      CONFIG.statusEffects.push({ id: slug, name: name ?? _titleCase(slug), img });
    }
    console.log("AFLP | registered AFLR conditions in the Daggerheart condition manager");
  });

  // Loop guard: while we sync one direction for a given actor+slug, the other
  // direction's hook skips, so flag <-> status never ping-pongs.
  const _aflrBridgeBusy = new Set();
  const _aflrSlugsOf = (ae) => [...(ae?.statuses ?? [])].filter(s => AFLR_HUD_IDS.has(s));

  // HUD status -> flag: a status toggled in the condition manager drives the
  // matching aflpConditions flag (which runs AFLR's onset / end automation via
  // the existing flag-transition hooks).
  Hooks.on("createActiveEffect", async (ae) => {
    try {
      if (!(AFLP.system instanceof DaggerheartAdapter) || !game.user.isGM) return;
      const actor = ae.parent; if (actor?.documentName !== "Actor") return;
      for (const slug of _aflrSlugsOf(ae)) {
        const key = `${actor.id}:${slug}`;
        if (_aflrBridgeBusy.has(key) || AFLP.cond.has(actor, slug)) continue;
        _aflrBridgeBusy.add(key);
        try { await AFLP.cond.apply(actor, slug); } finally { _aflrBridgeBusy.delete(key); }
      }
    } catch (e) { /* never break other listeners */ }
  });
  Hooks.on("deleteActiveEffect", async (ae) => {
    try {
      if (!(AFLP.system instanceof DaggerheartAdapter) || !game.user.isGM) return;
      const actor = ae.parent; if (actor?.documentName !== "Actor") return;
      for (const slug of _aflrSlugsOf(ae)) {
        const key = `${actor.id}:${slug}`;
        if (_aflrBridgeBusy.has(key) || !AFLP.cond.has(actor, slug)) continue;
        _aflrBridgeBusy.add(key);
        try { await AFLP.cond.remove(actor, slug); } finally { _aflrBridgeBusy.delete(key); }
      }
    } catch (e) { /* never break other listeners */ }
  });

  // Flag -> HUD status: when aflpConditions changes (AFLR automation applying or
  // ending a condition), reconcile the token statuses so the condition manager
  // reflects it.
  Hooks.on("updateActor", async (actor, changed) => {
    try {
      if (!(AFLP.system instanceof DaggerheartAdapter) || !game.user.isGM) return;
      const w = foundry.utils.getProperty(changed, `flags.${AFLP.FLAG_SCOPE}`);
      if (!w || !("aflpConditions" in w)) return;
      const conds = actor.getFlag(AFLP.FLAG_SCOPE, "aflpConditions") ?? {};
      for (const slug of AFLR_HUD_IDS) {
        const want = (conds[slug] ?? 0) > 0;
        const have = actor.statuses?.has?.(slug) ?? false;
        if (want === have) continue;
        const key = `${actor.id}:${slug}`;
        if (_aflrBridgeBusy.has(key)) continue;
        _aflrBridgeBusy.add(key);
        try { await actor.toggleStatusEffect(slug, { active: want }); }
        catch (e) { /* ignore */ }
        finally { _aflrBridgeBusy.delete(key); }
      }
    } catch (e) { /* never break other listeners */ }
  });
})();
