
# Exercises 1–4 Evidence

## Exercise 4: Persistence

- PostgreSQL named volume: `pgdata`
- Data path: `/var/lib/postgresql/data`
- Commands:
  - `docker compose down`
  - `docker compose up -d --build`
  - `docker compose exec db psql -U pgadmin -d expenses -c "SELECT id, user_id, title FROM expenses ORDER BY id;"`
  - `docker compose exec db psql -U pgadmin -d expenses -c "SELECT COUNT(*) AS total_expenses FROM expenses;"`

Result: The same expense ID and total count remained after restarting the Compose stack.

## Fault diagnosis

Command:
`docker compose run --rm --no-deps -e DB_HOST=wrong-db api`

Symptom: API could not resolve/connect to the database hostname.

Diagnosis: The configured hostname `wrong-db` was incorrect. The actual Compose database service hostname is `db`.

Smallest fix: Set `DB_HOST=db`.

Recovery checks:
- `GET /readyz` returned HTTP 200.
- `GET /api/expenses` returned HTTP 200 with a valid login token.

## Explanation

A named volume preserves PostgreSQL data when containers are removed and recreated. The wrong hostname prevented the disposable API instance from connecting to PostgreSQL. Restoring the correct hostname allowed the API to connect and serve requests again.
## Actual Results

### Persistence
Before restart: id | user_id |          title
----+---------+-------------------------
  1 |       2 | Docker Persistence Test
(1 row)
- Expense ID: 1
- Total expenses: 1

After restart: total_expenses
----------------
              1
(1 row)

- Expense ID: 1
- Total expenses: 1

### Fault test
- Command: docker compose run --rm --no-deps -e DB_HOST=wrong-db api
- Error:Could not connect to PostgreSQL: getaddrinfo ENOTFOUND wrong-db
- Diagnosis: Incorrect database hostname.
- Fix: DB_HOST=db

### Recovery
- GET /readyz: 200 OK
- GET /api/expenses: 200 OK