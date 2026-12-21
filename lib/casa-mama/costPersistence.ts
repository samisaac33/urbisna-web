import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import {
  AI_BUDGET_PATH,
  AI_LEDGER_PATH,
  refreshPathConstants,
} from '@/lib/casa-mama/paths';

const BUCKET = 'casa-mama-runtime';

function adminStorage() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

async function downloadIfMissing(localPath: string, objectKey: string) {
  const sb = adminStorage();
  if (!sb || fs.existsSync(localPath)) return;
  const { data, error } = await sb.storage.from(BUCKET).download(objectKey);
  if (error || !data) return;
  const buf = Buffer.from(await data.arrayBuffer());
  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  fs.writeFileSync(localPath, buf);
}

async function upload(localPath: string, objectKey: string) {
  const sb = adminStorage();
  if (!sb || !fs.existsSync(localPath)) return;
  const body = fs.readFileSync(localPath);
  await sb.storage.from(BUCKET).upload(objectKey, body, {
    upsert: true,
    contentType: 'application/json',
  });
}

/** Trae ledger/tope desde Supabase Storage al FS escribible (serverless). */
export async function hydrateCostStateFromRemote(): Promise<void> {
  refreshPathConstants();
  await downloadIfMissing(AI_LEDGER_PATH, 'ai_cost_ledger.json');
  await downloadIfMissing(AI_BUDGET_PATH, 'ai_budget.json');
}

export async function persistCostStateToRemote(): Promise<void> {
  refreshPathConstants();
  await upload(AI_LEDGER_PATH, 'ai_cost_ledger.json');
  await upload(AI_BUDGET_PATH, 'ai_budget.json');
}