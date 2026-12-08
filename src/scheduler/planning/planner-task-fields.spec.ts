import {
  getPlannerTaskFields,
  PLANNER_TASK_LEGACY_FIELD_KEYS,
} from './planner-task-fields';

describe('planner-task-fields', () => {
  const fields = getPlannerTaskFields();
  const byKey = Object.fromEntries(fields.map((f) => [f.fieldKey, f]));

  it('replaces bare project uuid with projectId lookup', () => {
    expect(byKey.projectId).toMatchObject({
      dataType: 'lookup',
      required: true,
      path: 'projectId',
    });
    expect(byKey.projectId.lookupSelect?.dataRef).toBe(
      'planner.requirement.projects',
    );
    expect(byKey.projectRecordKey).toBeUndefined();
    expect(PLANNER_TASK_LEGACY_FIELD_KEYS).toContain('projectRecordKey');
  });

  it('uses person/team lookup instead of integer', () => {
    expect(byKey.tenantUserId.dataType).toBe('lookup');
    expect(byKey.tenantUserId.lookupSelect?.dataRef).toBe('planner.assignees');
  });

  it('exposes enum display labels for UAT copy', () => {
    expect(byKey.planningPhase.enumLabels?.plan).toBe('Planning');
    expect(byKey.planningStatus.enumLabels?.work_queue).toBe('Work queue');
    expect(byKey.planningKind.enumLabels?.external).toBe(
      'Work block — external partner',
    );
  });

  it('uses multi_lookup for partners and equipment', () => {
    expect(byKey.partnerRecordKeys.dataType).toBe('multi_lookup');
    expect(byKey.partnerRecordKeys.lookupSelect?.multi).toBe(true);
    expect(byKey.assignedEquipmentRecordKeys.dataType).toBe('multi_lookup');
  });

  it('structures materials with qty and predecessors with dep type', () => {
    expect(byKey.requiredMaterials.dataType).toBe('structured_json');
    expect(byKey.requiredMaterials.jsonItemSchema?.required).toEqual(
      expect.arrayContaining(['recordKey', 'qty']),
    );
    expect(byKey.predecessors.dataType).toBe('structured_json');
    expect(
      (byKey.predecessors.jsonItemSchema?.properties as { dependencyType?: { enum?: string[] } })
        ?.dependencyType?.enum,
    ).toEqual(['FS', 'SS', 'FF', 'SF']);
  });

  it('uses textarea for notes', () => {
    expect(byKey.notes.dataType).toBe('text_long');
  });
});
