// Object storage for photos (decision 0033): an S3-compatible bucket (Cloudflare R2 by default, any S3 service works),
// or a folder on disk for development, tests and small self-hosted instances. Keys are written once and never changed.
import { settingsEnv } from '@browse-local/db';
import { AwsClient } from 'aws4fetch';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

export interface Storage {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  remove(key: string): Promise<void>;
}

const safeKey = (key: string) => {
  if (!/^[a-z0-9/_.-]+$/i.test(key) || key.includes('..')) throw new Error(`bad storage key: ${key}`);
  return key;
};

function diskStorage(root: string): Storage {
  const path = (key: string) => join(root, safeKey(key));
  return {
    async put(key, body) {
      await mkdir(dirname(path(key)), { recursive: true });
      await writeFile(path(key), body);
    },
    async get(key) {
      try {
        return new Uint8Array(await readFile(path(key)));
      } catch {
        return null;
      }
    },
    async remove(key) {
      await rm(path(key), { force: true });
    },
  };
}

export function s3Storage(env: NodeJS.ProcessEnv): Storage {
  const client = new AwsClient({
    accessKeyId: env.S3_ACCESS_KEY_ID ?? '',
    secretAccessKey: env.S3_SECRET_ACCESS_KEY ?? '',
    service: 's3',
    region: env.S3_REGION || 'auto',
  });
  const url = (key: string) => `${env.S3_ENDPOINT!.replace(/\/$/, '')}/${env.S3_BUCKET}/${safeKey(key)}`;
  return {
    async put(key, body, contentType) {
      const res = await client.fetch(url(key), {
        method: 'PUT',
        body: body.slice(),
        headers: { 'content-type': contentType },
      });
      if (!res.ok) throw new Error(`storage put failed: ${res.status}`);
    },
    async get(key) {
      const res = await client.fetch(url(key));
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`storage get failed: ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    },
    async remove(key) {
      const res = await client.fetch(url(key), { method: 'DELETE' });
      if (!res.ok && res.status !== 404) throw new Error(`storage delete failed: ${res.status}`);
    },
  };
}

// Rebuilt when the bucket settings change on the admin settings page.
let storage: { sig: string; store: Storage } | undefined;
export function getStorage(): Storage {
  const env = settingsEnv();
  const sig = [env.S3_ENDPOINT, env.S3_BUCKET, env.S3_ACCESS_KEY_ID, env.S3_SECRET_ACCESS_KEY, env.S3_REGION].join(
    '\n',
  );
  if (storage?.sig !== sig)
    storage = {
      sig,
      store:
        env.S3_ENDPOINT && env.S3_BUCKET
          ? s3Storage(env)
          : diskStorage(resolve(process.env.STORAGE_DIR || 'data/storage')),
    };
  return storage.store;
}
