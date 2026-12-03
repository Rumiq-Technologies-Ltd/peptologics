import { settingsHrefOf } from "@/features/admin/settings/constants/settingsNav";

/** A path segment we are willing to put into a link: letters, digits, dash, underscore, dot. */
const SAFE_SEGMENT = /^[A-Za-z0-9._-]{1,128}$/;

/**
 * The admin page for what an audit entry touched, or null when there is none (a staff change, an
 * upload key, a removed item). Never builds a link from a value that is not a plain segment.
 */
export function activityHref(action: string, target: string | null): string | null {
  if (!target) return null;

  // A whole-order save touches the catalog, not one product: it links to the list.
  if (action === "product_reordered" && target === "catalog") return "/admin/products";

  if (/^product_(created|updated|archived|restored|reordered)$/.test(action)) {
    return SAFE_SEGMENT.test(target) ? `/admin/products/${encodeURIComponent(target)}` : null;
  }

  if (action.startsWith("discount_")) {
    return SAFE_SEGMENT.test(target) ? `/admin/discounts/${encodeURIComponent(target)}` : null;
  }

  // An erased customer has no page any more.
  if (action.startsWith("customer_") && action !== "customer_erased") {
    return SAFE_SEGMENT.test(target) ? `/admin/customers/${encodeURIComponent(target)}` : null;
  }

  if (action.startsWith("order_")) {
    return SAFE_SEGMENT.test(target) ? `/admin/orders/${encodeURIComponent(target)}` : null;
  }

  // Each settings group has its own page; the target is the group.
  if (action.startsWith("settings_")) return settingsHrefOf(target);

  if (/^content_(saved|restored)$/.test(action)) {
    const [page, section, ...rest] = target.split("/");
    return page &&
      section &&
      rest.length === 0 &&
      SAFE_SEGMENT.test(page) &&
      SAFE_SEGMENT.test(section)
      ? `/admin/content/${page}/${section}`
      : null;
  }

  if (action.startsWith("coa_report_") || action === "coa_previous_set") {
    const [productId] = target.split("#");
    return productId && SAFE_SEGMENT.test(productId)
      ? `/admin/lab-reports/${encodeURIComponent(productId)}`
      : null;
  }

  return null;
}
