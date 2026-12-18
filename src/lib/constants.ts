// Values shared by server and client bundles. Nothing environment-dependent
// lives here, so importing it into a client component pulls in no server code.

export const SESSION_COOKIE = "st_session";

/** In demo mode each browser window announces who it is with this header. */
export const GOOGLE_STATE_COOKIE = "scoretrack_google_state";

export const DEMO_USER_HEADER = "x-scoretrack-demo-user";

export const MAX_PHOTOS_PER_ENTRY = 8;
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
