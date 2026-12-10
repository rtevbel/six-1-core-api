import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 2 human collab (Slice A + B):
 * - Seed scheduler.collab.* permissions + partner planner roles
 * - Attach collab perms to host roles 1–2
 * - Tables: planner_item_locks, planner_item_comments
 */
export class PlannerHumanCollab1720000000081 implements MigrationInterface {
  name = 'PlannerHumanCollab1720000000081';

  private readonly permissions: Array<{
    id: number;
    name: string;
    description: string;
  }> = [
    {
      id: 120,
      name: 'scheduler.collab.comment',
      description: 'Create and soft-delete own Planner item comments',
    },
    {
      id: 121,
      name: 'scheduler.collab.lock',
      description: 'Acquire and heartbeat Planner item edit leases',
    },
    {
      id: 122,
      name: 'scheduler.collab.lock_override',
      description: 'Override (steal) Planner item edit leases',
    },
    {
      id: 123,
      name: 'scheduler.collab.takeover_resolve',
      description: 'Approve or deny Planner lock takeover requests',
    },
  ];

  private readonly partnerRoles: Array<{
    id: number;
    name: string;
    description: string;
    permissionNames: string[];
  }> = [
    {
      id: 130,
      name: 'Partner Planner Viewer',
      description: 'Read Planner scenarios in grant scope',
      permissionNames: ['scheduler.read'],
    },
    {
      id: 131,
      name: 'Partner Planner Commenter',
      description: 'Read and comment on Planner items in grant scope',
      permissionNames: ['scheduler.read', 'scheduler.collab.comment'],
    },
    {
      id: 132,
      name: 'Partner Planner Editor',
      description:
        'Read, comment, and edit (with item locks) Planner items in grant scope',
      permissionNames: [
        'scheduler.read',
        'scheduler.collab.comment',
        'scheduler.collab.lock',
      ],
    },
  ];

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const seed of this.permissions) {
      await queryRunner.query(
        `
        INSERT INTO \`permissions\`
          (\`permission_id\`, \`status_id\`, \`created_by\`, \`updated_by\`, \`created_at\`, \`updated_at\`)
        SELECT ?, 1, 1, 0, CURRENT_TIMESTAMP(6), CURRENT_TIMESTAMP(6)
        FROM DUAL
        WHERE NOT EXISTS (
          SELECT 1 FROM \`permission_descriptions\`
          WHERE \`name\` = ? AND \`language_id\` = 1
        )
          AND NOT EXISTS (
            SELECT 1 FROM \`permissions\` WHERE \`permission_id\` = ?
          )
        `,
        [seed.id, seed.name, seed.id],
      );

      await queryRunner.query(
        `
        INSERT INTO \`permission_descriptions\`
          (\`permission_id\`, \`language_id\`, \`name\`, \`description\`,
           \`permission_group\`, \`created_at\`, \`updated_at\`)
        SELECT p.\`permission_id\`, 1, ?, ?, 'Scheduler',
          CURRENT_TIMESTAMP(6), CURRENT_TIMESTAMP(6)
        FROM \`permissions\` p
        WHERE p.\`permission_id\` = ?
          AND NOT EXISTS (
            SELECT 1 FROM \`permission_descriptions\`
            WHERE \`name\` = ? AND \`language_id\` = 1
          )
        `,
        [seed.name, seed.description, seed.id, seed.name],
      );

      await queryRunner.query(
        `
        UPDATE \`permission_descriptions\`
        SET \`description\` = ?, \`permission_group\` = 'Scheduler'
        WHERE \`name\` = ? AND \`language_id\` = 1
        `,
        [seed.description, seed.name],
      );

      for (const roleId of [1, 2]) {
        await queryRunner.query(
          `
          INSERT INTO \`role_permissions\` (\`role_id\`, \`permission_id\`, \`created_at\`)
          SELECT ?, pd.\`permission_id\`, CURRENT_TIMESTAMP(6)
          FROM \`permission_descriptions\` pd
          WHERE pd.\`name\` = ? AND pd.\`language_id\` = 1
            AND NOT EXISTS (
              SELECT 1 FROM \`role_permissions\` rp
              WHERE rp.\`role_id\` = ? AND rp.\`permission_id\` = pd.\`permission_id\`
            )
          `,
          [roleId, seed.name, roleId],
        );
      }
    }

    for (const role of this.partnerRoles) {
      await queryRunner.query(
        `
        INSERT INTO \`roles\`
          (\`role_id\`, \`status_id\`, \`tenant_id\`, \`is_tenant_role\`,
           \`is_tenant_team_role\`, \`is_customer_role\`, \`created_at\`, \`updated_at\`)
        SELECT ?, 1, 0, 1, 0, 0, CURRENT_TIMESTAMP(6), CURRENT_TIMESTAMP(6)
        FROM DUAL
        WHERE NOT EXISTS (
          SELECT 1 FROM \`role_descriptions\`
          WHERE \`name\` = ? AND \`language_id\` = 1
        )
          AND NOT EXISTS (
            SELECT 1 FROM \`roles\` WHERE \`role_id\` = ?
          )
        `,
        [role.id, role.name, role.id],
      );

      await queryRunner.query(
        `
        INSERT INTO \`role_descriptions\`
          (\`role_id\`, \`language_id\`, \`name\`,
           \`description\`, \`created_at\`, \`updated_at\`)
        SELECT r.\`role_id\`, 1, ?, ?,
          CURRENT_TIMESTAMP(6), CURRENT_TIMESTAMP(6)
        FROM \`roles\` r
        WHERE r.\`role_id\` = ?
          AND NOT EXISTS (
            SELECT 1 FROM \`role_descriptions\`
            WHERE \`name\` = ? AND \`language_id\` = 1
          )
        `,
        [role.name, role.description, role.id, role.name],
      );

      for (const permName of role.permissionNames) {
        await queryRunner.query(
          `
          INSERT INTO \`role_permissions\` (\`role_id\`, \`permission_id\`, \`created_at\`)
          SELECT r.\`role_id\`, pd.\`permission_id\`, CURRENT_TIMESTAMP(6)
          FROM \`roles\` r
          INNER JOIN \`role_descriptions\` rd
            ON rd.\`role_id\` = r.\`role_id\` AND rd.\`language_id\` = 1
          INNER JOIN \`permission_descriptions\` pd
            ON pd.\`name\` = ? AND pd.\`language_id\` = 1
          WHERE rd.\`name\` = ?
            AND NOT EXISTS (
              SELECT 1 FROM \`role_permissions\` rp
              WHERE rp.\`role_id\` = r.\`role_id\`
                AND rp.\`permission_id\` = pd.\`permission_id\`
            )
          `,
          [permName, role.name],
        );
      }
    }

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`planner_item_locks\` (
        \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`tenant_id\` BIGINT UNSIGNED NOT NULL COMMENT 'Host tenant',
        \`schedule_scenario_id\` BIGINT UNSIGNED NOT NULL,
        \`planned_task_id\` BIGINT UNSIGNED NOT NULL,
        \`holder_user_id\` INT UNSIGNED NOT NULL,
        \`holder_home_tenant_id\` BIGINT UNSIGNED NOT NULL,
        \`mode\` ENUM('exclusive') NOT NULL DEFAULT 'exclusive',
        \`client_id\` VARCHAR(64) NOT NULL,
        \`revision_at_acquire\` INT UNSIGNED NULL,
        \`acquired_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`expires_at\` DATETIME(6) NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_planner_item_lock_scenario_task\`
          (\`schedule_scenario_id\`, \`planned_task_id\`),
        KEY \`idx_planner_item_locks_tenant_scenario\`
          (\`tenant_id\`, \`schedule_scenario_id\`),
        KEY \`idx_planner_item_locks_expires\` (\`expires_at\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`planner_item_comments\` (
        \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`tenant_id\` BIGINT UNSIGNED NOT NULL COMMENT 'Host tenant',
        \`schedule_scenario_id\` BIGINT UNSIGNED NOT NULL,
        \`planned_task_id\` BIGINT UNSIGNED NULL,
        \`author_user_id\` INT UNSIGNED NOT NULL,
        \`author_home_tenant_id\` BIGINT UNSIGNED NOT NULL,
        \`body\` TEXT NOT NULL,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
          ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_planner_item_comments_tenant_scenario\`
          (\`tenant_id\`, \`schedule_scenario_id\`),
        KEY \`idx_planner_item_comments_task_created\`
          (\`schedule_scenario_id\`, \`planned_task_id\`, \`created_at\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`planner_item_comments\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`planner_item_locks\``);

    for (const role of this.partnerRoles) {
      await queryRunner.query(
        `
        DELETE rp FROM \`role_permissions\` rp
        INNER JOIN \`role_descriptions\` rd
          ON rd.\`role_id\` = rp.\`role_id\` AND rd.\`language_id\` = 1
        WHERE rd.\`name\` = ?
        `,
        [role.name],
      );
      await queryRunner.query(
        `
        DELETE FROM \`role_descriptions\`
        WHERE \`name\` = ? AND \`language_id\` = 1
        `,
        [role.name],
      );
      await queryRunner.query(
        `
        DELETE FROM \`roles\`
        WHERE \`role_id\` = ?
          AND NOT EXISTS (
            SELECT 1 FROM \`role_descriptions\` WHERE \`role_id\` = ?
          )
        `,
        [role.id, role.id],
      );
    }

    for (const seed of this.permissions) {
      await queryRunner.query(
        `
        DELETE rp FROM \`role_permissions\` rp
        INNER JOIN \`permission_descriptions\` pd
          ON pd.\`permission_id\` = rp.\`permission_id\`
        WHERE pd.\`name\` = ? AND pd.\`language_id\` = 1
          AND rp.\`role_id\` IN (1, 2)
        `,
        [seed.name],
      );
      await queryRunner.query(
        `
        DELETE FROM \`permission_descriptions\`
        WHERE \`name\` = ? AND \`language_id\` = 1
          AND \`permission_id\` = ?
        `,
        [seed.name, seed.id],
      );
      await queryRunner.query(
        `
        DELETE FROM \`permissions\`
        WHERE \`permission_id\` = ?
          AND NOT EXISTS (
            SELECT 1 FROM \`permission_descriptions\`
            WHERE \`permission_id\` = ?
          )
        `,
        [seed.id, seed.id],
      );
    }
  }
}
