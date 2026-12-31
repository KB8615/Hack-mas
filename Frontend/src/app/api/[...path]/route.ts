/** Every /api address is answered by the backend next door. */
import { handle } from '@make-a-wish/backend';

export const runtime = 'nodejs';
export const maxDuration = 60; // a slow send can take 40 seconds
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
