// ===============================
// AFLP System Adapter - D&D 5e (dnd5e-adapter.js)
// ===============================
// Phase 1 stub. Implements the cheap, clearly-correct parts (actor
// classification, pass/fail resolution, native condition toggling) and leaves
// content-dependent behavior (AFLP effect items) inert until the 5e content
// layer (Kinks & Cantrips) is ported. Methods are dormant until AFLP mechanics
// fire, so nothing here affects module load.
// ===============================

(() => {
  window.AFLP = window.AFLP || {};
  if (!AFLP.SystemAdapter) {
    console.error("AFLP | dnd5e adapter loaded before SystemAdapter base.");
    return;
  }
  if (AFLP.Dnd5eAdapter) return;

  class Dnd5eAdapter extends AFLP.SystemAdapter {
    get id() { return "dnd5e"; }
    contentPackIds() { return ["aflr-5e-items"]; }

    get capabilities() {
      return {
        degreesOfSuccess: false,  // 5e ability saves are pass/fail
        valuedConditions: false,  // exhaustion aside, AFLP valued conditions are custom content
        nativeArousal: null,      // no native arousal resource; AFLP-owned flag
        resistKind: "con",        // Constitution save resists cumming
      };
    }

    isPC(actor) { return actor?.type === "character"; }
    isNPC(actor) { return actor?.type === "npc"; }
    isMonster(actor) { return actor?.type === "npc" && !actor?.hasPlayerOwner; }

    // Map AFLP / pf2e-flavored condition keys to dnd5e status ids.
    // null = no 5e equivalent (skip rather than guess).
    conditionSlug(key) {
      const map = {
        grabbed: "grappled",
        grappled: "grappled",
        restrained: "restrained",
        prone: "prone",
        stunned: "stunned",
        blinded: "blinded",
        deafened: "deafened",
        frightened: "frightened",
        paralyzed: "paralyzed",
        unconscious: "unconscious",
        sickened: "poisoned",   // closest 5e analog
        // off-guard / flat-footed: no 5e condition (expressed as attacker advantage); skip
      };
      return map[key] ?? null;
    }

    // 5e core conditions are status effects toggled on the actor (core Foundry API).
    async applyNativeCondition(actor, slug, value = null, tokenId = null) {
      const target = tokenId ? this.liveActor(actor, tokenId) : actor;
      const statusId = this.conditionSlug(slug);
      if (!statusId || typeof target?.toggleStatusEffect !== "function") return;
      try { await target.toggleStatusEffect(statusId, { active: true }); }
      catch (e) { /* swallow */ }
    }

    async removeCondition(actor, slug, tokenId = null) {
      const target = tokenId ? this.liveActor(actor, tokenId) : actor;
      const statusId = this.conditionSlug(slug);
      if (!statusId || typeof target?.toggleStatusEffect !== "function") return;
      try { await target.toggleStatusEffect(statusId, { active: false }); }
      catch (e) { /* swallow */ }
    }

    // AFLP custom conditions are PF2e content items with no 5e counterpart yet.
    // Fall through to native mapping for core conditions; otherwise inert.
    async applyCondition(actor, slug, uuid = null, value = null, tokenId = null) {
      return this.applyNativeCondition(actor, slug, value, tokenId);
    }

    // 5e effects would be ActiveEffects built from a ported content registry,
    // which does not exist yet. Inert until the content layer lands.
    async applyEffect(actor, uuid, opts = {}) {
      return null;
    }

    // Constitution saving throw resists cumming. Falls back to a plain d20 if
    // the system save API is unavailable.
    async rollResist(actor, { dc = 15, kind = "con", flavor = "", options = [] } = {}) {
      try {
        const result = await actor.rollSavingThrow?.({ ability: kind, target: dc });
        const r = Array.isArray(result) ? result[0] : result;
        if (r && typeof r.total === "number") return { total: r.total, roll: r, native: true };
      } catch (e) { /* fall through */ }
      const roll = await new Roll("1d20").evaluate();
      if (flavor) await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor });
      return { total: roll.total ?? 0, roll, native: false };
    }

    // 5e is pass/fail.
    degreeOf(total, dc, dieResult = null) {
      return total >= dc ? "success" : "fail";
    }

    // dnd5e roll context lives under msg.flags.dnd5e; outcome-driven features
    // (disposition shifts) are deferred until ported. Inert for now.
    readMessageContext(msg) {
      return null;
    }
  }

  AFLP.Dnd5eAdapter = Dnd5eAdapter;
})();
