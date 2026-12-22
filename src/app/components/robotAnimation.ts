// The face canvas draws its own portal (see drawPortal), 14
// frames each way. Leaving must finish before the robot changes perch.
export type PixelPortal = 'leaving' | 'arriving';
export const PIXEL_PORTAL_MS = 14 * 35;
