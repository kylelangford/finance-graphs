import 'dotenv/config';
import { db } from '../src/db/client';
import { findRepeatImports } from '../src/utils/duplicates';

async function checkDuplicates() {
  console.log('=== Duplicate Check ===\n');

  const allTx = await db.query.transactions.findMany({
    columns: {
      id: true,
      userId: true,
      date: true,
      description: true,
      originalDescription: true,
      amount: true,
      createdAt: true,
    }
  });

  console.log('Total transactions:', allTx.length);

  const duplicates = findRepeatImports(allTx);

  console.log('Duplicate groups:', duplicates.length);

  if (duplicates.length > 0) {
    console.log('\nDuplicate transactions found:');
    duplicates.slice(0, 5).forEach(({ keep, extras }) => {
      const txs = [...keep, ...extras];
      console.log(`\n  ${keep.length} original, ${extras.length} extra`);
      txs.forEach(t => {
        console.log(`    - ID: ${t.id.slice(0, 8)}... | ${t.date} | ${t.description.slice(0, 30)}`);
      });
    });
    if (duplicates.length > 5) {
      console.log(`\n  ... and ${duplicates.length - 5} more duplicate groups`);
    }
  } else {
    console.log('\nNo duplicate transactions found ✓');
  }
}

checkDuplicates().catch(console.error).finally(() => process.exit(0));
