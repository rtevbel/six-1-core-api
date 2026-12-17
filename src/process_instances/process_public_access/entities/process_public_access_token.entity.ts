import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ProcessPublicAccessTokenStatus =
  | 'active'
  | 'revoked'
  | 'consumed'
  | 'expired';

/**
 * Token-scoped public access to a process instance (Phase C — public Step 1).
 * Gateway passes the raw token; core validates scope, TTL, and allowed steps.
 */
@Entity('process_public_access_tokens')
export class ProcessPublicAccessTokenEntity {
  @PrimaryGeneratedColumn({
    name: 'process_public_access_token_id',
    type: 'bigint',
    unsigned: true,
  })
  processPublicAccessTokenId!: number;

  @Column({
    name: 'tenant_id',
    type: 'bigint',
    unsigned: true,
    nullable: false,
  })
  @Index('idx_ppat_tenant_id')
  tenantId!: number;

  @Column({
    name: 'process_instance_id',
    type: 'bigint',
    unsigned: true,
    nullable: false,
  })
  @Index('idx_ppat_process_instance_id')
  processInstanceId!: number;

  @Column({
    name: 'token_hash',
    type: 'varchar',
    length: 128,
    nullable: false,
    unique: true,
  })
  tokenHash!: string;

  @Column({
    name: 'token_prefix',
    type: 'varchar',
    length: 16,
    nullable: false,
  })
  tokenPrefix!: string;

  @Column({
    name: 'allowed_step_instance_ids',
    type: 'json',
    nullable: false,
  })
  allowedStepInstanceIds!: number[];

  @Column({
    name: 'entry_source',
    type: 'varchar',
    length: 64,
    nullable: false,
    default: 'public',
  })
  entrySource!: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: ['active', 'revoked', 'consumed', 'expired'],
    default: 'active',
  })
  status!: ProcessPublicAccessTokenStatus;

  @Column({
    name: 'expires_at',
    type: 'datetime',
    precision: 6,
    nullable: false,
  })
  expiresAt!: Date;

  @Column({
    name: 'revoked_at',
    type: 'datetime',
    precision: 6,
    nullable: true,
  })
  revokedAt!: Date | null;

  @Column({
    name: 'consumed_at',
    type: 'datetime',
    precision: 6,
    nullable: true,
  })
  consumedAt!: Date | null;

  @Column({
    name: 'created_by',
    type: 'bigint',
    unsigned: true,
    nullable: false,
  })
  createdBy!: number;

  @CreateDateColumn({
    name: 'created_at',
    type: 'datetime',
    precision: 6,
    default: () => 'CURRENT_TIMESTAMP(6)',
  })
  createdAt!: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'datetime',
    precision: 6,
    default: () => 'CURRENT_TIMESTAMP(6)',
    onUpdate: 'CURRENT_TIMESTAMP(6)',
  })
  updatedAt!: Date;
}
