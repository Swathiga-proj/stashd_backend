import type { State } from "./ledger";
type Run = (action: string, data: object, next?: string) => void;
export function Profile({ state, run }: { state: State; run: Run }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run("profile", Object.fromEntries(new FormData(e.currentTarget)));
      }}
    >
      <label>
        Your name
        <input
          name="name"
          defaultValue={state.user ?? ""}
          required
          maxLength={80}
        />
      </label>
      <label>
        Phone number
        <input name="phone" type="tel" defaultValue={state.phone} required />
      </label>
      <label>
        Current password
        <input type="password" autoComplete="current-password" name="current" />
      </label>
      <small>Required when changing your phone number or password.</small>
      <details>
        <summary>Change password</summary>
        <label>
          New password
          <input
            name="password"
            autoComplete="new-password"
            type="password"
            minLength={8}
          />
        </label>
        <label>
          Confirm password
          <input
            name="confirm"
            autoComplete="new-password"
            type="password"
            minLength={8}
          />
        </label>
      </details>
      <button className="primary">Save profile</button>
    </form>
  );
}
export function Settings({ state, run }: { state: State; run: Run }) {
  const pool = state.pools!.find((p) => p.id === state.pool)!;
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          run(
            "settings",
            {
              name: data.get("name"),
              allow_requests: data.get("access") === "open",
            },
            "Members",
          );
        }}
      >
        <label>
          Pool name
          <input name="name" defaultValue={pool.name} maxLength={80} required />
        </label>
        <label>
          Who can join?
          <select
            name="access"
            defaultValue={pool.allow_requests ? "open" : "closed"}
          >
            <option value="open">Allow requests with owner approval</option>
            <option value="closed">Invitation only</option>
          </select>
        </label>
        <button className="primary">Save settings</button>
      </form>
      <section>
        <h3>Member access</h3>
        {state.members
          ?.filter((m) => m.active && m.role !== "admin")
          .map((m) => (
            <div key={m.id}>
              <strong>{m.name}</strong>
              <small>Current role · {m.role}</small>
              <div className="chips">
                <button
                  onClick={() =>
                    run(
                      "role",
                      {
                        id: m.id,
                        role: m.role === "member" ? "viewer" : "member",
                      },
                      "Pool settings",
                    )
                  }
                >
                  {m.role === "member" ? "Make viewer" : "Make member"}
                </button>
                <button
                  className="danger"
                  onClick={() => {
                    if (
                      confirm(
                        "Remove " +
                          m.name +
                          "? They will lose access. Their past transactions and pot balance will remain.",
                      )
                    )
                      run("remove", { id: m.id }, "Pool settings");
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        {state.members?.filter((m) => m.active).length === 1 && (
          <p>Only you have access.</p>
        )}
      </section>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (
            confirm(
              "Permanently delete this pool and all of its data for everyone?",
            )
          )
            run("delete-pool", {
              confirm: new FormData(e.currentTarget).get("confirm"),
            });
        }}
      >
        <details>
          <summary className="red">Delete pool</summary>
          <p>
            This permanently deletes all transactions, loans, memberships and
            invitations in this pool.
          </p>
          <label>
            Type <strong>{pool.name}</strong> to confirm
            <input name="confirm" required autoComplete="off" />
          </label>
          <button className="danger">Delete pool permanently</button>
        </details>
      </form>
    </>
  );
}
