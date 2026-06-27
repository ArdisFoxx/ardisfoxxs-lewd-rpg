/*
 * AFLR - Daggerheart genital-type builder (the 11 Cock features + Elixir of Birth Control).
 * Ports the pf2e aflp-lewd-items genital traits to DH-native feature/consumable items in
 * aflr-dh-items, tagged with flags."ardisfoxxs-lewd-rpg".aflrKey so AFLP.system.contentUuid()
 * resolves them DH-natively instead of falling back to the pf2e pack.
 * Idempotent: skips any aflrKey that already exists. Resolves @UUID links (Submitting, Arousal,
 * Horny, Cumflation) at runtime from aflr-dh-items by aflrKey. Run as a GM macro on the DH world.
 */
(async () => {
  const MID = "ardisfoxxs-lewd-rpg";
  const pack = game.packs.get(`${MID}.aflr-dh-items`);
  if (!pack) { ui.notifications?.error("AFLR: aflr-dh-items not found"); return; }

  // aflrKey -> @UUID link resolver (built from the pack index)
  const idx = await pack.getIndex({ fields: ["flags." + MID + ".aflrKey"] });
  const ID = {};
  for (const e of idx) { const k = e.flags?.[MID]?.aflrKey; if (k) ID[k] = e._id; }
  const link = (slug, text) => {
    if (!ID[slug]) throw new Error("AFLR genitals: missing link target " + slug + " (build conditions first)");
    return `@UUID[Compendium.${pack.collection}.Item.${ID[slug]}]{${text}}`;
  };
  const sub = t => link("submitting", t);
  const aro = t => link("arousal", t);
  const hor = t => link("horny", t);
  const cum = t => link("cumflation", t);

  const feat = (slug, name, html) => ({
    name, type: "feature", img: "icons/svg/aura.svg",
    system: { actions: {}, attribution: {}, description: html, featureForm: "passive", multiclassOrigin: false, originItemType: null, resource: null },
    flags: { [MID]: { aflrKey: slug } }
  });
  const cons = (slug, name, html) => ({
    name, type: "consumable", img: "icons/svg/regen.svg",
    system: { actions: {}, attribution: {}, consumeOnUse: false, description: html, quantity: 1 },
    flags: { [MID]: { aflrKey: slug } }
  });

  const builds = [
    feat("cock-breeder", "Cock (Breeder)",
      `<p>A <strong>Cock</strong> built to breed. When you climax inside a creature's pussy, no <strong>Brood Roll</strong> is needed - it simply takes. Your seed spreads any womb wide and quickens it as if you were a mate of its own kind.</p>`),
    feat("cock-fertile", "Cock (Fertile)",
      `<p>A <strong>Cock</strong> that takes easily. When you climax inside a creature's pussy, the <strong>Brood Roll</strong> is made with advantage.</p>`),
    feat("cock-ovidepositor", "Cock (Ovidepositor)",
      `<p>A <strong>Cock</strong> that lays rather than breeds, replacing a normal <strong>Brood Roll</strong>. When you fill a creature's pussy to bursting (${cum("Cumflation")}), the GM makes the Brood Roll as an egg-laying. On a success the creature is clutched with <strong>2d4 eggs</strong>, exploding on each 4 - a 4 adds its value and rolls again until it is not a 4. The clutch quickens over about nine days, then hatches within a couple of days for a Large or smaller sire, far longer for huge or larger.</p>`),
    feat("cock-knot", "Cock (Knot)",
      `<p>A <strong>Cock</strong> that locks. While a creature is ${sub("Submitting")} to you it cannot break free - it automatically fails its <strong>Struggle Escape</strong>, your knot stretching it open and holding it in place. Forcing it loose takes a successful Strength or Instinct roll against your Difficulty; on a success the knot pops free and the creature gains <strong>2</strong> ${aro("Arousal")}. A creature of your size or smaller is dragged along whenever you move.</p>`),
    feat("cock-girthy", "Cock (Girthy)",
      `<p>A <strong>Cock</strong> thick enough to ache around. While a creature is ${sub("Submitting")} to you, every press marks <strong>1 extra</strong> ${aro("Arousal")} on it as the stretch wears it down.</p>`),
    feat("cock-flared", "Cock (Flared)",
      `<p>A <strong>Cock</strong> whose head flares wide, catching on the rim with every stroke. While a creature is ${sub("Submitting")} to you, every press marks <strong>1 extra</strong> ${aro("Arousal")} on it.</p>`),
    feat("cock-hemipenis", "Cock (Hemipenis)",
      `<p>Twin <strong>Cocks</strong> and a deeper reservoir of seed. You can fill both a creature's ass and pussy at once, driving ${cum("Cumflation")} into two holes in a single rut, and your larger store lets you keep going long past a single load.</p>`),
    feat("cock-slime", "Cock (Slime)",
      `<p>As many <strong>Cocks</strong> as the moment needs - you sprout or split them at will, with a near-bottomless reservoir of seed. You can drive ${cum("Cumflation")} into several of a single creature's holes at once and keep pumping well past one load.</p>`),
    feat("cock-electrifying", "Cock (Electrifying)",
      `<p>A <strong>Cock</strong> that crackles. While a creature is ${sub("Submitting")} to you it is <em>Vulnerable</em>, jolts running through it. When either of you climaxes, the surge overloads it - the next time the GM would spotlight it, it can't act and the spotlight passes.</p>`),
    feat("cock-pacifying", "Cock (Pacifying)",
      `<p>A <strong>Cock</strong> that drains the fight out. While a creature is ${sub("Submitting")} to you it is ${hor("Horny 2")} and cannot take hostile actions or attempt to break free, lost in the warmth of it.</p>`),
    feat("cock-paralyzing", "Cock (Paralyzing)",
      `<p>A <strong>Cock</strong> that locks the body up. While a creature is ${sub("Submitting")} to you it cannot act, held rigid and pliant. Each time it's spotlighted it may attempt an Instinct Reaction Roll against your Difficulty to throw off the effect; on a success it acts freely and is immune for the rest of the scene.</p>`),
    cons("birth-control", "Elixir of Birth Control",
      `<p>A bitter tonic that locks the womb. Drinking it applies the <strong>Birth Control</strong> condition (the GM sets it from the AFLR sheet's condition manager) - while it holds, any <strong>Brood Roll</strong> involving you automatically fails and you cannot be bred, no matter how much seed is spilled. Lasts the rest of the scene; in a longer game the GM may rule it lasts a full day.</p>`),
  ];

  const wasLocked = pack.locked;
  await pack.configure({ locked: false });
  let folder = pack.folders?.find(f => f.name === "Genitals");
  if (!folder) folder = await Folder.create({ name: "Genitals", type: "Item", color: "#7a3b6e", sorting: "a" }, { pack: pack.collection });

  const existing = new Set([...idx].map(e => e.flags?.[MID]?.aflrKey).filter(Boolean));
  let created = 0, skipped = 0, errors = [];
  for (const b of builds) {
    if (existing.has(b.flags[MID].aflrKey)) { skipped++; continue; }
    b.folder = folder.id;
    try { const d = await Item.create(b, { pack: pack.collection }); if (d) created++; }
    catch (e) { errors.push(b.name + ": " + (e.message || e)); }
  }
  if (wasLocked) await pack.configure({ locked: true });

  const msg = `AFLR genitals: created ${created}, skipped ${skipped}, pack size ${(await pack.getIndex()).size}` + (errors.length ? ` | ERRORS: ${errors.join("; ")}` : "");
  console.log(msg);
  ui.notifications?.info(msg);
})();
