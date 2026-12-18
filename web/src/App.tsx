import { Profile, Settings } from "./Settings";
import { useEffect, useRef, useState } from "react";
import {
  House,
  Plus,
  HandCoins,
  History,
  Scale,
  LogOut,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  ChevronRight,
  ChevronDown,
  Check,
  X,
  Users,
  ArrowLeft,
} from "lucide-react";
import { money, summary, type State, type Entry } from "./ledger";
import EntryForm from "./EntryForm";

const nav = [
  ["Home", House],
  ["Add", Plus],
  ["Loans", HandCoins],
  ["Activity", History],
] as const;
const types = ["Income", "Expense", "Loan", "Repayment"];
async function api(action: string, body?: object): Promise<State> {
  const csrf = document.cookie.match(/(?:^|; )csrftoken=([^;]+)/)?.[1] || "";
  const r = await fetch(
    "/api/" + action,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-CSRFToken": csrf },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (r.status >= 500) throw Error("Server unavailable. Please try again.");
  if (r.status === 403) throw Error("Refresh the page to continue.");
  const result = await r.json();
  if (!r.ok) throw Error(result.error);
  return result;
}
export default function App() {
  const picker = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<State>();
  const [page, setPage] = useState("Home");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("All");
  const [person, setPerson] = useState(0);
  const [edit, setEdit] = useState<Entry>();
  const [loan, setLoan] = useState(0);
  useEffect(() => {
    api("state")
      .then(setState)
      .catch((e) => setError(e.message));
  }, []);
  function go(p: string, f = "All", id = 0) {
    setEdit(undefined);
    setPage(p);
    setError("");
    setFilter(f);
    setPerson(id);
    setLoan(0);
    window.scrollTo(0, 0);
  }
  async function run(action: string, body?: object, next = "Home") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      setState(
        await api(action, body ? { pool: state?.pool, ...body } : undefined),
      );
      go(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!state) return <main>{error || "Opening Stashd…"}</main>;
  const { user, pools = [], pool, me, members = [], entries = [] } = state;
  const { pots, balance, loans, transfers, income, expense, out } = summary(
    members,
    entries,
  );
  const role = members.find((m) => m.id === me)?.role;
  const admin = role === "admin",
    write = role !== "viewer";
  const signup = page === "Sign Up";
  const logo = <b className="logo">S</b>;
  const phone = (
    <label>
      Phone number
      <input
        name="phone"
        type="tel"
        required
        autoComplete="tel"
        placeholder="98765 43210"
      />
    </label>
  );
  function form(action: string, label: string, contents: React.ReactNode) {
    return (
      <form
        key={action}
        onSubmit={(e) => {
          e.preventDefault();
          run(
            action,
            Object.fromEntries(new FormData(e.currentTarget)),
            action === "invite" || action === "pool"
              ? "Members"
              : action === "signup"
                ? "Create Pool"
                : action === "request"
                  ? "Pools"
                  : "Home",
          );
        }}
      >
        {contents}
        <button className="primary">{label}</button>
      </form>
    );
  }
  const warn = error && <p role="alert">{error}</p>;
  if (!user)
    return (
      <main className="auth">
        <div className="brand">
          {logo}
          <h1>Stashd</h1>
          <p>Shared money, clearly owned</p>
        </div>
        {form(
          signup ? "signup" : "login",
          signup ? "Create Account" : "Sign In",
          <>
            <h2>{signup ? "Create account" : "Sign in"}</h2>
            {signup && (
              <label>
                Your name
                <input name="name" required maxLength={80} />
              </label>
            )}
            {phone}
            <label>
              Password
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete={signup ? "new-password" : "current-password"}
                placeholder="At least 8 characters"
              />
            </label>
            {signup && (
              <label>
                Confirm password
                <input
                  name="confirm"
                  required
                  type="password"
                  autoComplete="new-password"
                />
              </label>
            )}
            {warn}
          </>,
        )}
        <button
          className="link"
          onClick={() => go(signup ? "Home" : "Sign Up")}
        >
          {signup ? "Already registered? Sign In" : "New to Stashd? Sign Up"}
        </button>
      </main>
    );
  const name = (id: number) => members.find((m) => m.id === id)?.name;
  const currentMembers = members.filter((m) => m.active);
  function entryActions(e: Entry) {
    if (!admin && !(write && e.author_id === me && e.status === "pending"))
      return null;
    const isLoan = e.kind === "Loan";
    return (
      <div className="chips">
        <button
          onClick={() => {
            go("Edit " + e.kind);
            setEdit(e);
          }}
        >
          {isLoan ? "Edit loan" : "Edit"}
        </button>
        <button
          className="danger"
          onClick={() => {
            if (
              confirm(
                isLoan
                  ? "Cancel this loan and reverse all its repayments? This changes the pool balance."
                  : "Delete this transaction and reverse its effect on balances?",
              )
            )
              run(
                "delete-entry",
                { id: e.id },
                page === "Loans" ? "Loans" : "Activity",
              );
          }}
        >
          {isLoan ? "Cancel loan" : "Delete"}
        </button>
      </div>
    );
  }
  function activity(rows: Entry[]) {
    return rows.length ? (
      rows.map((e) => (
        <section key={e.id}>
          <div className="row">
            <div>
              <strong>{e.title}</strong>
              <small>
                {e.kind} · {e.date} · {name(e.author_id)}
              </small>
            </div>
            <b
              className={
                e.kind === "Income" || e.kind === "Repayment" ? "green" : "red"
              }
            >
              {money(e.amount)}
            </b>
          </div>
          {e.note && <p>{e.note}</p>}
          <small>
            {Object.entries(e.changes)
              .map(([id, n]) => name(+id) + " " + money(n))
              .join(" · ")}
          </small>
          {page === "Activity" && entryActions(e)}
          <span className={e.status}>{e.status}</span>
          {admin && e.status === "pending" && (
            <div className="chips">
              <button onClick={() => run("approved", { id: e.id }, "Activity")}>
                Approve
              </button>
              <button onClick={() => run("rejected", { id: e.id }, "Activity")}>
                Reject
              </button>
            </div>
          )}
        </section>
      ))
    ) : (
      <section>No transactions yet.</section>
    );
  }
  const active = loans.filter((l) => l.remaining);
  function loanCards(list: typeof loans) {
    return list.length ? (
      list.map((l) => (
        <section key={l.id}>
          <div className="row">
            <strong>{l.title}</strong>
            <b>{money(l.remaining)} left</b>
          </div>
          <small>
            {l.date} · {money(l.amount - l.remaining)} repaid of{" "}
            {money(l.amount)}
          </small>
          <progress value={l.amount - l.remaining} max={l.amount} />
          {page === "Loans" && (
            <>
              {entryActions(l)}
              {l.note && <p>{l.note}</p>}
              {entries
                .filter((e) => e.loan_id === l.id)
                .map((e) => (
                  <small key={e.id}>
                    {e.date} · {money(e.amount)} · {e.note} · {e.status}
                  </small>
                ))}
              {write && l.available > 0 && (
                <button
                  className="link"
                  onClick={() => {
                    go("Repayment");
                    setLoan(l.id);
                  }}
                >
                  Record repayment
                </button>
              )}
            </>
          )}
        </section>
      ))
    ) : (
      <section>No {filter === "Settled" ? "settled" : "active"} loans.</section>
    );
  }
  const { access = [], review = [] } = state;
  const invites = access.filter((a) => a.invited).length;
  const requests = review.filter((a) => !a.invited).length;
  function decisions(
    id: number,
    poolId: number,
    sent: boolean,
    owner: boolean,
  ) {
    return (
      <div className="chips">
        {(sent ? ["cancel"] : ["accept", "decline"]).map((action) => (
          <button
            key={action}
            className={action === "accept" ? "chosen" : ""}
            onClick={() =>
              run(
                action,
                { pool: poolId, id },
                owner ? "Members" : action === "accept" ? "Home" : "Pools",
              )
            }
          >
            {action === "cancel"
              ? owner
                ? "Revoke invitation"
                : "Cancel request"
              : action === "accept"
                ? "Accept"
                : "Decline"}
          </button>
        ))}
      </div>
    );
  }
  const memberList = pots
    .filter((m) => m.active || m.balance !== 0)
    .map((m) => (
      <button
        className="tile"
        key={m.id}
        onClick={() => go("Activity", "All", m.id)}
      >
        <i>{m.name[0]}</i>
        <div>
          {m.name}
          {m.id === me ? " (You)" : ""}
          <small>
            {m.active ? m.role : "Former member · retained balance"}
          </small>
        </div>
        <b>{money(m.balance)}</b>
        <ChevronRight size={16} />
      </button>
    ));
  function chips(values: string[]) {
    return (
      <div className="chips">
        {values.map((v) => (
          <button
            className={filter === v ? "chosen" : ""}
            key={v}
            onClick={() => setFilter(v)}
          >
            {v}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div aria-busy={busy}>
      <header>
        <div className="row">
          {logo}
          <div className="identity">
            <strong>Stashd</strong>
            <button
              className="pool-trigger"
              aria-haspopup="dialog"
              onClick={() => picker.current?.showModal()}
            >
              <span>{pools.find((p) => p.id === pool)?.name ?? user}</span>
              <ChevronDown size={15} />
            </button>
            <dialog
              ref={picker}
              aria-labelledby="pool-title"
              className="pool-picker"
              onClick={(e) => {
                if (e.target === e.currentTarget) picker.current?.close();
              }}
            >
              <div className="pool-content">
                <div className="row">
                  <h2 id="pool-title">Your pools</h2>
                  <button
                    aria-label="Close"
                    onClick={() => picker.current?.close()}
                  >
                    <X size={19} />
                  </button>
                </div>
                {pools.map((p) => (
                  <button
                    key={p.id}
                    className="tile"
                    aria-current={p.id === pool}
                    onClick={() => {
                      picker.current?.close();
                      if (p.id !== pool) run("state?pool=" + p.id);
                    }}
                  >
                    <div>
                      {p.name}
                      <small>Pool ID · {p.id}</small>
                    </div>
                    {p.id === pool && <Check size={19} />}
                  </button>
                ))}
                <button
                  className="primary"
                  onClick={() => {
                    picker.current?.close();
                    go("Pools");
                  }}
                >
                  Join a pool · Invitations ({invites})
                </button>
                <button
                  className="link"
                  onClick={() => {
                    picker.current?.close();
                    go("Create Pool");
                  }}
                >
                  <Plus size={17} />
                  Create pool
                </button>
                <button
                  className="link"
                  onClick={() => {
                    picker.current?.close();
                    go("Profile");
                  }}
                >
                  Edit profile
                </button>
                {admin && (
                  <button
                    className="link"
                    onClick={() => {
                      picker.current?.close();
                      go("Pool settings");
                    }}
                  >
                    Pool settings
                  </button>
                )}
              </div>
            </dialog>
          </div>
          {pool && (
            <button onClick={() => go("Settle Up")}>
              <Scale size={16} /> Settle Up
            </button>
          )}
          <button aria-label="Sign out" onClick={() => run("logout", {})}>
            <LogOut size={17} />
          </button>
        </div>
      </header>
      <main key={page + pool}>
        {page !== "Home" && (pool || page === "Profile") && (
          <h2>
            <button aria-label="Back" onClick={() => go("Home")}>
              <ArrowLeft size={18} />
            </button>
            {page}
          </h2>
        )}
        {page === "Create Pool" && !pool && (
          <button className="link" onClick={() => go("Pools")}>
            Skip for now →
          </button>
        )}
        {(page === "Pools" || (!pool && page === "Home")) && (
          <>
            <div className="row">
              <h3>{pool ? "Join another pool" : "Your pools"}</h3>
              <button onClick={() => run("state", undefined, "Pools")}>
                Refresh
              </button>
            </div>
            {pools.map((p) => (
              <button
                key={p.id}
                className="tile"
                onClick={() => run("state?pool=" + p.id)}
              >
                {p.name}
                <ChevronRight />
              </button>
            ))}
            {access.map((a) => (
              <section key={a.id}>
                <strong>{a.pool__name}</strong>
                <small>
                  {a.invited
                    ? "Invitation · " + a.role
                    : "Request pending · waiting for owner"}
                </small>
                {decisions(a.id, a.pool_id, !a.invited, false)}
              </section>
            ))}
            {form(
              "request",
              "Request to join",
              <>
                <h2>Join an existing pool</h2>
                <p>
                  Ask the owner for the pool ID shown in Manage. You can also
                  wait for an invitation here.
                </p>
                <label>
                  Pool ID
                  <input
                    type="number"
                    min="1"
                    step="1"
                    name="pool"
                    required
                    placeholder="Enter pool ID"
                  />
                </label>
              </>,
            )}
            <button className="link" onClick={() => go("Create Pool")}>
              Create a pool
            </button>
          </>
        )}
        {page === "Create Pool" &&
          form(
            "pool",
            "Create Pool",
            <>
              <h2>Start a shared pool</h2>
              <label>
                Pool name
                <input
                  name="name"
                  required
                  maxLength={80}
                  placeholder="Family Stash"
                />
              </label>
            </>,
          )}
        {pool && page === "Home" && (
          <>
            <div className="chips">
              <button onClick={() => go("Pools")}>
                Join a pool · Invitations ({invites})
              </button>
              {requests > 0 && (
                <button className="chosen" onClick={() => go("Members")}>
                  Join requests ({requests})
                </button>
              )}
            </div>
            <div className="hero">
              <Wallet />
              <span>Total Pool Balance</span>
              <h1>{money(balance)}</h1>
              <span>
                {currentMembers.length}{" "}
                {currentMembers.length === 1 ? "member" : "members"} ·{" "}
                {entries.filter((e) => e.status === "pending").length} pending
              </span>
            </div>
            <div className="stats">
              {[income, expense, out].map((n, i) => {
                const Icon = [ArrowDownLeft, ArrowUpRight, HandCoins][i];
                return (
                  <button
                    key={i}
                    onClick={() =>
                      i === 2 ? go("Loans") : go("Activity", types[i])
                    }
                  >
                    <Icon />
                    <small>{["Income", "Expense", "Loans Out"][i]}</small>
                    {money(n)}
                  </button>
                );
              })}
            </div>
            <h3>
              Member Pots
              <button onClick={() => go("Members")}>
                <Users size={16} /> Manage
              </button>
            </h3>
            {memberList}
            <h3>
              Active Loans
              <button onClick={() => go("Loans")}>View all →</button>
            </h3>
            {loanCards(active.slice(0, 1))}
            <h3>
              Recent Activity
              <button onClick={() => go("Activity")}>View all →</button>
            </h3>
            {activity(entries.slice(0, 3))}
          </>
        )}
        {page === "Profile" && <Profile state={state} run={run} />}
        {page === "Pool settings" && admin && (
          <Settings state={state} run={run} />
        )}
        {page === "Members" && (
          <>
            {admin && (
              <button className="link" onClick={() => go("Pool settings")}>
                Pool settings · Manage roles
              </button>
            )}
            {memberList}
            {admin && (
              <>
                <section>
                  <div className="row">
                    <strong>Pool ID · {pool}</strong>
                    <button
                      onClick={() =>
                        run("state?pool=" + pool, undefined, "Members")
                      }
                    >
                      Refresh
                    </button>
                  </div>
                  <p>Share this ID with people who want to request access.</p>
                </section>
                {review.map((a) => (
                  <section key={a.id}>
                    <strong>{a.user__first_name}</strong>
                    <small>
                      {a.user__username} ·{" "}
                      {a.invited ? "Invitation sent" : "Join request"} ·{" "}
                      {a.role}
                    </small>
                    {decisions(a.id, pool!, a.invited, true)}
                  </section>
                ))}
              </>
            )}
            {admin &&
              form(
                "invite",
                "Send invitation",
                <>
                  <h3>Invite a registered user</h3>
                  {phone}
                  <label>
                    Role
                    <select name="role">
                      <option value="member">Member</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  </label>
                </>,
              )}
            <button className="link" onClick={() => go("Home")}>
              Go to dashboard →
            </button>
          </>
        )}
        {page === "Add" && (
          <>
            <p>What happened?</p>
            {types.map((t, i) => {
              const Icon = [ArrowDownLeft, ArrowUpRight, HandCoins, Wallet][i];
              return (
                <button className="tile" key={t} onClick={() => go(t)}>
                  <i>
                    <Icon />
                  </i>
                  <div>
                    {i ? t : "Money In"}
                    <small>
                      {
                        [
                          "Salary, gifts and deposits",
                          "Groceries, bills and splits",
                          "Lend from a pot",
                          "Money received back",
                        ][i]
                      }
                    </small>
                  </div>
                  <ChevronRight />
                </button>
              );
            })}
          </>
        )}
        {(edit || types.includes(page)) && (
          <EntryForm
            edit={edit}
            members={members.filter(
              (m) => m.active || edit?.changes[m.id] !== undefined,
            )}
            me={me!}
            kind={edit?.kind ?? page}
            initial={loan}
            loans={loans
              .map((l) =>
                edit?.loan_id === l.id && edit.status !== "rejected"
                  ? { ...l, available: l.available + edit.amount }
                  : l,
              )
              .filter((l) => l.available || l.id === edit?.loan_id)}
            save={(data) =>
              run(
                edit ? "edit-entry" : "entry",
                { ...data, id: edit?.id },
                "Activity",
              )
            }
          />
        )}
        {page === "Loans" && (
          <>
            {chips(["All", "Active", "Settled"])}
            {loanCards(
              filter === "All"
                ? loans
                : filter === "Active"
                  ? active
                  : loans.filter((l) => !l.remaining),
            )}
          </>
        )}
        {page === "Activity" && (
          <>
            {person > 0 && (
              <h3>
                {name(person)}
                <button onClick={() => setPerson(0)}>Show everyone</button>
              </h3>
            )}
            {chips(["All", ...types, "Settlement", "Pending"])}
            {activity(
              entries.filter(
                (e) =>
                  (!person || person in e.changes) &&
                  (filter === "All" ||
                    e.kind === filter ||
                    e.status === filter.toLowerCase()),
              ),
            )}
          </>
        )}
        {page === "Settle Up" && (
          <>
            {memberList}
            <h3>Suggested payments</h3>
            <p>
              These payments equalize active members’ pot balances. Former
              members’ balances stay separate. Record each transfer after it
              happens outside Stashd.
            </p>
            {transfers.length ? (
              transfers.map((t) => (
                <section key={t.title + t.member + t.other}>
                  <div className="row">
                    <b>{t.title}</b>
                    {money(t.amount)}
                  </div>
                  {admin && (
                    <button
                      className="link"
                      onClick={() => run("entry", t, "Settle Up")}
                    >
                      Mark paid
                    </button>
                  )}
                </section>
              ))
            ) : (
              <section>Pool is balanced.</section>
            )}
          </>
        )}
        {warn}
      </main>
      {pool && (
        <nav>
          {nav.map(([p, Icon]) =>
            write || p !== "Add" ? (
              <button
                key={p}
                className={page === p ? "active" : ""}
                onClick={() => go(p)}
              >
                <Icon />
                {p}
              </button>
            ) : null,
          )}
        </nav>
      )}
    </div>
  );
}
