import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export default function ContentNotFound() {
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-ink-950 text-2xl font-bold">Section not found</h1>
      <p className="text-ink-700 mt-3">There is no editable section at that address.</p>
      <Link href="/admin/content" className={buttonVariants({ className: "mt-6" })}>
        Back to content
      </Link>
    </div>
  );
}
