/**
 * The wording rule from the Phase 7 plan, shown beside the label, code and announcement fields
 * (D48). A reminder applied by hand: there is no blocklist (D25). The compliance notices are never
 * hidden or replaced by a discount.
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
    <details className="border-ink-200 rounded-lg border bg-white p-4 text-sm">
      <summary className="text-ink-950 cursor-pointer font-medium">
        Wording reminder for the name, code and announcement
      </summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left">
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
    </details>
  );
}
