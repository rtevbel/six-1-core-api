import { MigrationInterface, QueryRunner } from 'typeorm';
import { seedPlannerTaskProcessPack } from '../../scheduler/seed/planner-task-process-pack.seed';

/**
 * UAT §J — seed Object Designer `planner_task` (standalone) + Dynamic Processes
 * `planner.task.create` / `planner.task.edit` for Schedule task modal.
 */
export class SeedPlannerTaskProcessPack1720000000077
  implements MigrationInterface
{
  name = 'SeedPlannerTaskProcessPack1720000000077';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await seedPlannerTaskProcessPack(queryRunner);
  }

  public async down(): Promise<void> {
    // Intentionally no-op: templates/objects may already be in use.
  }
}
