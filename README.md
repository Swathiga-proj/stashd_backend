# Stashd

A shared INR ledger built with Django 5.2, MySQL 8.4, React, TypeScript and Vite. The three HTML files are the original mockups. The previous FastAPI code and tests remain under `app/` and `tests/` for reference. Django uses a separate schema and session authentication.

## Run this local installation

From the repository root, if the Homebrew server is stopped, start it with

```sh
/opt/homebrew/opt/mysql@8.4/bin/mysqld --datadir=/opt/homebrew/var/mysql --skip-networking --mysqlx=OFF --socket=/tmp/stashd-mysql.sock --daemonize --log-error=/opt/homebrew/var/mysql/stashd.log
```

Then run

```sh
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver 127.0.0.1:8127
```

Open http://127.0.0.1:8127/ and sign up. Create a pool or choose Skip for now. Request access using the pool ID shown in Manage, or accept an in-app invitation sent to your registered phone number. Owners can review pending requests and revoke invitations in Manage. Use the same number format including country code on both sides. Reload to pick up changes from another user. Pool admins approve or reject member entries in Activity. Viewers can read only. Split expenses charge the selected pots. Settle Up suggests external payments to equalize balances. Only mark payments after they happen. No money moves through Stashd.

## Fresh setup

Use Python 3.13, Node 22.12+ and MySQL with client headers and pkg-config. Create a UTF-8 database and grant its dedicated user access to that database and a disposable test database named test_stashd. Create a private .env in the repository root with DJANGO_SECRET_KEY, MYSQL_DATABASE (defaults to stashd), MYSQL_USER (defaults to stashd), MYSQL_PASSWORD, MYSQL_HOST (hostname or socket path), MYSQL_PORT (defaults to 3306), and DEBUG=1 for local development. Generate independent random secrets.

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cd web
npm ci
npm run build
cd ..
```

On Homebrew, export PKG_CONFIG_PATH="$(brew --prefix mysql@8.4)/lib/pkgconfig" before installing mysqlclient. Follow the migration and server commands above. For hot reload run npm run dev from web/ alongside Django. Rebuild after changing the UI to update the Django-served bundle.

## Verification

```sh
cd web && npm run lint && npm run build && cd ..
BROWSER_TEST=1 .venv/bin/python manage.py test ledger
```

The browser test uses installed Google Chrome and a disposable Django test database. Omit BROWSER_TEST for API tests only. This configuration serves built files locally. Before public use configure production hosting, TLS, secure cookies, login throttling, phone verification and database backups.

## Managing your account and ledger

Open the name under Stashd for Edit profile and, as an owner, Pool settings. Enter your current password to change your phone number or password. Owners can rename a pool, switch to invitation-only access, change member and viewer roles, or remove access. Removed users keep their historical pot balances, which are excluded from new settlement suggestions. Rejoining restores the same pot. Pool deletion requires typing the current name and confirming. This permanently removes that pool's records.

Activity lets owners edit or delete transactions. Members can change their own pending entries. Deleted entries are marked cancelled and excluded from the ledger. Cancelling a loan also cancels its linked repayments. To keep a loan with a smaller principal, edit it instead. Principal must cover posted and pending repayments.
