/** The DOM id for a form path such as `steps.0.title`. */
export function fieldId(path: string): string {
  return `content-${path.replace(/\./g, "-")}`;
}
