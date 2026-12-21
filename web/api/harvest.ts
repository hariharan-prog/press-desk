import { handleSchedule } from "@vercel/schedules";
import { runHarvest } from "../src/lib/harvester";

export const POST = handleSchedule(async (metadata) => {
  try {
    const result = await runHarvest();
    console.log(
      `[harvest] schedule=${metadata.name} exec=${metadata.executionId} today=${result.todayIst} scraped=${result.scraped} todayCount=${result.todayCount} failed=${result.failedCount} ms=${result.elapsedMs} skipped=${Boolean(result.skippedSync)} sync=${JSON.stringify(result.sync)}`
    );
  } catch (err) {
    console.error(
      `[harvest] schedule=${metadata.name} exec=${metadata.executionId} failed:`,
      err instanceof Error ? err.message : String(err)
    );
    throw err;
  }
});
