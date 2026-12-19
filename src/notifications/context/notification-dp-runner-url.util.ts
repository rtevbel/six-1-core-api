/**
 * Builds the FE DP Runner Shell path (staff deep link).
 * Shape: /dp-runner/{processInstanceId}?step={stepInstanceId}
 */
export function buildDpRunnerPath(
  processInstanceId: number,
  stepInstanceId?: number | null,
): string {
  const path = `/dp-runner/${processInstanceId}`;
  if (stepInstanceId != null && Number.isFinite(stepInstanceId) && stepInstanceId > 0) {
    return `${path}?step=${stepInstanceId}`;
  }
  return path;
}
