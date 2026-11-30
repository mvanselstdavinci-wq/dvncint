// Uploaded photos live outside public/ so they are served the same way in dev and production.
export const PHOTO_DIR = ".data/uploads";
export const PHOTO_FILE_PATTERN = /^[0-9a-f-]{36}-\d+\.(jpg|png|webp)$/;
