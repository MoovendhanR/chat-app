import type { S3Client } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env, s3Enabled } from '../config/env.js';

/** backend/uploads — resolves the same from src/lib (tsx) and dist/lib (node). */
export const UPLOAD_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../uploads');

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** MIME type → file extension. Anything not listed is rejected. */
export const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/csv': '.csv',
  'text/markdown': '.md',
  'application/zip': '.zip',
  'application/x-zip-compressed': '.zip',
};

export const isInlineSafe = (mimeType: string) => mimeType.startsWith('image/');

export interface FileStorage {
  /** Stores the file under a random name and returns its public URL. */
  save(buffer: Buffer, mimeType: string): Promise<string>;
}

function randomKey(mimeType: string): string {
  return `${randomUUID()}${ALLOWED_MIME_TYPES[mimeType] ?? ''}`;
}

class LocalStorage implements FileStorage {
  async save(buffer: Buffer, mimeType: string): Promise<string> {
    const key = randomKey(mimeType);
    await mkdir(UPLOAD_DIR, { recursive: true });
    await writeFile(path.join(UPLOAD_DIR, key), buffer);
    return `/uploads/${key}`;
  }
}

class S3Storage implements FileStorage {
  private client: S3Client | null = null;

  constructor(
    private readonly bucket: string,
    private readonly region: string,
    private readonly accessKeyId: string,
    private readonly secretAccessKey: string,
  ) {}

  async save(buffer: Buffer, mimeType: string): Promise<string> {
    // The AWS SDK is large; load it only when S3 is actually used.
    const { PutObjectCommand, S3Client } = await import('@aws-sdk/client-s3');
    this.client ??= new S3Client({
      region: this.region,
      credentials: { accessKeyId: this.accessKeyId, secretAccessKey: this.secretAccessKey },
    });

    const key = `uploads/${randomKey(mimeType)}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
        // Non-images download instead of rendering in the browser.
        ContentDisposition: isInlineSafe(mimeType) ? 'inline' : 'attachment',
      }),
    );
    return `https://${this.bucket}.s3.${this.region}.amazonaws.com/${key}`;
  }
}

let storage: FileStorage | null = null;

export function getStorage(): FileStorage {
  if (!storage) {
    storage = s3Enabled
      ? new S3Storage(env.S3_BUCKET!, env.AWS_REGION!, env.AWS_ACCESS_KEY_ID!, env.AWS_SECRET_ACCESS_KEY!)
      : new LocalStorage();
  }
  return storage;
}
