import { toast } from "sonner";

/** How long a toast stays: long enough to read and to reach "Undo". */
const SUCCESS_MS = 5000;
const ERROR_MS = 8000;

interface NotifyOptions {
  /** A single button on the toast, such as Undo. */
  action?: { label: string; onClick: () => void };
}

/** The one way the admin shows a toast (replaces the four inline success styles). */
export const notify = {
  success(message: string, options: NotifyOptions = {}): void {
    toast.success(message, { duration: SUCCESS_MS, action: options.action });
  },
  info(message: string, options: NotifyOptions = {}): void {
    toast.info(message, { duration: SUCCESS_MS, action: options.action });
  },
  error(message: string): void {
    toast.error(message, { duration: ERROR_MS });
  },
};
