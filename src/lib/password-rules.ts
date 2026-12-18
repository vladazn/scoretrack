/**
 * Shared between the form and the API. Kept apart from passwords.ts so the
 * client can quote the rule without pulling node:crypto into the bundle.
 */
export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 200;
