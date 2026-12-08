import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { PlannerGuestEntity } from './planner_guest.entity';

export type PlannerGuestGrantPermission = 'view' | 'edit' | 'assign' | 'manage';
export type PlannerGuestGrantStatus = 'pending' | 'active' | 'revoked';

/**
 * Project/task-scoped grants for guest partners (parallel to shared_* for company partners).
 */
@Entity('planner_guest_grants')
export class PlannerGuestGrantEntity {
  @PrimaryGeneratedColumn({
    name: 'planner_guest_grant_id',
    type: 'bigint',
    unsigned: true,
  })
  plannerGuestGrantId!: number;

  @Column({ name: 'tenant_id', type: 'bigint', unsigned: true })
  @Index('planner_guest_grants_tenant_id')
  tenantId!: number;

  @Column({ name: 'planner_guest_id', type: 'bigint', unsigned: true })
  @Index('planner_guest_grants_guest_id')
  plannerGuestId!: number;

  @Column({
    name: 'project_id',
    type: 'bigint',
    unsigned: true,
    nullable: true,
  })
  projectId!: number | null;

  @Column({
    name: 'task_id',
    type: 'bigint',
    unsigned: true,
    nullable: true,
  })
  taskId!: number | null;

  @Column({
    name: 'permission_level',
    type: 'enum',
    enum: ['view', 'edit', 'assign', 'manage'],
    default: 'view',
  })
  permissionLevel!: PlannerGuestGrantPermission;

  @Column({
    name: 'valid_from',
    type: 'datetime',
    precision: 6,
    default: () => 'CURRENT_TIMESTAMP(6)',
  })
  validFrom!: Date;

  @Column({
    name: 'valid_until',
    type: 'datetime',
    precision: 6,
    nullable: true,
  })
  validUntil!: Date | null;

  @Column({
    name: 'grant_status',
    type: 'enum',
    enum: ['pending', 'active', 'revoked'],
    default: 'active',
  })
  grantStatus!: PlannerGuestGrantStatus;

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

  @ManyToOne(() => PlannerGuestEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'planner_guest_id' })
  guest!: PlannerGuestEntity;
}
