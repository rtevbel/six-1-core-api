import {
  CUSTOMER_INTAKE_OBJECT_TYPE,
  CUSTOMER_ONBOARDING_DP_A_NAME,
  CUSTOMER_ONBOARDING_TEMPLATE_SET_KEY,
  EXECUTION_WORK_OBJECT_TYPE,
  HANDOVER_CHECKLIST_OBJECT_TYPE,
  PACK_PUBLISH_TENANT_IDENTIFIER,
  PREPARATION_MATERIALS_OBJECT_TYPE,
  PROJECT_REQUIREMENTS_OBJECT_TYPE,
  PROJECT_SETUP_EXECUTION_DP_B_NAME,
  SITE_SURVEY_OBJECT_TYPE,
} from './customer-onboarding-pack.constants';

describe('customer onboarding pack identifiers', () => {
  it('keeps object types, template names, and set key free of client prefixes', () => {
    const identifiers = [
      CUSTOMER_ONBOARDING_TEMPLATE_SET_KEY,
      CUSTOMER_INTAKE_OBJECT_TYPE,
      PROJECT_REQUIREMENTS_OBJECT_TYPE,
      SITE_SURVEY_OBJECT_TYPE,
      PREPARATION_MATERIALS_OBJECT_TYPE,
      EXECUTION_WORK_OBJECT_TYPE,
      HANDOVER_CHECKLIST_OBJECT_TYPE,
      CUSTOMER_ONBOARDING_DP_A_NAME,
      PROJECT_SETUP_EXECUTION_DP_B_NAME,
    ];

    for (const value of identifiers) {
      expect(value.toLowerCase()).not.toMatch(/deboer|de boer/);
    }
  });

  it('uses the publish tenant only as the seed target', () => {
    expect(PACK_PUBLISH_TENANT_IDENTIFIER).toBe('deboer-bouw');
  });
});
