import { toast } from "sonner";

/** How long a toast stays: long enough to read and to reach "Undo". */
const SUCCESS_MS = 5000;
/** A toast with Undo stays longer: the person needs time to notice it and reach the button. */
const UNDO_MS = 10000;
const ERROR_MS = 8000;

interface NotifyOptions {
  /** A single button on the toast, such as Undo. */
  action?: { label: string; onClick: () => void };
}

function durationFor(options: NotifyOptions): number {
  return options.action ? UNDO_MS : SUCCESS_MS;
}

/** The one way the admin shows a toast (replaces the four inline success styles). */
export const notify = {
  success(message: string, options: NotifyOptions = {}): void {
    toast.success(message, { duration: durationFor(options), action: options.action });
  },
  info(message: string, options: NotifyOptions = {}): void {
    toast.info(message, { duration: durationFor(options), action: options.action });
  },
  error(message: string): void {
    toast.error(message, { duration: ERROR_MS });
  },
};
