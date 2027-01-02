---
name: edge-check-basic
description: EDGE-check basic (Feature Success Validation) - success criteria, baseline, post-deployment benchmark, completion gate and completion report for a feature. Use when the user asks for "EDGE-check basic".
---

# EDGE-check basic

# Feature Success Validation

## 1. Core Principle

A feature must not be considered complete merely because it has been implemented, deployed, or passed functional tests.

Completion requires evidence that the deployed feature meets its predefined success criteria, performs adequately, and does not introduce material regressions.

## 2. Mandatory Reference Review

Before defining success criteria, inspect:

- Feature requirements and intended user outcomes.
- `SLOP.md` and applicable project performance standards.
- Known error documentation, historical incidents, and previously identified bottlenecks.
- Relevant architecture, existing implementation, and dependencies.
- Available production metrics and historical benchmarks.

Do not assume the contents of unavailable references. Explicitly identify missing evidence.

## 3. Define Success Criteria

Before implementation, establish measurable and verifiable success criteria covering all relevant dimensions:

- **Functionality:** Whether the feature delivers the intended outcome.
- **Correctness:** Whether outputs and data are accurate and consistent.
- **Performance:** Whether response times, processing times, and user-facing interactions meet acceptable thresholds.
- **Reliability:** Whether the feature operates consistently under representative usage conditions.
- **Resource efficiency:** Whether CPU, memory, database, network, and other resource consumption remain acceptable.
- **Regression:** Whether existing functionality and performance remain unaffected.
- **Known errors:** Whether relevant previously documented problems remain resolved.

For every applicable criterion, define:

| Field | Requirement |
|---|---|
| Metric | What must be measured |
| Baseline | Existing measured performance, where available |
| Target | Required outcome or acceptable threshold |
| Source | Evidence supporting the target |
| Validation method | How the measurement will be performed |
| Pass condition | What constitutes success |

Derive targets from project standards, verified baselines, explicit requirements, and documented operational constraints.

Do not introduce arbitrary thresholds or modify success criteria retrospectively to accommodate unfavorable results.

## 4. Establish the Baseline

Before making changes, benchmark the existing system wherever applicable.

Identify the affected user journeys, services, queries, and processing paths.

Record the environment, workload, data volume, and measurement method so that post-deployment results remain comparable.

If a baseline cannot be obtained, explicitly disclose the limitation.

## 5. Post-Deployment Benchmarking

After deployment, validate the actual deployed feature rather than relying solely on local tests or successful deployment status.

- Execute the affected end-to-end user journeys.
- Measure actual performance under representative usage conditions.
- Compare frontend and backend performance where applicable.
- Inspect relevant logs, errors, and resource utilization.
- Repeat applicable regression tests.
- Recheck relevant known errors.
- Compare measured results against both the baseline and predefined success criteria.

A successful API response does not, by itself, establish satisfactory user-facing performance.

## 6. Completion Gate

Classify each criterion as:

- **PASS:** Verified and meets the predefined target.
- **FAIL:** Verified but does not meet the target.
- **INCONCLUSIVE:** Insufficient evidence to determine the result.
- **NOT TESTED:** Validation has not been performed.

If a mandatory criterion fails, investigate the underlying cause, implement corrective changes, redeploy, and benchmark again.

Do not mark the feature as complete while mandatory criteria remain failed or unverified.

Do not weaken functionality, correctness, or validation coverage merely to achieve a performance target.

## 7. Mandatory Completion Report

Provide the following evidence before declaring the feature complete:

| Success criterion | Baseline | Target | Actual result | Status | Evidence |
|---|---|---|---|---|---|

Additionally, report:

- Relevant SLOP requirements reviewed.
- Known errors and regressions verified.
- Outstanding issues or measurement limitations.
- Overall completion verdict.

The final verdict must distinguish between **Implemented**, **Deployed**, and **Validated**.

## 8. System-Wide Impact Discovery and Regression Validation

Do not limit success criteria to the requested feature or explicitly mentioned functionality.

Before implementation, independently investigate the potential impact of the proposed changes across the existing system.

### Impact Discovery

Identify:

- Existing features that share affected components, services, APIs, data sources, or business logic.
- Direct and indirect dependencies.
- Shared resources and potential performance bottlenecks.
- Less-visible functionality, background processes, scheduled jobs, and integrations.
- Existing functionality that could be unintentionally affected despite being outside the original implementation scope.

Do not assume that the absence of an explicitly documented dependency means there is no dependency. Inspect the actual codebase, architecture, configuration, and runtime behavior.

### Expanded Success Criteria

Include the following in the overall success criteria:

1. **Feature success:** The requested feature operates as intended.
2. **Regression prevention:** Existing functionality continues to operate correctly.
3. **Performance preservation:** Existing user journeys and system processes do not experience unacceptable performance degradation.
4. **Dependency integrity:** Shared components and dependent features remain operational.
5. **System stability:** The change does not introduce unintended errors, resource contention, or operational issues.

### Post-Deployment Validation

Perform impact-based regression testing across both the modified feature and the existing functionality identified during impact discovery.

Report untested dependencies and coverage limitations explicitly.

A feature must not be declared complete solely because its own success criteria have been achieved. Completion also requires evidence that the change has not introduced unacceptable regressions elsewhere in the system.
