import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "@shared/infra/database";
import { Contact, CrmRecord } from "@shared/models";

// Legacy lead records are now ordinary deals. This script removes retired
// fields without changing their IDs, stage, activities, or associations.
async function migrate() {
  await connectDatabase();
  try {
    const [records, contacts] = await Promise.all([
      CrmRecord.collection.countDocuments({ recordType: { $exists: true } }),
      Contact.collection.countDocuments({ leadStatus: { $exists: true } }),
    ]);
    const apply = process.argv.includes("--apply");
    console.log(
      JSON.stringify({ mode: apply ? "apply" : "dry-run", records, contacts }),
    );
    if (!apply) return;

    await CrmRecord.collection.updateMany(
      { recordType: { $exists: true } },
      { $unset: { recordType: "" } },
    );
    await Contact.collection.updateMany(
      { leadStatus: { $exists: true } },
      { $unset: { leadStatus: "" } },
    );
    const obsoleteIndexes = [
      {
        collection: CrmRecord.collection,
        names: ["recordType_1", "organizationId_1_recordType_1_archivedAt_1"],
      },
      {
        collection: Contact.collection,
        names: ["organizationId_1_lifecycleStage_1_leadStatus_1"],
      },
    ];
    for (const { collection, names } of obsoleteIndexes) {
      const indexes = await collection.indexes();
      for (const name of names) {
        if (indexes.some((index) => index.name === name)) {
          await collection.dropIndex(name);
        }
      }
    }
    await CrmRecord.createIndexes();
    await Contact.createIndexes();
  } finally {
    await disconnectDatabase();
  }
}

migrate().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
