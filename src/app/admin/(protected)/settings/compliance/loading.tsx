import {
  SkeletonForm,
  SkeletonPageHeader,
  SettingsLoading,
} from "@/features/admin/components/AdminSkeleton";

/** Settings › Compliance: the minimum age and the reminder. */
export default function SettingsComplianceLoading() {
  return (
    <SettingsLoading label="Loading compliance settings">
      <SkeletonPageHeader />
      <SkeletonForm sections={1} fields={2} />
    </SettingsLoading>
  );
}
