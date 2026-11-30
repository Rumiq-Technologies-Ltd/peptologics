import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export default function ProductLabReportsNotFound() {
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-ink-950 text-2xl font-bold">Product not found</h1>
      <p className="text-ink-700 mt-3">
        There is no product with that address. Find it in the list of lab reports.
      </p>
      <Link href="/admin/lab-reports" className={buttonVariants({ className: "mt-6" })}>
        Back to lab reports
      </Link>
    </div>
  );
}
