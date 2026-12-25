import { pool } from "../db/pool.js";

export type SiteNotice = { enabled: boolean; uz: string; ru: string; en: string };

export async function readSiteNotice(): Promise<SiteNotice> {
  const result = await pool.query<SiteNotice>("SELECT enabled, uz, ru, en FROM site_notice");
  return result.rows[0] ?? { enabled: false, uz: "", ru: "", en: "" };
}

export async function saveSiteNotice(notice: SiteNotice): Promise<void> {
  await pool.query(
    `INSERT INTO site_notice (enabled, uz, ru, en) VALUES ($1, $2, $3, $4)
     ON CONFLICT (id) DO UPDATE SET enabled = $1, uz = $2, ru = $3, en = $4, updated_at = NOW()`,
    [notice.enabled, notice.uz, notice.ru, notice.en],
  );
}
