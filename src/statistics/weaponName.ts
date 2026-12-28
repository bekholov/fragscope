const weaponNames: Record<string, string> = {
  ak47: "AK-47", awp: "AWP", aug: "AUG", bizon: "PP-Bizon", cz75a: "CZ75-Auto",
  deagle: "Desert Eagle", elite: "Dual Berettas", famas: "FAMAS",
  fiveseven: "Five-SeveN", g3sg1: "G3SG1", galilar: "Galil AR", glock: "Glock-18",
  hegrenade: "HE", hkp2000: "P2000", incgrenade: "Molotov", inferno: "Molotov", m249: "M249",
  m4a1: "M4A4", m4a1_silencer: "M4A1-S", mac10: "MAC-10", mag7: "MAG-7",
  molotov: "Molotov", mp5sd: "MP5-SD", mp7: "MP7", mp9: "MP9", negev: "Negev",
  nova: "Nova", p250: "P250", p90: "P90", revolver: "R8 Revolver",
  sawedoff: "Sawed-Off", scar20: "SCAR-20", sg556: "SG 553", ssg08: "SSG 08",
  taser: "Zeus x27", tec9: "Tec-9", ump45: "UMP-45", usp_silencer: "USP-S",
  xm1014: "XM1014",
};

export function formatWeaponName(weapon: string | null): string {
  const key = (weapon ?? "").toLowerCase().replace(/^weapon_/, "");
  if (/knife|bayonet/.test(key)) return "Knife";
  return weaponNames[key] ?? weapon ?? "";
}
