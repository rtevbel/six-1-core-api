import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Persist planner Person or team picks when the assignee is a tenant team.
 */
export class PlannerPlannedTaskTeamId1720000000090
  implements MigrationInterface
{
  name = 'PlannerPlannedTaskTeamId1720000000090';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasColumn = await queryRunner.hasColumn(
      'scenario_planned_tasks',
      'team_id',
    );
    if (!hasColumn) {
      await queryRunner.query(`
        ALTER TABLE \`scenario_planned_tasks\`
        ADD COLUMN \`team_id\` BIGINT UNSIGNED NULL AFTER \`task_id\`
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasColumn = await queryRunner.hasColumn(
      'scenario_planned_tasks',
      'team_id',
    );
    if (hasColumn) {
      await queryRunner.query(`
        ALTER TABLE \`scenario_planned_tasks\`
        DROP COLUMN \`team_id\`
      `);
    }
  }
}
