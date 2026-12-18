import { useState } from "react";
import {
  divide,
  money,
  paise,
  type Entry,
  type Member,
  type summary,
} from "./ledger";
type Props = {
  edit?: Entry;
  members: Member[];
  me: number;
  kind: string;
  loans: ReturnType<typeof summary>["loans"];
  initial: number;
  save: (data: object) => void;
};
export default function EntryForm({
  edit,
  members,
  me,
  kind,
  loans,
  initial,
  save,
}: Props) {
  const [today] = useState(() =>
    new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" }),
  );
  const parts = Object.entries(edit?.changes ?? {});
  const settlement = kind === "Settlement";
  const [value, setValue] = useState(edit ? String(edit.amount / 100) : "");
  const [mode, setMode] = useState(
    kind === "Expense" && parts.length > 1 ? "Custom" : "Single",
  );
  const [loanId, setLoan] = useState(edit?.loan_id || initial || loans[0]?.id);
  const [category, setCategory] = useState(edit?.title ?? "Groceries");
  const amount = paise(value);
  const equal = divide(amount, members.length);
  const loan = loans.find((l) => l.id === loanId);
  const repay = kind === "Repayment";
  const expense = kind === "Expense";
  if (repay && !loan) return <section>No loans awaiting repayment.</section>;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const fields = Object.fromEntries(
          new FormData(event.currentTarget),
        ) as Record<string, string>;
        const split =
          mode === "Single"
            ? undefined
            : Object.fromEntries(
                members.map((m, i) => [
                  m.id,
                  mode === "Equal" ? equal[i] : paise(fields["share" + m.id]),
                ]),
              );
        save({
          ...fields,
          amount,
          split,
          kind,
          loan: repay ? loanId : undefined,
          title: settlement
            ? [fields.member, fields.other]
                .map((id) => members.find((m) => m.id === +id)?.name)
                .join(" → ")
            : expense
              ? category
              : repay
                ? loan?.title
                : fields.title,
        });
      }}
    >
      {repay && (
        <label>
          Loan
          <select
            value={loanId}
            onChange={(e) => {
              setLoan(+e.target.value);
              setValue("");
            }}
          >
            {loans.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title} · {money(l.available)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Amount in rupees
        <input
          className="amount"
          name="amount"
          type="number"
          inputMode="decimal"
          step=".01"
          min=".01"
          max={repay && loan ? loan.available / 100 : 1e10}
          required
          placeholder="₹0"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <div className="chips">
        {repay && loan ? (
          <button
            type="button"
            onClick={() => setValue(String(loan.available / 100))}
          >
            Pay full {money(loan.available)}
          </button>
        ) : (
          (expense ? [500, 1000, 2500, 5000] : [5000, 10000, 15000, 25000]).map(
            (n) => (
              <button type="button" key={n} onClick={() => setValue(String(n))}>
                {money(n * 100)}
              </button>
            ),
          )
        )}
      </div>
      {expense ? (
        <>
          <label>Category</label>
          <div className="chips">
            {[
              "Groceries",
              "Bills",
              "Medical",
              "Transport",
              "Food",
              "Other",
            ].map((c) => (
              <button
                key={c}
                type="button"
                className={c === category ? "chosen" : ""}
                onClick={() => setCategory(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <label>
            Charge to
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="Single">One pot</option>
              <option value="Equal">Split equally</option>
              <option value="Custom">Custom split</option>
            </select>
          </label>
          {mode !== "Single" &&
            members.map((m, i) => (
              <label key={m.id}>
                {m.name}{" "}
                {mode === "Equal" ? (
                  money(equal[i])
                ) : (
                  <input
                    required
                    name={"share" + m.id}
                    defaultValue={
                      edit ? Math.abs(edit.changes[m.id] || 0) / 100 : undefined
                    }
                    type="number"
                    min="0"
                    step=".01"
                    placeholder="₹0"
                  />
                )}
              </label>
            ))}
        </>
      ) : settlement ? (
        <label>
          Recipient
          <select name="other" defaultValue={parts.find(([, v]) => v < 0)?.[0]}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
      ) : repay ? (
        <label>
          Payment method
          <select
            name="method"
            defaultValue={
              edit
                ? (edit.note.match(/^(UPI|Bank transfer|Cash)(?: |$)/)?.[1] ??
                  "")
                : "UPI"
            }
          >
            <option value="">Unspecified</option>
            <option>UPI</option>
            <option>Cash</option>
            <option>Bank transfer</option>
          </select>
        </label>
      ) : (
        <label>
          {kind === "Loan" ? "Borrower" : "Source"}
          <input
            name="title"
            defaultValue={edit?.title}
            placeholder={kind === "Loan" ? "Borrower name" : "Salary, gift…"}
            required
            maxLength={80}
          />
        </label>
      )}
      {!repay && (
        <label hidden={mode !== "Single"}>
          {settlement
            ? "Payer"
            : expense
              ? "Paid by"
              : kind === "Loan"
                ? "Lend from"
                : "Belongs to"}
          <select
            name="member"
            defaultValue={
              settlement
                ? parts.find(([, v]) => v > 0)?.[0]
                : (parts[0]?.[0] ?? me)
            }
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Date
        <input
          type="date"
          name="date"
          required
          defaultValue={edit?.date ?? today}
        />
      </label>
      <label>
        Notes
        <input
          name="note"
          defaultValue={
            repay
              ? edit?.note.replace(/^(UPI|Bank transfer|Cash)( |$)/, "")
              : edit?.note
          }
          maxLength={220}
          placeholder="Optional"
        />
      </label>
      <button className="primary">
        {edit ? "Save changes" : "Record " + kind}
      </button>
    </form>
  );
}
