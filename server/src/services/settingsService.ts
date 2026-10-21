import {
  DEFAULT_SYSTEM_SETTINGS,
  SystemConfig,
} from '../models/SystemConfig.js';

export type SystemSettings = typeof DEFAULT_SYSTEM_SETTINGS;

export async function getSystemSettings(): Promise<SystemSettings> {
  const doc = await SystemConfig.findOne({ key: 'transport' });
  if (!doc) return { ...DEFAULT_SYSTEM_SETTINGS };
  return { ...DEFAULT_SYSTEM_SETTINGS, ...(doc.value as Partial<SystemSettings>) };
}

export async function updateSystemSettings(
  patch: Partial<SystemSettings>,
): Promise<SystemSettings> {
  const current = await getSystemSettings();
  const next = { ...current, ...patch };
  await SystemConfig.findOneAndUpdate(
    { key: 'transport' },
    { key: 'transport', value: next },
    { upsert: true, new: true },
  );
  return next;
}
