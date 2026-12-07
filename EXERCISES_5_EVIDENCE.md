
# Exercise 5 — Deploy and Automate Verification

## 1. Test command

Run the complete smoke test with:

```bash
npm run test:smoke
```

The command automatically:
- Starts the disposable PostgreSQL test database.
- Applies database migrations.
- Starts the isolated smoke-test API.
- Waits for API readiness with a 60-second deadline.
- Runs automated HTTP verification.

## 2. Test environment

- API URL: http://127.0.0.1:3001
- Database: expenses_test
- Database storage: temporary Docker tmpfs
- Synthetic users: two separately registered users
- Authentication: real registration and login endpoints

## 3. Verification dataset

| User | Month | Category | Amount |
|---|---|---|---:|
| A | March 2025 | Food | 12.50 |
| A | March 2025 | Transport | 7.50 |
| A | April 2025 | Food | 9.00 |
| B | March 2025 | Bills | 30.00 |

## 4. Expected results

- User A March total: 20.00
- User A April total: 9.00
- User B March total: 30.00
- Category-wise amounts match the expected values.
- User A cannot list or fetch User B's expense.
- Repeated runs use unique synthetic users to prevent previous fixtures from affecting the new user's totals.

## 5. Date and time convention

Expense dates use the `YYYY-MM-DD` format. Monthly summary boundaries are calculated in UTC by the API.

## 6. Test result

Record the actual terminal output from the successful run of `npm run test:smoke`.
