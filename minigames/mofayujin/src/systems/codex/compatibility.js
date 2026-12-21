// @ts-check
/** Historical ID/illustration aliases only: never a second content/effect table.
 * These bounded aliases also support counting old affix/relic saves before a
 * catalog has loaded. New entries always come from the caller's actual tables.
 * Illustrations are reused from asset_manifest; their old art notes are not rules.
 */
export const LEGACY_ASSETS = Object.freeze({
  affix: Object.freeze({
    iron_wall: 'affix_01', gale: 'affix_02', overgrowth: 'affix_06',
    corrosion: 'affix_03', void_harvest: 'affix_09', scavenger: 'affix_11',
    greed: 'affix_12', mirror: 'affix_05', reflux: 'affix_07',
    void_bite: 'affix_10', long_night: 'affix_08', tide: 'affix_04',
    plated_skin: 'affix_013', swift_pack: 'affix_014', hefty_hide: 'affix_015',
    brittle_shell: 'affix_016',
  }),
  relic: Object.freeze({
    sharpened_arrow: 'relic_07', brisk_string: 'relic_08', twin_arrow: 'relic_01',
    breach_shard: 'relic_02', focused_hourglass: 'relic_11', blast_compass: 'relic_09',
    blood_rivet: 'relic_17', ember_crown: 'relic_10', swift_hands: 'relic_03',
    fertile_pouch: 'relic_13', extra_collector: 'relic_14', overcap_seal: 'relic_04',
    lucky_sieve: 'relic_24', rare_lens: 'relic_24', deep_vein: 'relic_16',
    long_clock: 'relic_03', pocket_fold: 'relic_05', heart_shard: 'relic_06',
    safety_knot: 'relic_20', repair_sigil: 'relic_17', salvage_magnet: 'relic_23',
    balanced_brace: 'relic_17', citadel_core: 'relic_06', phoenix_ember: 'relic_21',
    iron_fletching: 'relic_025', twin_mech: 'relic_026', rivet_pouch: 'relic_027',
    dew_siphon: 'relic_028', antler_rake: 'relic_029', heavy_crate: 'relic_030',
    iron_ward: 'relic_031', beacon_wire: 'relic_032',
  }),
});

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
/** No catalog: recognize only the shipped legacy affix/relic IDs, never arbitrary
 * strings, enemy IDs or a prefix that merely looks plausible.
 * @param {unknown} value @returns {string|null} */
export function legacyCodexKey(value) {
  if (typeof value !== 'string') return null;
  for (const category of ['affix', 'relic']) {
    const id = value.startsWith(`${category}:`) ? value.slice(category.length + 1) : value;
    if (own(LEGACY_ASSETS[category], id)) return `${category}:${id}`;
  }
  return null;
}
