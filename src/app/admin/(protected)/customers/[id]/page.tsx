import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { CustomerNotes } from "@/features/admin/customers/components/CustomerNotes";
import {
  CustomerDangerZone,
  CustomerHeaderMenu,
} from "@/features/admin/customers/components/CustomerOwnerTools";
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
import { AdminPage } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";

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
    <AdminPage width="list">
      <PageHeader
        title={customer.name}
        back={{ label: "All customers", href: "/admin/customers" }}
        description={
          <>
            Customer since <LocalTime value={customer.firstInquiryAt} />
          </>
        }
        actions={session.role === "owner" ? <CustomerHeaderMenu customerId={customer.id} /> : null}
      />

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
        </div>
      </div>

      {session.role === "owner" ? (
        <div className="mt-8">
          <CustomerDangerZone
            customerId={customer.id}
            customerName={customer.name}
            customerEmail={customer.email}
            orderCount={orders.length}
          />
        </div>
      ) : null}
    </AdminPage>
  );
}
