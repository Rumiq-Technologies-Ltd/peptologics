import {
  SkeletonForm,
  SkeletonPageHeader,
  SettingsLoading,
} from "@/features/admin/components/AdminSkeleton";

/** Settings › General. The Settings menu is part of the layout, so it stays. */
export default function SettingsGeneralLoading() {
  return (
    <SettingsLoading label="Loading settings">
      <SkeletonPageHeader />
      <SkeletonForm sections={1} fields={4} />
    </SettingsLoading>
  );
}
