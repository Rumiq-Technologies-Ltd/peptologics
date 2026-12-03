import { redirect } from "next/navigation";

/** General lives at `/admin/settings`; this address is only an alias, so no second page exists. */
export default function SettingsGeneralRedirect(): never {
  redirect("/admin/settings");
}
