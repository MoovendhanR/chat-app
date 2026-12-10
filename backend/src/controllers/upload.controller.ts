import type { Request, Response } from 'express';
import multer from 'multer';
import { ALLOWED_MIME_TYPES, getStorage, MAX_UPLOAD_BYTES } from '../lib/storage.js';
import type { Attachment } from '../types/api.js';
import { HttpError } from '../utils/HttpError.js';

/** Multipart parser for a single `file` field, kept in memory (≤ 10 MB). */
export const uploadSingleFile = multer({
  storage: multer.memoryStorage(),
  // Browsers send UTF-8 file names without declaring a charset.
  defParamCharset: 'utf8',
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (file.mimetype in ALLOWED_MIME_TYPES) callback(null, true);
    else callback(HttpError.badRequest(`File type ${file.mimetype} is not allowed`, 'UNSUPPORTED_FILE_TYPE'));
  },
}).single('file');

/** Display name only: strip any path and control characters. */
function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const cleaned = base.replace(/\p{Cc}/gu, '').trim().slice(0, 200);
  return cleaned || 'file';
}

export async function upload(req: Request, res: Response) {
  const file = req.file;
  if (!file) throw HttpError.badRequest('A file is required in the "file" field', 'VALIDATION_ERROR');

  const url = await getStorage().save(file.buffer, file.mimetype);
  const attachment: Attachment = {
    url,
    name: cleanFileName(file.originalname),
    mimeType: file.mimetype,
    size: file.size,
  };
  res.status(201).json(attachment);
}
