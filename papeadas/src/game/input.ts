export const input = {
  stickX: 0,
  stickY: 0,
  lookDx: 0,
  lookDy: 0,
  sprintHeld: false,
  interact: false,
  flashToggle: false,
  crouchToggle: false,
};

export const commands = {
  startIntro: false,
  skipIntro: false,
  restartCheckpoint: false,
  restartChapter: false,
  toMenu: false,
};

export const keys = new Set<string>();
export let forcedKeys: Set<string> | null = null;

export function setForcedKeys(codes: string[]) {
  forcedKeys = codes.length === 0 ? null : new Set(codes);
}

export function keyDown(code: string) {
  if (forcedKeys) return forcedKeys.has(code);
  return keys.has(code);
}
