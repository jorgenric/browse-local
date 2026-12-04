// The daily admin log export (decision 0036): new entries and the latest hash go to the home organization's own
// storage bucket, outside the instance, so the log's history can't be quietly rewritten. Entries are written as JSON
// lines, one file per export; log/latest.json records how far the export has got.
import { adminLog, type Db } from '@browse-local/db';
import { AwsClient } from 'aws4fetch';
import { asc, gt } from 'drizzle-orm';

export interface ExportTarget {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
}

export function exportTarget(env: NodeJS.ProcessEnv = process.env): ExportTarget | null {
  const {
    LOG_EXPORT_ENDPOINT: endpoint,
    LOG_EXPORT_BUCKET: bucket,
    LOG_EXPORT_ACCESS_KEY_ID: id,
    LOG_EXPORT_SECRET_ACCESS_KEY: secret,
  } = env;
  return endpoint && bucket && id && secret
    ? {
        endpoint: endpoint.replace(/\/$/, ''),
        bucket,
        accessKeyId: id,
        secretAccessKey: secret,
        region: env.LOG_EXPORT_REGION || 'auto',
      }
    : null;
}

export async function exportLog(db: Db, target: ExportTarget, fetchImpl?: typeof fetch): Promise<string> {
  const client = new AwsClient({
    accessKeyId: target.accessKeyId,
    secretAccessKey: target.secretAccessKey,
    service: 's3',
    region: target.region,
  });
  const call = (key: string, init?: RequestInit) =>
    fetchImpl
      ? fetchImpl(new Request(`${target.endpoint}/${target.bucket}/${key}`, init))
      : client.fetch(`${target.endpoint}/${target.bucket}/${key}`, init);
  const latestRes = await call('log/latest.json');
  const latest = latestRes.ok ? ((await latestRes.json()) as { seq: number; hash: string }) : { seq: 0, hash: '' };
  const rows = await db.select().from(adminLog).where(gt(adminLog.seq, latest.seq)).orderBy(asc(adminLog.seq));
  if (!rows.length) return `export-log: nothing new after #${latest.seq}`;
  const first = rows[0]!.seq;
  const last = rows.at(-1)!;
  const body = rows.map((r) => JSON.stringify({ ...r, at: r.at.toISOString() })).join('\n') + '\n';
  const put = await call(`log/${String(first).padStart(9, '0')}-${String(last.seq).padStart(9, '0')}.jsonl`, {
    method: 'PUT',
    body,
    headers: { 'content-type': 'application/x-ndjson' },
  });
  if (!put.ok) throw new Error(`export-log: upload failed (${put.status})`);
  const done = await call('log/latest.json', {
    method: 'PUT',
    body: JSON.stringify({ seq: last.seq, hash: last.hash, at: new Date().toISOString() }),
    headers: { 'content-type': 'application/json' },
  });
  if (!done.ok) throw new Error(`export-log: couldn't record progress (${done.status})`);
  return `export-log: entries #${first}–#${last.seq}, latest hash ${last.hash.slice(0, 12)}…`;
}
