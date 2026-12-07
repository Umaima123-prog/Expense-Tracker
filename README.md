# Expense Tracker

A full-stack expense tracking application built with Node.js, Express, PostgreSQL, and Docker. Users can register, log in, and manage their personal expenses securely. The application also provides monthly expense summaries by category.

## Technology Stack

- **Backend:** Node.js 24, Express.js
- **Database:** PostgreSQL 17
- **Database Driver:** node-postgres (`pg`)
- **Frontend:** HTML, CSS, JavaScript
- **Authentication:** JWT and bcrypt password hashing
- **Containerization:** Docker and Docker Compose
- **Testing:** Node.js test runner and Supertest

## Features

- User registration and login
- JWT-based authentication
- Secure password hashing
- Create, read, update, and delete expenses
- User-specific expense access
- Monthly expense summaries by category
- Input validation and error handling
- Expense amounts stored in integer cents
- Database migrations with migration tracking
- PostgreSQL data persistence using a named Docker volume
- Separate application and migration database roles

## Requirements

- Docker Desktop with Docker Compose
- Git (for cloning the repository)
- Node.js 24 or newer (for running local scripts and tests outside Docker)

## Installation and Setup

### 1. Clone the repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd expense_tracker
```

### 2. Configure environment variables

Copy the example environment file:

```bash
copy .env.example .env
```

On Linux/macOS:

```bash
cp .env.example .env
```

Configure the required variables in `.env`:

| Variable | Description |
|---|---|
| `DB_NAME` | PostgreSQL database name |
| `POSTGRES_SUPERUSER` | PostgreSQL administrator username |
| `POSTGRES_SUPERUSER_PASSWORD` | Administrator password |
| `MIGRATOR_PASSWORD` | Database migration role password |
| `APP_PASSWORD` | Application database role password |
| `JWT_SECRET` | Secret used to sign authentication tokens |
| `JWT_EXPIRES_IN` | Token expiration duration |

Use strong, unique passwords and a long random JWT secret. Never commit `.env` or share real credentials.

### 3. Build and start the application

```bash
docker compose up -d --build
```

Docker Compose starts PostgreSQL, runs database migrations, and starts the API after successful migrations.

Open the application:

```text
http://localhost:3000
```

The API is published on `127.0.0.1:3000`. PostgreSQL is not directly published to the host.

## Docker Architecture

The application uses a multi-stage Docker build:

- Dependency installation happens in the build stage.
- Production dependencies are installed using `npm ci --omit=dev`.
- The runtime container runs as a non-root `node` user.
- The Node.js image is pinned to a specific version and digest.
- PostgreSQL uses a pinned PostgreSQL 17 image.
- Docker Compose manages the API, database, and migration services.

### Database Roles

Three database roles are configured:

- `pgadmin`: Database administration.
- `migrator`: Owns the application schema and runs migrations.
- `app_user`: Non-superuser role used by the API.

The application does not connect using the PostgreSQL administrator account.

## Database Migrations

SQL migrations are stored in:

```text
db/
├── init/
│   └── 01-roles.sh
├── migrations/
│   ├── 001_init.sql
│   └── 002_add_expense_note.sql
└── migrate.js
```

The migration runner:

- Finds migration files in version order.
- Tracks completed migrations in `schema_migrations`.
- Skips migrations that have already been applied.
- Runs each migration inside a transaction.
- Uses a PostgreSQL advisory lock to prevent concurrent migration runs.

To run migrations manually:

```bash
docker compose run --rm migrate
```

To inspect migration history:

```bash
docker compose exec db psql -U pgadmin -d expenses -c "SELECT * FROM schema_migrations ORDER BY version;"
```

## Health Checks

Two health endpoints are available:

| Endpoint | Purpose |
|---|---|
| `GET /livez` | Checks whether the API process is alive |
| `GET /readyz` | Checks database connectivity and expected schema version |

Expected responses:

- `200 OK`: Service is healthy or ready.
- `503 Service Unavailable`: API is not ready to serve requests.

Liveness does not depend on the database. Readiness checks the database and required migration version.

## Data Persistence

PostgreSQL data is stored in a named Docker volume:

```yaml
volumes:
  - pgdata:/var/lib/postgresql/data
```

The named volume preserves database records when containers are stopped and recreated.

To stop and remove containers without deleting database data:

```bash
docker compose down
```

To start the application again:

```bash
docker compose up -d --build
```

**Important:** Do not use `docker compose down -v` when you want to preserve existing database data.

## Running Tests

Run the automated test suite:

```bash
npm test
```

Tests use a separate PostgreSQL test database and should never use the production database.

The test database service can be started using the test profile:

```bash
docker compose --profile test up -d db_test
```

Use the project's configured test environment before running database integration tests.

## API Endpoints

| Method | Endpoint | Authentication | Description |
|---|---|---|---|
| POST | `/api/auth/register` | No | Register a new user |
| POST | `/api/auth/login` | No | Log in and receive a JWT |
| GET | `/api/expenses` | Yes | List personal expenses |
| GET | `/api/expenses/summary?month=YYYY-MM` | Yes | Monthly category totals |
| GET | `/api/expenses/:id` | Yes | Get an expense |
| POST | `/api/expenses` | Yes | Create an expense |
| PUT | `/api/expenses/:id` | Yes | Update an expense |
| DELETE | `/api/expenses/:id` | Yes | Delete an expense |

Protected endpoints require:

```text
Authorization: Bearer <token>
```

Allowed categories:

- Food
- Transport
- Bills
- Other

## Expense Amounts

Expense amounts are stored as integer cents (`amount_cents`) to avoid floating-point precision problems.

For example:

```json
{
  "title": "Lunch",
  "amountCents": 1250,
  "category": "Food"
}
```

`1250` cents represents `12.50` in the main currency unit.

## Troubleshooting

### Check running containers

```bash
docker compose ps
```

### View API logs

```bash
docker compose logs api
```

### View database logs

```bash
docker compose logs db
```

### View migration logs

```bash
docker compose logs migrate
```

### Check database connectivity

```bash
docker compose exec db pg_isready -U pgadmin -d expenses
```

If the API cannot connect to PostgreSQL, verify the database hostname, database name, role, and environment configuration. Inside the Compose network, the database hostname is `db`.

## Evidence and Checkpoint

The implementation and verification evidence for Exercises 1–4 is documented in:

```text
EXERCISES_1_4_EVIDENCE.md
```

The evidence includes:

- Docker and database configuration
- Migration execution
- Health and readiness checks
- Database persistence verification
- Database hostname fault diagnosis and recovery

## Security Notes

- Never commit `.env` or real credentials.
- The API uses a dedicated non-superuser database role.
- Passwords are hashed using bcrypt.
- Protected expense routes require JWT authentication.
- Database access is restricted to the Docker network.

## AI Assistance

AI tools were used for guidance, troubleshooting, implementation assistance, and documentation during development. All implementation and testing results should be verified by the project developer.

---

**Project:** Expense Tracker  
**Backend:** Node.js and Express  
**Database:** PostgreSQL  
**Containerization:** Docker Compose  
