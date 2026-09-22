import { getPricingSnapshot } from "../queries";
import { ReservationForm } from "./ReservationForm";

export async function ReservationSection() {
  const { rules, base, blocked, monthlyDiscounts, today } = await getPricingSnapshot();
  return (
    <ReservationForm
      blockedIso={blocked}
      rules={rules}
      base={base}
      monthlyDiscounts={monthlyDiscounts}
      today={today}
    />
  );
}
