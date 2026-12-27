/**
 * Shared event name for opening "curious mode" (the bright, interactive
 * snake panel). The quiet hint under the name and a desktop click on the
 * name both dispatch it; the snake board listens.
 */
export const CURIOUS_MODE_EVENT = "varish-snake-curious";

export function requestCuriousMode(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CURIOUS_MODE_EVENT));
  }
}