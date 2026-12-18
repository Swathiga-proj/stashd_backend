# Stashd

Stashd helps households track shared money in Indian rupees. Each person has a separate balance within the pool, so everyone can see how a shared expense, loan or repayment affects their share.

**React · TypeScript · Vite · Django 5.2 · MySQL 8.4**

[Demo](#demo) · [Screenshots](#screenshots) · [Architecture](#architecture) · [Run locally](#run-locally) · [Tests](#verification)

## Demo

Maya submits a ₹2,400 grocery bill for three people. While it awaits approval, the pool stays at ₹59,000. When Priya approves it in **Activity**, each member’s balance drops by ₹800 and the pool updates to ₹56,600.

<p align="center">
  <img src="docs/images/demo.gif" width="320" alt="Stashd walkthrough showing the dashboard, pending grocery bill, owner approval and updated balance">
</p>

This 10-second walkthrough uses fictional data. The screenshots below show each step individually.

## Screenshots

| Pool dashboard | Pending expense | Approved expense |
| :---: | :---: | :---: |
| [![Initial balance and member pots](docs/images/dashboard.png)](docs/images/dashboard.png) | [![Owner reviewing the three-way split](docs/images/review.png)](docs/images/review.png) | [![Approved grocery expense in Activity](docs/images/approved.png)](docs/images/approved.png) |
| **Updated balances** | **Loans and repayments** | **Suggested settlements** |
| [![Balances after approval](docs/images/updated.png)](docs/images/updated.png) | [![Two loans with outstanding amounts and repayment progress](docs/images/loans.png)](docs/images/loans.png) | [![Suggested payments between active members](docs/images/settle.png)](docs/images/settle.png) |

## What you can do

- **Manage a pool.** Create a pool, request access with its ID or accept an invitation. Owners can restrict access to invitations and assign member or viewer roles.
- **Split expenses.** Charge a single pot, divide a bill equally or enter custom shares. Members submit entries for approval. Viewers have read-only access.
- **Track loans.** Record partial repayments and see what remains. Pending repayments count toward the repayment limit.
- **Settle up.** Review suggested payments between active members and mark them paid after transferring money outside Stashd.

## Architecture

```mermaid
flowchart TD
    V["Vite build"] --> D["web/dist • HTML, JS, CSS"]
    D --> S["Django static file routes"]
    S --> B["Browser • React + TypeScript"]
    B -->|"JSON requests • session cookie and CSRF token"| A["Django API • /api/*"]
    A --> P["Authentication and pool permissions"]
    P --> L["Ledger validation and approval rules"]
    L --> O["Django ORM • atomic writes"]
    O <--> M[("MySQL 8.4")]
    A -->|"Pool state and transaction history"| B
    B --> C["Balances, loan progress and settlement suggestions"]
```

The diagram shows the local application after a Vite build. Django serves the UI and API from one origin. During frontend development, Vite proxies API requests to Django.

| Component | Responsibility |
| --- | --- |
| [React screens](web/src/App.tsx) and [entry forms](web/src/EntryForm.tsx) | Pool selection, approvals, split inputs and loan workflows |
| [Ledger calculations](web/src/ledger.ts) | Derive balances from approved entries and calculate suggested settlements |
| [Django API](ledger/views.py) | Check permissions, validate amounts, lock the pool during updates and return refreshed state |
| [Database models](ledger/models.py) | Store pools, memberships, access requests, invitations and entries |

Amounts are stored as integer paise. Each entry records signed changes by membership ID. For the grocery bill above, the API verifies that three shares of 80,000 paise add up to 240,000 paise. Only approved changes contribute to the displayed balances.

<details>
<summary>Data model</summary>

```mermaid
erDiagram
    USER ||--o{ MEMBER : holds
    POOL ||--o{ MEMBER : includes
    USER ||--o{ PENDING_ACCESS : receives_or_requests
    POOL ||--o{ PENDING_ACCESS : tracks
    POOL ||--o{ ENTRY : contains
    MEMBER ||--o{ ENTRY : authors
    ENTRY o|--o{ ENTRY : loan_to_repayments
```

A membership links one user to one pool and stores their role. Pending access becomes a membership only after acceptance. Repayments reference the original loan entry.

</details>

## Run locally

Use Python 3.13, Node 22.12+ and MySQL with client headers and pkg-config. Create a UTF-8 database and grant its dedicated user access to that database and a disposable test database named test_stashd. Create a private .env in the repository root with DJANGO_SECRET_KEY, MYSQL_DATABASE (defaults to stashd), MYSQL_USER (defaults to stashd), MYSQL_PASSWORD, MYSQL_HOST (hostname or socket path), MYSQL_PORT (defaults to 3306), and DEBUG=1 for local development. Generate independent random secrets.

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cd web
npm ci
npm run build
cd ..
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver 127.0.0.1:8127
```

On Homebrew, run `export PKG_CONFIG_PATH="$(brew --prefix mysql@8.4)/lib/pkgconfig"` before installing mysqlclient. Open [Stashd locally](http://127.0.0.1:8127/) and sign up. For hot reload run npm run dev from web/ alongside Django. Rebuild after changing the UI to update the Django-served bundle.

To reproduce the demo, create a pool and invite two registered accounts from **Manage**. Record contributions of ₹30,000, ₹25,000 and ₹22,000. Split ₹3,000 in bills equally, lend ₹15,000 and ₹6,000, then record a ₹6,000 repayment on the first loan. From a member account, submit a ₹2,400 equal grocery split. Refresh the owner’s Activity screen and approve it.

<details>
<summary>Restart the original Homebrew socket installation</summary>

From the repository root, if the Homebrew server is stopped, start it with

```sh
/opt/homebrew/opt/mysql@8.4/bin/mysqld --datadir=/opt/homebrew/var/mysql --skip-networking --mysqlx=OFF --socket=/tmp/stashd-mysql.sock --daemonize --log-error=/opt/homebrew/var/mysql/stashd.log
```

Then run

```sh
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver 127.0.0.1:8127
```

</details>

## Verification

```sh
cd web && npm run lint && npm run build && cd ..
BROWSER_TEST=1 .venv/bin/python manage.py test ledger
```

The browser test uses installed Google Chrome and a disposable Django test database. Omit BROWSER_TEST for API tests only. This configuration serves built files locally. Before public use configure production hosting, TLS, secure cookies, login throttling, phone verification and database backups.

## Managing your account and ledger

Open the name under Stashd for Edit profile and, as an owner, Pool settings. Enter your current password to change your phone number or password. Owners can rename a pool, switch to invitation-only access, change member and viewer roles, or remove access. Removed users keep their historical pot balances, which are excluded from new settlement suggestions. Rejoining restores the same pot. Pool deletion requires typing the current name and confirming. This permanently removes that pool's records.

Activity lets owners edit or delete transactions. Members can change their own pending entries. Deleted entries are marked cancelled and excluded from the ledger. Cancelling a loan also cancels its linked repayments. To keep a loan with a smaller principal, edit it instead. Principal must cover posted and pending repayments.

## Repository notes

The root HTML files are the original mockups. The earlier FastAPI implementation and its tests remain under `app/` and `tests/` for reference. The current Django application uses `config/` and `ledger/`, with the React client under `web/`.
