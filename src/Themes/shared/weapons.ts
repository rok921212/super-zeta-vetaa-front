// PUBG Mobile weapon item ids → display names, and "most used weapon".
//
// Ids are the ones the game's feeds use (killfeed ItemID, playerweapondetailinfo
// WeaponId). The table is the community-known PUBG Mobile list; an id that is
// not in it shows nothing rather than a wrong name. Add ids here as they
// turn up in real logs.
import type { PlayerWeaponDetailEntry, WeaponResultEntry } from './hooks/Weapondetailstats ';

export const WEAPON_NAMES: Record<string, string> = {
  // assault rifles
  '101001': 'AKM', '101002': 'M16A4', '101003': 'SCAR-L', '101004': 'M416', '101005': 'GROZA',
  '101006': 'AUG', '101007': 'QBZ', '101008': 'M762', '101009': 'MK47', '101010': 'G36C',
  '101011': 'AC-VAL', '101012': 'HONEY BADGER', '101013': 'FAMAS', '101100': 'ACE32',
  // SMGs
  '102001': 'UZI', '102002': 'UMP45', '102003': 'VECTOR', '102004': 'TOMMY GUN', '102005': 'BIZON',
  '102007': 'MP5K', '102105': 'P90',
  // snipers / DMRs
  '103001': 'KAR98K', '103002': 'M24', '103003': 'AWM', '103004': 'SKS', '103005': 'VSS',
  '103006': 'MINI14', '103007': 'MK14', '103008': 'WIN94', '103009': 'SLR', '103010': 'QBU',
  '103011': 'MOSIN', '103012': 'AMR', '103013': 'M417', '103014': 'MK20-H', '103015': 'M1',
  // shotguns
  '104001': 'S686', '104002': 'S1897', '104003': 'S12K', '104004': 'DBS', '104100': 'M1014', '104101': 'NS2000',
  // LMGs
  '105001': 'M249', '105002': 'DP-28', '105010': 'MG3',
  // pistols
  '106001': 'P92', '106002': 'P1911', '106003': 'R1895', '106004': 'P18C', '106005': 'R45',
  '106006': 'SAWED-OFF', '106008': 'SKORPION', '106010': 'DEAGLE',
  // other
  '107001': 'CROSSBOW', '108001': 'MACHETE', '108002': 'CROWBAR', '108003': 'SICKLE', '108004': 'PAN',
  '602001': 'STUN', '602002': 'SMOKE', '602003': 'MOLOTOV', '602004': 'FRAG',
};

/** Display name of a weapon id, or '' when unknown. */
export const weaponName = (id: unknown): string => WEAPON_NAMES[String(id ?? '').trim()] ?? '';

const num = (v: unknown) => Number(v) || 0;

/**
 * The weapon a player used most: longest use time, then kills, then damage.
 * `uid` matches PlayerID. '' when the feed has nothing for this player.
 */
export function mostUsedWeapon(details: PlayerWeaponDetailEntry[] | null | undefined, uid: unknown): string {
  const id = String(uid ?? '');
  if (!id || !details?.length) return '';
  const byWeapon = new Map<string, { use: number; kills: number; dmg: number }>();
  for (const entry of details) {
    if (String(entry?.PlayerID ?? '') !== id) continue;
    for (const w of (entry.WeaponResult || []) as WeaponResultEntry[]) {
      const key = String(w?.WeaponId ?? '');
      if (!key || !weaponName(key) || key.startsWith('602')) continue; // throwables are not "the weapon"
      const cur = byWeapon.get(key) ?? { use: 0, kills: 0, dmg: 0 };
      cur.use += num(w.TotalUseTime);
      cur.kills += num(w.KillCount);
      cur.dmg += num(w.TotalDamage);
      byWeapon.set(key, cur);
    }
  }
  let best = '';
  let b = { use: -1, kills: -1, dmg: -1 };
  byWeapon.forEach((v, k) => {
    if (v.use > b.use || (v.use === b.use && (v.kills > b.kills || (v.kills === b.kills && v.dmg > b.dmg)))) { best = k; b = v; }
  });
  return weaponName(best);
}
