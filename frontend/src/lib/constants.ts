export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_MESSAGE_LENGTH = 4000;
export const MESSAGES_PAGE_SIZE = 30;
export const TYPING_IDLE_MS = 2000;
export const TYPING_THROTTLE_MS = 2500;
/** Remote typing indicators expire if no update arrives (lost "stop" event). */
export const TYPING_EXPIRE_MS = 6000;
export const ACCEPTED_UPLOADS = 'image/*,application/pdf,text/plain,.txt,.md,.csv,application/zip,.zip';
