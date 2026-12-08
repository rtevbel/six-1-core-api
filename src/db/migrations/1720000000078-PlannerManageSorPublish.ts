import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Manage → SoR publish foundations:
 * - planner_guests + planner_guest_grants
 * - Rebind Manage OD objects: project/person/team/equipment → sor_bound;
 *   material stays standalone; partner stays standalone (guest publishes to planner_guests)
 */
export class PlannerManageSorPublish1720000000078 implements MigrationInterface {
  name = 'PlannerManageSorPublish1720000000078';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`planner_guests\` (
        \`planner_guest_id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`tenant_id\` BIGINT UNSIGNED NOT NULL,
        \`name\` VARCHAR(255) NOT NULL,
        \`contact_email\` VARCHAR(255) NULL,
        \`discipline\` VARCHAR(128) NULL,
        \`status\` ENUM('ready', 'committed', 'at_risk') NOT NULL DEFAULT 'ready',
        \`meta_json\` JSON NULL,
        \`created_by\` BIGINT UNSIGNED NULL,
        \`updated_by\` BIGINT UNSIGNED NULL,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`planner_guest_id\`),
        INDEX \`planner_guests_tenant_id\` (\`tenant_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`planner_guest_grants\` (
        \`planner_guest_grant_id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`tenant_id\` BIGINT UNSIGNED NOT NULL,
        \`planner_guest_id\` BIGINT UNSIGNED NOT NULL,
        \`project_id\` BIGINT UNSIGNED NULL,
        \`task_id\` BIGINT UNSIGNED NULL,
        \`permission_level\` ENUM('view', 'edit', 'assign', 'manage') NOT NULL DEFAULT 'view',
        \`valid_from\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`valid_until\` DATETIME(6) NULL,
        \`grant_status\` ENUM('pending', 'active', 'revoked') NOT NULL DEFAULT 'active',
        \`created_by\` BIGINT UNSIGNED NULL,
        \`updated_by\` BIGINT UNSIGNED NULL,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`planner_guest_grant_id\`),
        INDEX \`planner_guest_grants_tenant_id\` (\`tenant_id\`),
        INDEX \`planner_guest_grants_guest_id\` (\`planner_guest_id\`),
        CONSTRAINT \`fk_planner_guest_grants_guest\`
          FOREIGN KEY (\`planner_guest_id\`) REFERENCES \`planner_guests\` (\`planner_guest_id\`)
          ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    const bindings: Array<{ objectType: string; mode: string; sor: string | null }> =
      [
        {
          objectType: 'planner_manage_project',
          mode: 'sor_bound',
          sor: 'projects',
        },
        {
          objectType: 'planner_manage_person',
          mode: 'sor_bound',
          sor: 'resources',
        },
        {
          objectType: 'planner_manage_team',
          mode: 'sor_bound',
          sor: 'tenant_teams',
        },
        {
          objectType: 'planner_manage_equipment',
          mode: 'sor_bound',
          sor: 'resources',
        },
        {
          objectType: 'planner_manage_material',
          mode: 'standalone',
          sor: null,
        },
        {
          objectType: 'planner_manage_partner',
          mode: 'standalone',
          sor: null,
        },
      ];

    for (const b of bindings) {
      if (b.sor) {
        await queryRunner.query(
          `
          UPDATE config_objects
             SET binding_mode = ?,
                 sor_table_name = ?,
                 updated_at = NOW(6)
           WHERE object_type = ?
             AND config_template_set_id IN (
               SELECT config_template_set_id FROM config_template_sets
                WHERE \`key\` = 'planner_manage'
             )
          `,
          [b.mode, b.sor, b.objectType],
        );
      } else {
        await queryRunner.query(
          `
          UPDATE config_objects
             SET binding_mode = 'standalone',
                 sor_table_name = NULL,
                 updated_at = NOW(6)
           WHERE object_type = ?
             AND config_template_set_id IN (
               SELECT config_template_set_id FROM config_template_sets
                WHERE \`key\` = 'planner_manage'
             )
          `,
          [b.objectType],
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`planner_guest_grants\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`planner_guests\``);

    await queryRunner.query(`
      UPDATE config_objects
         SET binding_mode = 'standalone',
             sor_table_name = NULL,
             updated_at = NOW(6)
       WHERE object_type IN (
         'planner_manage_project',
         'planner_manage_person',
         'planner_manage_team',
         'planner_manage_equipment',
         'planner_manage_material',
         'planner_manage_partner'
       )
         AND config_template_set_id IN (
           SELECT config_template_set_id FROM config_template_sets
            WHERE \`key\` = 'planner_manage'
         )
    `);
  }
}
