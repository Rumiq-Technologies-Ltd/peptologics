"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

import {
  DEFAULT_ACK_VERSION,
  DEFAULT_MINIMUM_AGE,
  DEFAULT_REMINDER_DAYS,
} from "@/features/settings/constants/defaults";

/**
 * The compliance values the gate and the forms use (Settings, D50): the minimum age, how many days
 * an answer is remembered, and the acknowledgement version. Provided once by the server-rendered
 * document, so client components never import server settings. Outside a provider (tests) the
 * built-in defaults apply.
 */
export interface ComplianceConfig {
  minimumAge: number;
  reminderDays: number;
  /** Stored with the visitor's answer. Raising it makes every visitor confirm again. */
  ackVersion: number;
}

export const DEFAULT_COMPLIANCE_CONFIG: ComplianceConfig = {
  minimumAge: DEFAULT_MINIMUM_AGE,
  reminderDays: DEFAULT_REMINDER_DAYS,
  ackVersion: DEFAULT_ACK_VERSION,
};

const ComplianceConfigContext = createContext<ComplianceConfig>(DEFAULT_COMPLIANCE_CONFIG);

export function ComplianceConfigProvider({
  minimumAge,
  reminderDays,
  ackVersion,
  children,
}: ComplianceConfig & { children: ReactNode }) {
  const value = useMemo(
    () => ({ minimumAge, reminderDays, ackVersion }),
    [minimumAge, reminderDays, ackVersion],
  );
  return <ComplianceConfigContext value={value}>{children}</ComplianceConfigContext>;
}

export function useComplianceConfig(): ComplianceConfig {
  return useContext(ComplianceConfigContext);
}
