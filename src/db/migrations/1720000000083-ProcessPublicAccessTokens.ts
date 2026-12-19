import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase C — token-scoped public process runner (customer onboarding Step 1 and similar).
 */
export class ProcessPublicAccessTokens1720000000083
  implements MigrationInterface
{
  name = 'ProcessPublicAccessTokens1720000000083';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`process_public_access_tokens\` (
        \`process_public_access_token_id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`tenant_id\` BIGINT UNSIGNED NOT NULL,
        \`process_instance_id\` BIGINT UNSIGNED NOT NULL,
        \`token_hash\` VARCHAR(128) NOT NULL,
        \`token_prefix\` VARCHAR(16) NOT NULL,
        \`allowed_step_instance_ids\` JSON NOT NULL,
        \`entry_source\` VARCHAR(64) NOT NULL DEFAULT 'public',
        \`status\` ENUM('active', 'revoked', 'consumed', 'expired') NOT NULL DEFAULT 'active',
        \`expires_at\` DATETIME(6) NOT NULL,
        \`revoked_at\` DATETIME(6) NULL,
        \`consumed_at\` DATETIME(6) NULL,
        \`created_by\` BIGINT UNSIGNED NOT NULL,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`process_public_access_token_id\`),
        UNIQUE KEY \`uq_ppat_token_hash\` (\`token_hash\`),
        KEY \`idx_ppat_tenant_id\` (\`tenant_id\`),
        KEY \`idx_ppat_process_instance_id\` (\`process_instance_id\`),
        KEY \`idx_ppat_status_expires\` (\`status\`, \`expires_at\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`process_public_access_tokens\``,
    );
  }
}
