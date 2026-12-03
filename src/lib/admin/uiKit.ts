/** The UI kit review page exists everywhere except production (D51). */
export function uiKitEnabled(appEnv: string | undefined): boolean {
  return appEnv !== "production";
}
