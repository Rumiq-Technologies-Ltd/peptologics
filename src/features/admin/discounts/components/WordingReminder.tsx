import { InfoIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * The wording rule from the Phase 7 plan, shown beside the label, code and announcement fields
 * (D48). A reminder applied by hand: there is no blocklist (D25). The compliance notices are never
 * hidden or replaced by a discount. A popover, so the form stays short and the help is one click
 * away.
 */
const ROWS: readonly { safe: string; avoid: string }[] = [
  {
    safe: '"15% off", "Sale", "Save $20", "Limited-time offer", "This week only"',
    avoid: "Health or body words (weight, fat, muscle, skin, sleep, energy, recovery, anti-aging)",
  },
  {
    safe: '"Bulk order savings", "Lab supply discount"',
    avoid:
      'Results or benefits ("see results", "transform"), dosing words ("dose", "cycle", "stack", "inject")',
  },
  {
    safe: "Product names and strengths (PL3 10 mg)",
    avoid: '"For you / your body", "safe", "FDA approved", "clinically proven", people using it',
  },
];

export function WordingReminder() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm">
          <InfoIcon aria-hidden="true" /> Wording reminder
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Wording reminder for the name, code and announcement">
        <p className="text-ink-950 font-medium">
          Wording reminder for the name, code and announcement
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left sm:min-w-[28rem]">
            <thead>
              <tr className="text-ink-600">
                <th scope="col" className="pr-4 pb-2 font-medium">
                  Safe
                </th>
                <th scope="col" className="pb-2 font-medium">
                  Avoid
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.safe} className="border-ink-100 border-t align-top">
                  <td className="py-2 pr-4">{row.safe}</td>
                  <td className="py-2">{row.avoid}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-ink-600 mt-3">
          Code names count as marketing text: plain codes like RESEARCH2026 or LAB15. The compliance
          notices stay on every page and are never hidden by a discount.
        </p>
      </PopoverContent>
    </Popover>
  );
}
