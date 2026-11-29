// Version of what the 3D scene draws, for the 2D avatar images made from it (avatarSnapshots.ts). Must equal THUMB_VERSION in
// backend/src/lib/avatarThumbnails.ts: the server only accepts images from this scene version, so a browser still running an
// older bundle cannot store an image of the old scene under the new version. Bump BOTH when the scene's look changes
// (2 = Roblox classic cylinder head, 3 = hair fit that leaves no bare patches on the sides and top of the head, 4 = under-hair cap,
// 5 = body types: Roblox body-part bundles drawn in place of the default blocky body,
// 6 = new default skin tone (light) and the Nougat tone).
// Kept in its own file so AvatarThumbnailSync can read it without loading three.js.
export const AVATAR_SCENE_VERSION = 6;
