// scripts/migrate-amounts-to-cents.js
// One-off migration: expenses saved before amounts were stored in cents have a
// decimal "amount" field (e.g. 12.5). This converts each of them to an integer
// "amountCents" (1250) and removes "amount".
//
//   node scripts/migrate-amounts-to-cents.js            -> dry run, changes nothing
//   node scripts/migrate-amounts-to-cents.js --apply    -> really updates the database
//
// Uses MONGO_URI from .env. Safe to run more than once: documents that already
// have amountCents are skipped.

require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');

async function main() {
  const apply = process.argv.includes('--apply');
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set in .env');

  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
  const expenses = mongoose.connection.collection('expenses');

  const filter = { amount: { $exists: true }, amountCents: { $exists: false } };
  const docs = await expenses.find(filter, { projection: { amount: 1 } }).toArray();

  const ops = [];
  const problems = [];
  for (const doc of docs) {
    // Round to the nearest cent: 12.5 * 100 can be 1249.9999999999998 in floating point.
    const cents = Math.round(Number(doc.amount) * 100);
    if (!Number.isSafeInteger(cents) || cents <= 0) {
      problems.push(`${doc._id}: amount ${JSON.stringify(doc.amount)} cannot be converted`);
      continue;
    }
    ops.push({
      updateOne: {
        filter: { _id: doc._id, ...filter },
        update: { $set: { amountCents: cents }, $unset: { amount: '' } },
      },
    });
  }

  console.log(`Database: ${mongoose.connection.name}`);
  console.log(`Expenses to convert: ${ops.length}`);
  problems.forEach((p) => console.log(`  SKIPPED ${p}`));

  if (!apply) {
    console.log('Dry run only. Run again with --apply to update the database.');
  } else if (ops.length > 0) {
    const result = await expenses.bulkWrite(ops);
    console.log(`Converted: ${result.modifiedCount}`);
  }

  await mongoose.disconnect();
  if (problems.length > 0) process.exitCode = 1;
}

main().catch(async (err) => {
  console.error('Migration failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
