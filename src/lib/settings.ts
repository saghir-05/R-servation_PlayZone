import { db } from "@/lib/db";
import { env } from "@/lib/env";

export const SETTING_KEYS = {
  commissionRate: "platform.commission_rate",
  currency: "platform.currency",
  holdMinutes: "booking.hold_minutes",
  maxAdvanceDays: "booking.max_advance_days",
  platformName: "platform.name",
  supportEmail: "platform.support_email",
} as const;

export const SETTING_DEFAULTS: Record<string, string> = {
  [SETTING_KEYS.commissionRate]: "5",
  [SETTING_KEYS.currency]: env.defaultCurrency,
  [SETTING_KEYS.holdMinutes]: "15",
  [SETTING_KEYS.maxAdvanceDays]: "60",
  [SETTING_KEYS.platformName]: "PlayZone",
  [SETTING_KEYS.supportEmail]: "contact@playzone.ma",
};

export async function getSettings(): Promise<Record<string, string>> {
  try {
    const rows = await db.setting.findMany();
    const map = { ...SETTING_DEFAULTS };
    for (const row of rows) map[row.key] = row.value;
    return map;
  } catch {
    return { ...SETTING_DEFAULTS };
  }
}

export async function getSetting(key: string): Promise<string> {
  const settings = await getSettings();
  return settings[key] ?? SETTING_DEFAULTS[key] ?? "";
}

export async function getNumericSetting(key: string, fallback: number): Promise<number> {
  const raw = await getSetting(key);
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db.setting.upsert({
    where: { key },
    update: { value },
    create: { key, value },
  });
}
