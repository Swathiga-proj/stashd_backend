export type Member = {
  active: boolean;
  id: number;
  name: string;
  role: string;
};
export type Entry = {
  id: number;
  kind: string;
  title: string;
  amount: number;
  date: string;
  status: string;
  note: string;
  changes: Record<string, number>;
  loan_id: number | null;
  author_id: number;
};
type Pending = { id: number; role: string; invited: boolean };
export type State = {
  access?: (Pending & { pool_id: number; pool__name: string })[];
  review?: (Pending & { user__first_name: string; user__username: string })[];
  user: string | null;
  phone?: string;
  pools?: { allow_requests: boolean; id: number; name: string }[];
  pool?: number;
  me?: number;
  members?: Member[];
  entries?: Entry[];
};
export const money = (n: number) =>
  (n / 100).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
export const paise = (s: string) => Math.round(Number(s) * 100);
export function divide(n: number, count: number) {
  return Array.from(
    { length: count },
    (_, i) => Math.floor(n / count) + Number(i < n % count),
  );
}
export function summary(members: Member[], entries: Entry[]) {
  const posted = entries.filter((e) => e.status === "approved");
  const pots = members.map((m) => ({
    ...m,
    balance: posted.reduce((n, e) => n + (e.changes[m.id] || 0), 0),
  }));
  const balance = pots.reduce((s, m) => s + m.balance, 0);
  const sum = (kind: string) =>
    posted.reduce((n, e) => n + (e.kind === kind ? e.amount : 0), 0);
  const loans = posted
    .filter((e) => e.kind === "Loan")
    .map((l) => {
      const payments = entries.filter(
        (e) => e.loan_id === l.id && e.status !== "rejected",
      );
      const remaining =
        l.amount -
        payments.reduce(
          (s, p) => s + (p.status === "approved" ? p.amount : 0),
          0,
        );
      return {
        ...l,
        remaining,
        available:
          remaining -
          payments.reduce(
            (s, p) => s + (p.status === "pending" ? p.amount : 0),
            0,
          ),
      };
    });
  const participating = pots.filter((m) => m.active);
  const subtotal = participating.reduce((s, m) => s + m.balance, 0);
  const targets = divide(Math.abs(subtotal), participating.length);
  const diff = participating.map((m, i) => ({
    ...m,
    value: m.balance - Math.sign(subtotal) * targets[i],
  }));
  const transfers = [];
  for (const from of diff.filter((m) => m.value < 0)) {
    for (const to of diff.filter((m) => m.value > 0)) {
      const amount = Math.min(-from.value, to.value);
      transfers.push({
        member: from.id,
        other: to.id,
        title: from.name + " → " + to.name,
        amount,
        kind: "Settlement",
      });
      from.value += amount;
      to.value -= amount;
      if (!from.value) break;
    }
  }
  return {
    pots,
    balance,
    loans,
    transfers,
    income: sum("Income"),
    expense: sum("Expense"),
    out: sum("Loan") - sum("Repayment"),
  };
}
