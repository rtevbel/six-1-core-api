import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('planner_item_comments')
export class PlannerItemCommentEntity {
  @PrimaryGeneratedColumn({ name: 'id', type: 'bigint', unsigned: true })
  id!: number;

  @Index('idx_planner_item_comments_tenant_scenario')
  @Column({ name: 'tenant_id', type: 'bigint', unsigned: true })
  tenantId!: number;

  @Column({ name: 'schedule_scenario_id', type: 'bigint', unsigned: true })
  scheduleScenarioId!: number;

  @Column({
    name: 'planned_task_id',
    type: 'bigint',
    unsigned: true,
    nullable: true,
  })
  plannedTaskId!: number | null;

  @Column({ name: 'author_user_id', type: 'int', unsigned: true })
  authorUserId!: number;

  @Column({ name: 'author_home_tenant_id', type: 'bigint', unsigned: true })
  authorHomeTenantId!: number;

  @Column({ name: 'body', type: 'text' })
  body!: string;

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

  @DeleteDateColumn({
    name: 'deleted_at',
    type: 'datetime',
    precision: 6,
    nullable: true,
  })
  deletedAt!: Date | null;
}
