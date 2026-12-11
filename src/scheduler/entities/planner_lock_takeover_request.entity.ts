import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type PlannerTakeoverStatus =
  | 'pending'
  | 'approved'
  | 'denied'
  | 'expired'
  | 'cancelled';

@Entity('planner_lock_takeover_requests')
export class PlannerLockTakeoverRequestEntity {
  @PrimaryGeneratedColumn({ name: 'id', type: 'bigint', unsigned: true })
  id!: number;

  @Index('idx_planner_takeover_tenant_scenario')
  @Column({ name: 'tenant_id', type: 'bigint', unsigned: true })
  tenantId!: number;

  @Column({ name: 'schedule_scenario_id', type: 'bigint', unsigned: true })
  scheduleScenarioId!: number;

  @Column({ name: 'planned_task_id', type: 'bigint', unsigned: true })
  plannedTaskId!: number;

  @Column({ name: 'requester_user_id', type: 'int', unsigned: true })
  requesterUserId!: number;

  @Column({ name: 'requester_home_tenant_id', type: 'bigint', unsigned: true })
  requesterHomeTenantId!: number;

  @Column({ name: 'holder_user_id', type: 'int', unsigned: true })
  holderUserId!: number;

  @Column({
    name: 'status',
    type: 'enum',
    enum: ['pending', 'approved', 'denied', 'expired', 'cancelled'],
    default: 'pending',
  })
  status!: PlannerTakeoverStatus;

  @CreateDateColumn({
    name: 'created_at',
    type: 'datetime',
    precision: 6,
  })
  createdAt!: Date;

  @Column({
    name: 'resolved_at',
    type: 'datetime',
    precision: 6,
    nullable: true,
  })
  resolvedAt!: Date | null;

  @Column({
    name: 'resolved_by',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  resolvedBy!: number | null;
}
