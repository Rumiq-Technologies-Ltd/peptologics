import { LegalProse } from "@/components/layout/LegalProse";

/**
 * Shared prose container for the policy pages.
 *
 * A route group, so it adds no URL segment: the pages stay at /terms, /privacy and so on. Its only
 * job is a readable measure and consistent typography, which is what stops four separate legal
 * pages each inventing their own layout. The styles live in `LegalProse`, which the admin's
 * Content preview shares.
 */
/*
 * `children` is typed directly rather than with `LayoutProps<...>`. Next only generates route
 * types for real URL paths, and a route group adds no segment, so there is no `"/(legal)"` key
 * to reference.
 */
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return <LegalProse>{children}</LegalProse>;
}
