import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export default function CustomerNotFound() {
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-ink-950 text-2xl font-bold">Customer not found</h1>
      <p className="text-ink-700 mt-3">
        There is no customer with that address. They may have been erased, or the link may be wrong.
      </p>
      <Link href="/admin/customers" className={buttonVariants({ className: "mt-6" })}>
        Back to customers
      </Link>
    </div>
  );
}
