import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { z } from "zod";

import { CustomerNotes } from "@/features/admin/customers/components/CustomerNotes";
import { CustomerOwnerTools } from "@/features/admin/customers/components/CustomerOwnerTools";
import { CustomerTags } from "@/features/admin/customers/components/CustomerTags";
import {
  CustomerDetailsCard,
  CustomerOrdersCard,
  CustomerTotalsCard,
} from "@/features/admin/customers/components/CustomerCards";
import { getCustomerAdmin } from "@/features/admin/customers/services/container.server";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import { recordAudit } from "@/features/admin/services/audit.service";
import { requestId, requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Customer" };

const idSchema = z.uuid();

export default async function AdminCustomerPage(props: PageProps<"/admin/customers/[id]">) {
  const session = await requireAdmin({ role: "editor" });

  const { id } = await props.params;
  if (!idSchema.safeParse(id).success) notFound();

  const detail = await getCustomerAdmin().getDetail(id);
  if (!detail) notFound();

  // This page shows personal data, so each visit is logged: who, and which customer (by id).
  await recordAudit({
    actorEmail: session.email,
    actorRole: session.role,
    action: "customer_viewed",
    target: id,
    requestId: await requestId(),
  });

  const { customer, orders } = detail;
  // A new lock version remounts the editors, so they always start from what is saved.
  const lockKey = `${customer.id}-${customer.version}`;

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href="/admin/customers"
        className="text-ink-700 inline-flex items-center gap-1 text-sm underline-offset-4 hover:underline"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" /> All customers
      </Link>

      <h1 className="text-ink-950 mt-3 text-2xl font-bold">{customer.name}</h1>
      <p className="text-ink-700 mt-1 text-sm">
        Customer since <LocalTime value={customer.firstInquiryAt} />
      </p>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <CustomerDetailsCard customer={customer} />
          <CustomerOrdersCard orders={orders} />
        </div>
        <div className="space-y-6">
          <CustomerTotalsCard customer={customer} />
          <CustomerTags
            key={`tags-${lockKey}`}
            customerId={customer.id}
            version={customer.version}
            tags={customer.tags}
          />
          <CustomerNotes
            key={`notes-${lockKey}`}
            customerId={customer.id}
            version={customer.version}
            notes={customer.notes}
          />
          {session.role === "owner" ? (
            <CustomerOwnerTools
              customerId={customer.id}
              customerName={customer.name}
              customerEmail={customer.email}
              orderCount={orders.length}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
