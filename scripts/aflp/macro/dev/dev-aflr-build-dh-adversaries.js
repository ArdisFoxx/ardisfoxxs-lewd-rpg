/*
 * AFLR - Daggerheart adversary builder (batch 1: 5 monsters)
 * Idempotent: skips any adversary whose aflrKey already exists in aflr-dh-actors.
 * Resolves condition @UUID links at runtime from aflr-dh-items by aflrKey.
 * Run as a GM macro on the Daggerheart world, or paste into the console.
 */
(async () => {
  const MID = "ardisfoxxs-lewd-rpg";
  const itemsPack = game.packs.get(`${MID}.aflr-dh-items`);
  const actorsPack = game.packs.get(`${MID}.aflr-dh-actors`);
  if (!itemsPack || !actorsPack) { ui.notifications?.error("AFLR DH packs not found"); return; }

  // 1. condition slug -> full UUID (from aflr-dh-items)
  const cidx = await itemsPack.getIndex({ fields: ["flags." + MID + ".aflrKey"] });
  const C = {};
  for (const e of cidx) { const k = e.flags?.[MID]?.aflrKey; if (k) C[k] = `Compendium.${itemsPack.collection}.Item.${e._id}`; }
  const L = (slug, text) => { if (!C[slug]) throw new Error("no link target: " + slug); return `@UUID[${C[slug]}]{${text}}`; };

  // 2. helpers
  const dmg = (count, die, bonus) => ({
    parts: { hitPoints: { value: { custom: { enabled: false, formula: "" }, flatMultiplier: count, dice: die, bonus: bonus, multiplier: "flat" }, applyTo: "hitPoints" } }
  });
  const feat = (name, html) => ({ name, type: "feature", img: "icons/svg/aura.svg", system: { description: html, resource: null, actions: {} } });
  const adv = o => ({
    name: o.name, type: "adversary", img: o.img || "icons/svg/mystery-man.svg",
    system: {
      tier: o.tier, type: o.role, difficulty: o.diff, size: o.size || "medium",
      motivesAndTactics: o.motives,
      description: o.desc || "",
      resources: {
        hitPoints: { value: 0, max: o.hp, isReversed: true },
        stress: { value: 0, max: o.stress, isReversed: true }
      },
      damageThresholds: { major: o.major, severe: o.severe },
      attack: { name: o.atkName, range: o.atkRange, type: "attack", actionType: "action", damage: dmg(o.atkCount, o.atkDie, o.atkBonus) }
    },
    items: o.features,
    flags: { [MID]: { aflrKey: o.slug } }
  });

  // 3. the five adversaries
  const builds = [
    adv({
      slug: "bondage-mimic", name: "Bondage Mimic", role: "skulk", tier: 2, diff: 14, hp: 5, stress: 3, major: 9, severe: 18, size: "medium",
      motives: "Lurk disguised, ambush the curious, bind and savor.",
      desc: "<p>An ordinary-looking chest, wardrobe, or strongbox that is anything but - a hungry shapeshifter that swallows its victims in living rope and silk.</p>",
      atkName: "Constricting Coils", atkRange: "melee", atkCount: 1, atkDie: "d8", atkBonus: 2,
      features: [
        feat("Spring the Trap (Reaction)", `<p>When a creature touches the disguised Mimic or ends a move within Melee range, the GM can spend a Fear: the target must succeed on an Agility Reaction Roll or be <em>trapped</em> - <em>Restrained</em> and <em>Vulnerable</em> until they break free with a successful Instinct Roll. This is a <strong>Bondage</strong> effect.</p>`),
        feat("False Treasure (Passive)", `<p>The Mimic appears as an ordinary container or valuable until it strikes. Its first attack against an unaware creature is made with advantage.</p>`)
      ]
    }),
    adv({
      slug: "living-pornography", name: "Living Pornography", role: "support", tier: 2, diff: 13, hp: 5, stress: 4, major: 8, severe: 16, size: "medium",
      motives: "Display, transfix, debase the onlookers.",
      desc: "<p>An animated tableau of writhing forms given obscene, hypnotic life. It exists to be seen, and to ruin those who look too long.</p>",
      atkName: "Obscene Lash", atkRange: "close", atkCount: 1, atkDie: "d6", atkBonus: 2,
      features: [
        feat("On Display (Spend a Fear)", `<p>The construct contorts into an obscene tableau. Each creature within Close range must succeed on a Presence Reaction Roll or become ${L("exposed", "Exposed")} (gaining <em>Vulnerable</em>) and gain 1 ${L("arousal", "Arousal")}, unable to look away.</p>`),
        feat("Feeds on Attention (Passive)", `<p>Whenever a creature within Close range becomes Exposed, the Living Pornography clears a Stress.</p>`)
      ]
    }),
    adv({
      slug: "goblin-lust-shaman", name: "Goblin Lust Shaman", role: "leader", tier: 1, diff: 12, hp: 4, stress: 4, major: 7, severe: 14, size: "small",
      motives: "Inflame, enthrall, command the heat-struck.",
      desc: "<p>A wizened goblin spellcaster who trades in want instead of fire, binding stronger creatures to its will with a chant and a leer.</p>",
      atkName: "Hex-Spit", atkRange: "close", atkCount: 1, atkDie: "d6", atkBonus: 1,
      features: [
        feat("Heat Hex (Spend a Fear)", `<p>The shaman chants a sweltering curse. Each creature within Close range must succeed on an Instinct Reaction Roll or become ${L("entranced", "Entranced")} until they mark 2 Stress - glassy-eyed, unable to act, and <em>Vulnerable</em>.</p>`),
        feat("Captive Audience (Passive)", `<p>The shaman's attacks against an Entranced creature deal an extra 1d6 damage, and it has advantage on rolls to command or manipulate them.</p>`)
      ]
    }),
    adv({
      slug: "effulgent-jellygirl", name: "Effulgent Jellygirl", role: "standard", tier: 3, diff: 14, hp: 7, stress: 3, major: 11, severe: 22, size: "medium",
      motives: "Engulf, fill, breed within.",
      desc: "<p>A translucent, faintly glowing ooze in the shape of a voluptuous girl. It engulfs prey and pumps them full of luminous spawn.</p>",
      atkName: "Smothering Embrace", atkRange: "melee", atkCount: 2, atkDie: "d8", atkBonus: 3,
      features: [
        feat("Engulf and Fill (Spend a Fear)", `<p>A <em>Restrained</em> creature within Melee range becomes <strong>Enveloped</strong>, drawn inside the ooze's body. While Enveloped, the target gains 1 ${L("arousal", "Arousal")} each time they make an action roll, the jelly pumping them full of glowing spawn. When the Jellygirl takes Severe damage, all Enveloped creatures are freed and the condition ends.</p>`),
        feat("Clinging Grip (Passive)", `<p>A creature struck by Smothering Embrace becomes <em>Restrained</em> (temporary) until they break free with a successful Strength Roll.</p>`)
      ]
    }),
    adv({
      slug: "brimstone-rut-drake", name: "Brimstone Rut Drake", role: "solo", tier: 4, diff: 17, hp: 10, stress: 5, major: 15, severe: 30, size: "large",
      motives: "Dominate, mark, breed the worthy.",
      desc: "<p>A heat-blooded lesser dragon wreathed in smoldering pheromones. It does not hoard gold - it hoards mates.</p>",
      atkName: "Rending Claws", atkRange: "melee", atkCount: 3, atkDie: "d10", atkBonus: 6,
      features: [
        feat("Dominating Musk (Spend a Fear)", `<p>The drake floods the area with heady pheromones. Each creature within Close range gains 1 ${L("arousal", "Arousal")} and becomes ${L("horny", "Horny 1")}, knees weakening.</p>`),
        feat("Apex Rut (Spend 2 Fear)", `<p>The drake fixes on a creature within Close range whose ${L("creature-fetish", "Creature Fetish")} names its kind. That creature gains the ${L("submitting", "Submitting")} condition toward the drake and cannot make moves against it.</p>`),
        feat("Relentless (2) (Passive)", `<p>As a solo adversary, the drake can be spotlighted up to two times per GM turn.</p>`)
      ]
    })
  ];

  // 4. folder in actors pack
  await actorsPack.configure({ locked: false });
  let folder = actorsPack.folders?.find(f => f.name === "Adversaries");
  if (!folder) folder = await Folder.create({ name: "Adversaries", type: "Actor", color: "#6e1d1d", sorting: "m" }, { pack: actorsPack.collection });

  // 5. create (idempotent)
  const aidx = await actorsPack.getIndex({ fields: ["flags." + MID + ".aflrKey"] });
  const existing = new Set([...aidx].map(e => e.flags?.[MID]?.aflrKey).filter(Boolean));
  let created = 0, skipped = 0, feats = 0, errors = [];
  for (const b of builds) {
    if (existing.has(b.flags[MID].aflrKey)) { skipped++; continue; }
    b.folder = folder.id;
    try {
      const doc = await Actor.create(b, { pack: actorsPack.collection });
      if (doc) { created++; feats += (doc.items?.size || 0); }
    } catch (e) { errors.push(b.name + ": " + (e.message || e)); }
  }
  await actorsPack.configure({ locked: true });

  const fin = await actorsPack.getIndex();
  const msg = `AFLR adversaries: created ${created}, skipped ${skipped}, embedded features ${feats}, pack size ${fin.size}` + (errors.length ? ` | ERRORS: ${errors.join("; ")}` : "");
  console.log(msg);
  ui.notifications?.info(msg);
})();
