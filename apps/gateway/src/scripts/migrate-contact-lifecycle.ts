import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "@shared/infra/database";
import { Contact } from "@shared/models";

const transitions = [
  { from: "qualified", to: "prospect" },
  { from: "opportunity", to: "prospect" },
  { from: "inactive", to: "churned" },
  { from: "lost", to: "churned" },
] as const;

async function migrate() {
  await connectDatabase();
  try {
    const counts = await Promise.all(
      transitions.map(async ({ from, to }) => ({
        from,
        to,
        count: await Contact.collection.countDocuments({
          lifecycleStage: from,
        }),
      })),
    );
    const apply = process.argv.includes("--apply");
    console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", counts }));
    if (!apply) return;
    for (const { from, to } of transitions) {
      await Contact.collection.updateMany(
        { lifecycleStage: from },
        { $set: { lifecycleStage: to } },
      );
    }
  } finally {
    await disconnectDatabase();
  }
}

migrate().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
