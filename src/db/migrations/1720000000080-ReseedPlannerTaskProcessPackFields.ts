import { MigrationInterface, QueryRunner } from 'typeorm';
import { seedPlannerTaskProcessPack } from '../../scheduler/seed/planner-task-process-pack.seed';

/**
 * Re-run the Planner Task Object Designer pack so enriched UAT field types
 * (lookups, enum labels, structured materials/predecessors) apply on
 * environments that already ran 0077. `seedPlannerTaskProcessPack` now
 * UPDATEs existing `config_object_fields` (not insert-once only).
 */
export class ReseedPlannerTaskProcessPackFields1720000000080
  implements MigrationInterface
{
  name = 'ReseedPlannerTaskProcessPackFields1720000000080';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await seedPlannerTaskProcessPack(queryRunner);
  }

  public async down(): Promise<void> {
    // Intentionally no-op: enriched fields/views may already be in use.
  }
}
