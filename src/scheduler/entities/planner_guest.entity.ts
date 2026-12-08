import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Thin SoR for Planner guest partners (no SIX-1 tenant).
 * Guest Portal auth attaches later; Planning uses this id for grants/assign.
 */
@Entity('planner_guests')
export class PlannerGuestEntity {
  @PrimaryGeneratedColumn({
    name: 'planner_guest_id',
    type: 'bigint',
    unsigned: true,
  })
  plannerGuestId!: number;

  @Column({ name: 'tenant_id', type: 'bigint', unsigned: true })
  @Index('planner_guests_tenant_id')
  tenantId!: number;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name!: string;

  @Column({
    name: 'contact_email',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  contactEmail!: string | null;

  @Column({
    name: 'discipline',
    type: 'varchar',
    length: 128,
    nullable: true,
  })
  discipline!: string | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: ['ready', 'committed', 'at_risk'],
    default: 'ready',
  })
  status!: 'ready' | 'committed' | 'at_risk';

  @Column({ name: 'meta_json', type: 'json', nullable: true })
  metaJson!: Record<string, unknown> | null;

  @Column({
    name: 'created_by',
    type: 'bigint',
    unsigned: true,
    nullable: true,
  })
  createdBy!: number | null;

  @Column({
    name: 'updated_by',
    type: 'bigint',
    unsigned: true,
    nullable: true,
  })
  updatedBy!: number | null;

  /** Guest Portal invite token (opaque). Null until invite issued. */
  @Column({
    name: 'invite_token',
    type: 'varchar',
    length: 64,
    nullable: true,
    unique: true,
  })
  inviteToken!: string | null;

  @Column({
    name: 'invite_expires_at',
    type: 'datetime',
    precision: 6,
    nullable: true,
  })
  inviteExpiresAt!: Date | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'datetime',
    precision: 6,
  })
  createdAt!: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'datetime',
    precision: 6,
  })
  updatedAt!: Date;
}
