import "server-only";

import { hashCustomerIdentity } from "@/features/customers/services/customerIdentity";

import { createDynamoCustomerAdminRepository } from "./customerAdmin.repository.dynamodb";
import { createCustomerAdminService, type CustomerAdminService } from "./customerAdmin.service";

let service: CustomerAdminService | undefined;

/** Wires the admin customer service once per server instance. */
export function getCustomerAdmin(): CustomerAdminService {
  service ??= createCustomerAdminService({
    repository: createDynamoCustomerAdminRepository(),
    keyOf: hashCustomerIdentity,
  });
  return service;
}
