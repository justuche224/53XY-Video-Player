export function shouldAutoLoadSibling(
  embeddedActive: boolean,
  hasFolder: boolean,
  suppress: boolean,
): boolean {
  return !embeddedActive && hasFolder && !suppress;
}
