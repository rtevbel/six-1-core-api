import { getPlannerTaskFields } from './planner-task-fields';
import {
  buildPlannerTaskOdValidationJson,
  mapPlannerTaskOdFieldType,
} from './planner-task-od-field-map';

describe('planner-task-od-field-map', () => {
  const byKey = Object.fromEntries(
    getPlannerTaskFields().map((f) => [f.fieldKey, f]),
  );

  it('maps project lookup to select + lookup authoring', () => {
    const mapped = mapPlannerTaskOdFieldType(byKey.projectId);
    const validation = buildPlannerTaskOdValidationJson(byKey.projectId);
    expect(mapped.fieldType).toBe('select');
    expect(validation._six1LookupSelectAuthoring).toMatchObject({
      dataRef: 'planner.requirement.projects',
      valueKey: 'projectId',
      labelKey: 'name',
      searchable: true,
    });
    expect(validation['x-plannerPath']).toBe('projectId');
  });

  it('maps enums to select with x-enumLabels', () => {
    const mapped = mapPlannerTaskOdFieldType(byKey.planningPhase);
    const validation = buildPlannerTaskOdValidationJson(byKey.planningPhase);
    expect(mapped.fieldType).toBe('select');
    expect(validation.enum).toContain('plan');
    expect(validation['x-enumLabels']).toMatchObject({ plan: 'Planning' });
  });

  it('maps multi_lookup to select with multi:true', () => {
    const mapped = mapPlannerTaskOdFieldType(byKey.partnerRecordKeys);
    const validation = buildPlannerTaskOdValidationJson(
      byKey.partnerRecordKeys,
    );
    expect(mapped.fieldType).toBe('select');
    expect(
      (validation._six1LookupSelectAuthoring as { multi?: boolean }).multi,
    ).toBe(true);
  });

  it('maps materials to json with qty item schema', () => {
    const mapped = mapPlannerTaskOdFieldType(byKey.requiredMaterials);
    const validation = buildPlannerTaskOdValidationJson(
      byKey.requiredMaterials,
    );
    expect(mapped.fieldType).toBe('json');
    expect(validation.items).toMatchObject({
      required: ['recordKey', 'qty'],
    });
  });

  it('maps notes to textarea', () => {
    expect(mapPlannerTaskOdFieldType(byKey.notes).fieldType).toBe('textarea');
  });
});
