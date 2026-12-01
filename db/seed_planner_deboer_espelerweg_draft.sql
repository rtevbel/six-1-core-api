--
-- Planner demo: Espelerweg Construction Plan (draft) for De Boer tenant
-- Source: client Gantt (Jan–Oct 2027) + supplier deliveries (weeks 5/8/10)
--
-- Prerequisites:
--   db/seed_client_deboer_emmeloord_demo_data.sql
--   Scheduler migrations (requirements / scenarios / planned / manage / phase)
--
-- Apply:
--   mysql … < db/seed_planner_deboer_espelerweg_draft.sql
--
-- Demo tip: Planner week scale · Jan–Oct 2027 · scenario "Espelerweg Baseline Draft"
--

SET @tenant_key := 'deboer-bouw';
SET @tz := 'Europe/Amsterdam';

SET @deboer_tid := (
  SELECT `tenant_id` FROM `tenants` WHERE `tenant_indentifier` = @tenant_key LIMIT 1
);
SET @tu_admin := (
  SELECT tu.`tenant_user_id`
  FROM `tenant_users` tu
  INNER JOIN `users` u ON u.`user_id` = tu.`user_id`
  WHERE tu.`tenant_id` = @deboer_tid
    AND u.`email` = 'deboer.admin@deboer.demo'
  LIMIT 1
);
SET @tu_site := (
  SELECT tu.`tenant_user_id`
  FROM `tenant_users` tu
  INNER JOIN `users` u ON u.`user_id` = tu.`user_id`
  WHERE tu.`tenant_id` = @deboer_tid
    AND u.`email` = 'deboer.site@deboer.demo'
  LIMIT 1
);
SET @tu_structure := (
  SELECT tu.`tenant_user_id`
  FROM `tenant_users` tu
  INNER JOIN `users` u ON u.`user_id` = tu.`user_id`
  WHERE tu.`tenant_id` = @deboer_tid
    AND u.`email` = 'deboer.structure@deboer.demo'
  LIMIT 1
);
SET @tu_finish := (
  SELECT tu.`tenant_user_id`
  FROM `tenant_users` tu
  INNER JOIN `users` u ON u.`user_id` = tu.`user_id`
  WHERE tu.`tenant_id` = @deboer_tid
    AND u.`email` = 'deboer.finish@deboer.demo'
  LIMIT 1
);

SET @p_kdv := (
  SELECT `project_id` FROM `projects`
  WHERE `tenant_id` = @deboer_tid AND `project_indentifier` = 'DBBO-KDV-ESPELERWEG'
  LIMIT 1
);

SET @res_site := (SELECT `resource_id` FROM `resources` WHERE `tenant_id` = @deboer_tid AND `name` = 'Sanne Visser' LIMIT 1);
SET @res_structure := (SELECT `resource_id` FROM `resources` WHERE `tenant_id` = @deboer_tid AND `name` = 'Mark Bakker' LIMIT 1);
SET @res_finish := (SELECT `resource_id` FROM `resources` WHERE `tenant_id` = @deboer_tid AND `name` = 'Lisa Jansen' LIMIT 1);

SET @t010 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-010' LIMIT 1);
SET @t011 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-011' LIMIT 1);
SET @t020 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-020' LIMIT 1);
SET @t030 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-030' LIMIT 1);
SET @t050 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-050' LIMIT 1);
SET @t060 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-060' LIMIT 1);
SET @t070 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-070' LIMIT 1);
SET @t080 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-080' LIMIT 1);
SET @t110 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-110' LIMIT 1);
SET @t121 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-121' LIMIT 1);
SET @t122 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-122' LIMIT 1);
SET @t150 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-150' LIMIT 1);
SET @t190 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-190' LIMIT 1);
SET @t200 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-200' LIMIT 1);
SET @t220 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-220' LIMIT 1);
SET @t221 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-221' LIMIT 1);
SET @t240 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-240' LIMIT 1);
SET @t250 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-250' LIMIT 1);
SET @t270 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-270' LIMIT 1);
SET @t280 := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-280' LIMIT 1);
SET @tdgf := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-DEL-GF' LIMIT 1);
SET @td1f := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-DEL-1F' LIMIT 1);
SET @td2f := (SELECT `task_id` FROM `tasks` WHERE `tenant_id` = @deboer_tid AND `task_indentifier` = 'KDV-DEL-2F' LIMIT 1);

SET @preflight_msg := CASE
  WHEN @deboer_tid IS NULL THEN 'MISSING tenant deboer-bouw — run seed_client_deboer_emmeloord_demo_data.sql first'
  WHEN @tu_admin IS NULL THEN 'MISSING deboer.admin@deboer.demo on deboer-bouw'
  WHEN @p_kdv IS NULL THEN 'MISSING project DBBO-KDV-ESPELERWEG'
  WHEN @t010 IS NULL OR @t280 IS NULL THEN 'MISSING core KDV WBS tasks'
  WHEN @tdgf IS NULL THEN 'MISSING supplier delivery tasks'
  ELSE NULL
END;

SELECT IFNULL(@preflight_msg, 'ok') AS preflight;

SET @signal_sql := IF(
  @preflight_msg IS NULL,
  'SELECT ''preflight ok'' AS status',
  CONCAT('SIGNAL SQLSTATE ''45000'' SET MESSAGE_TEXT = ', QUOTE(@preflight_msg))
);
PREPARE preflight_stmt FROM @signal_sql;
EXECUTE preflight_stmt;
DEALLOCATE PREPARE preflight_stmt;

SET @promote_policy := JSON_OBJECT(
  'promoteFrom', 'definitive_only',
  'inFlight', 'block',
  'scope', 'horizon_and_members_only',
  'outsideScopeLive', 'leave_untouched',
  'allowHardConflictOverride', FALSE,
  'archiveOtherDraftsOnPromote', FALSE,
  'includeTerminal', FALSE
);

-- ---------------------------------------------------------------------------
-- Requirement + scenarios
-- ---------------------------------------------------------------------------
INSERT INTO `scheduling_requirements` (
  `tenant_id`, `requirement_key`, `name`, `description`,
  `scope_type`, `primary_project_id`,
  `horizon_start_utc`, `horizon_end_utc`,
  `status`, `active_scenario_id`, `definitive_scenario_id`,
  `promote_policy`, `created_by`, `created_at`, `updated_at`
)
SELECT
  @deboer_tid,
  'espelerweg-construction-plan',
  'Espelerweg Construction Plan',
  'Nieuwbouw KDV Espelerweg — client plan gew. 23 sep 2026 + supplier deliveries',
  'project',
  @p_kdv,
  '2027-01-01 00:00:00.000000',
  '2027-10-31 23:59:59.000000',
  'open',
  NULL,
  NULL,
  @promote_policy,
  @tu_admin,
  NOW(6),
  NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `scheduling_requirements`
  WHERE `tenant_id` = @deboer_tid AND `requirement_key` = 'espelerweg-construction-plan'
);

SET @req_id := (
  SELECT `scheduling_requirement_id` FROM `scheduling_requirements`
  WHERE `tenant_id` = @deboer_tid AND `requirement_key` = 'espelerweg-construction-plan'
  LIMIT 1
);

UPDATE `scheduling_requirements`
SET
  `name` = 'Espelerweg Construction Plan',
  `description` = 'Nieuwbouw KDV Espelerweg — client plan gew. 23 sep 2026 + supplier deliveries',
  `scope_type` = 'project',
  `primary_project_id` = @p_kdv,
  `horizon_start_utc` = '2027-01-01 00:00:00.000000',
  `horizon_end_utc` = '2027-10-31 23:59:59.000000',
  `status` = 'open',
  `promote_policy` = @promote_policy,
  `updated_at` = NOW(6)
WHERE `scheduling_requirement_id` = @req_id;

INSERT INTO `schedule_scenarios` (
  `scheduling_requirement_id`, `tenant_id`, `name`, `notes`,
  `status`, `parent_scenario_id`, `revision`,
  `created_by`, `created_at`, `updated_at`
)
SELECT
  @req_id, @deboer_tid, 'Espelerweg Source', 'Archived parent for demo fork',
  'archived', NULL, 1,
  @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `schedule_scenarios`
  WHERE `scheduling_requirement_id` = @req_id AND `name` = 'Espelerweg Source'
);

SET @parent_scenario_id := (
  SELECT `schedule_scenario_id` FROM `schedule_scenarios`
  WHERE `scheduling_requirement_id` = @req_id AND `name` = 'Espelerweg Source'
  LIMIT 1
);

INSERT INTO `schedule_scenarios` (
  `scheduling_requirement_id`, `tenant_id`, `name`, `notes`,
  `status`, `parent_scenario_id`, `revision`,
  `created_by`, `created_at`, `updated_at`
)
SELECT
  @req_id, @deboer_tid, 'Espelerweg Baseline Draft',
  'Client demo draft — keep draft for Ready% / process checks',
  'draft', @parent_scenario_id, 1,
  @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `schedule_scenarios`
  WHERE `scheduling_requirement_id` = @req_id AND `name` = 'Espelerweg Baseline Draft'
);

SET @scenario_id := (
  SELECT `schedule_scenario_id` FROM `schedule_scenarios`
  WHERE `scheduling_requirement_id` = @req_id AND `name` = 'Espelerweg Baseline Draft'
  LIMIT 1
);

UPDATE `schedule_scenarios`
SET
  `parent_scenario_id` = @parent_scenario_id,
  `status` = 'draft',
  `notes` = 'Client demo draft — keep draft for Ready% / process checks',
  `updated_at` = NOW(6)
WHERE `schedule_scenario_id` = @scenario_id;

UPDATE `scheduling_requirements`
SET
  `active_scenario_id` = @scenario_id,
  `updated_at` = NOW(6)
WHERE `scheduling_requirement_id` = @req_id;

-- ---------------------------------------------------------------------------
-- Planned overlay helper pattern: upsert by (scenario, task)
-- Dates approximate ISO weeks from client Gantt (Europe/Amsterdam as UTC wall)
-- ---------------------------------------------------------------------------

-- 010 site setup W1
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t010,
  '2027-01-04 07:00:00.000000', '2027-01-08 16:00:00.000000', @tz,
  1, 'WBS 010', 1, 1, 40, 0, 'task', 'pre'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t010
);

-- 011 excavation W1-2
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t011,
  '2027-01-05 07:00:00.000000', '2027-01-15 16:00:00.000000', @tz,
  1, 'WBS 011', 1, 0, 20, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t011
);

-- 020 piling W2-3
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t020,
  '2027-01-11 07:00:00.000000', '2027-01-22 16:00:00.000000', @tz,
  1, 'WBS 020 — Heibedrijf', 1, 0, 10, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t020
);

-- 030 foundation W3-4
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t030,
  '2027-01-18 07:00:00.000000', '2027-01-29 16:00:00.000000', @tz,
  1, 'WBS 030', 1, 0, 10, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t030
);

-- 050 GF slab W5-6
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t050,
  '2027-02-01 07:00:00.000000', '2027-02-12 16:00:00.000000', @tz,
  1, 'WBS 050', 1, 0, 10, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t050
);

-- 060 steel W6-8
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t060,
  '2027-02-08 07:00:00.000000', '2027-02-26 16:00:00.000000', @tz,
  1, 'WBS 060 — Staalconstructie', 1, 0, 10, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t060
);

-- 070 kalkzandsteen GF
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t070,
  '2027-02-22 07:00:00.000000', '2027-03-12 16:00:00.000000', @tz,
  0, 'WBS 070', 1, 0, 0, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t070
);

-- 080 1st floor slab ~W10-11
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t080,
  '2027-03-08 07:00:00.000000', '2027-03-19 16:00:00.000000', @tz,
  1, 'WBS 080', 1, 0, 0, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t080
);

-- 110 2nd floor slab ~W14-15
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t110,
  '2027-04-05 07:00:00.000000', '2027-04-16 16:00:00.000000', @tz,
  1, 'WBS 110', 1, 0, 0, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t110
);

-- 121 façade masonry
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t121,
  '2027-04-19 07:00:00.000000', '2027-05-14 16:00:00.000000', @tz,
  0, 'WBS 121 — Metselaar', 1, 0, 0, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t121
);

-- 122 aluminium frames (logistics)
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t122,
  '2027-05-03 07:00:00.000000', '2027-05-21 16:00:00.000000', @tz,
  0, 'WBS 122', 1, 0, 10, 0, 'task', 'logistics'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t122
);

-- 150 roofs
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t150,
  '2027-05-17 07:00:00.000000', '2027-06-04 16:00:00.000000', @tz,
  1, 'WBS 150 — Dakdekker', 1, 0, 0, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t150
);

-- 190 UF heating
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t190,
  '2027-05-24 07:00:00.000000', '2027-06-11 16:00:00.000000', @tz,
  0, 'WBS 190', 1, 0, 0, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t190
);

-- 200 screed
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t200,
  '2027-06-07 07:00:00.000000', '2027-06-18 16:00:00.000000', @tz,
  0, 'WBS 200', 1, 0, 0, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t200
);

-- 220 E install (leave UNPLANNED for To-schedule KPI story — dates set but is_planned=0)
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t220,
  '2027-06-14 07:00:00.000000', '2027-07-30 16:00:00.000000', @tz,
  1, 'WBS 220 — To schedule (E)', 0, 0, 0, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t220
);

-- 221 W install (unplanned)
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t221,
  '2027-06-14 07:00:00.000000', '2027-07-30 16:00:00.000000', @tz,
  1, 'WBS 221 — To schedule (W)', 0, 0, 0, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t221
);

-- 240 tiling
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t240,
  '2027-07-19 07:00:00.000000', '2027-08-13 16:00:00.000000', @tz,
  0, 'WBS 240', 1, 0, 0, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t240
);

-- 250 painting
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t250,
  '2027-08-02 07:00:00.000000', '2027-08-27 16:00:00.000000', @tz,
  0, 'WBS 250', 1, 0, 0, 0, 'task', 'execute'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t250
);

-- 270 pre-handover ~W38
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t270,
  '2027-09-20 07:00:00.000000', '2027-09-24 16:00:00.000000', @tz,
  1, 'WBS 270', 1, 0, 0, 0, 'task', 'close'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t270
);

-- 280 handover ~W39
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @t280,
  '2027-09-27 07:00:00.000000', '2027-10-01 16:00:00.000000', @tz,
  1, 'WBS 280', 1, 0, 0, 1, 'milestone', 'close'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t280
);

-- Supplier deliveries (desired weeks 5 / 8 / 10) — logistics phase
INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @tdgf,
  '2027-02-01 07:00:00.000000', '2027-02-05 16:00:00.000000', @tz,
  1, 'Supplier 680 m2 GF — week 5', 1, 1, 30, 0, 'external', 'logistics'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @tdgf
);

INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @td1f,
  '2027-02-22 07:00:00.000000', '2027-02-26 16:00:00.000000', @tz,
  1, 'Supplier 665 m2 1F — week 8', 1, 1, 20, 0, 'external', 'logistics'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @td1f
);

INSERT INTO `scenario_planned_tasks` (
  `schedule_scenario_id`, `task_id`,
  `planned_start_utc`, `planned_end_utc`, `tz_used`,
  `priority`, `notes`, `is_planned`, `is_ready`, `ready_pct`, `is_milestone`,
  `planning_kind`, `planning_phase`
)
SELECT @scenario_id, @td2f,
  '2027-03-08 07:00:00.000000', '2027-03-12 16:00:00.000000', @tz,
  0, 'Supplier 115 m2 2F — week 10', 1, 0, 10, 0, 'external', 'logistics'
WHERE NOT EXISTS (
  SELECT 1 FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @td2f
);

-- Re-assert key dates / flags on re-run
UPDATE `scenario_planned_tasks` SET `is_planned` = 0, `notes` = 'WBS 220 — To schedule (E)'
WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t220;
UPDATE `scenario_planned_tasks` SET `is_planned` = 0, `notes` = 'WBS 221 — To schedule (W)'
WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t221;

-- ---------------------------------------------------------------------------
-- Shifts / assignments for a few De Boer people (People board looks alive)
-- ---------------------------------------------------------------------------
SET @spt010 := (SELECT `scenario_planned_task_id` FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t010 LIMIT 1);
SET @spt060 := (SELECT `scenario_planned_task_id` FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t060 LIMIT 1);
SET @spt280 := (SELECT `scenario_planned_task_id` FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id AND `task_id` = @t280 LIMIT 1);

INSERT INTO `scenario_planned_shifts` (
  `scenario_planned_task_id`, `sequence_no`, `tenant_user_id`, `resource_id`,
  `planned_start_utc`, `planned_end_utc`
)
SELECT @spt010, 1, @tu_site, @res_site,
  '2027-01-04 07:00:00.000000', '2027-01-08 16:00:00.000000'
WHERE @spt010 IS NOT NULL AND @res_site IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM `scenario_planned_shifts` WHERE `scenario_planned_task_id` = @spt010 AND `sequence_no` = 1
  );

INSERT INTO `scenario_resource_assignments` (
  `scenario_planned_task_id`, `resource_id`, `scenario_planned_shift_id`,
  `assigned_start`, `assigned_end`
)
SELECT @spt010, @res_site, NULL,
  '2027-01-04 07:00:00.000000', '2027-01-08 16:00:00.000000'
WHERE @spt010 IS NOT NULL AND @res_site IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM `scenario_resource_assignments`
    WHERE `scenario_planned_task_id` = @spt010 AND `resource_id` = @res_site
  );

INSERT INTO `scenario_planned_shifts` (
  `scenario_planned_task_id`, `sequence_no`, `tenant_user_id`, `resource_id`,
  `planned_start_utc`, `planned_end_utc`
)
SELECT @spt060, 1, @tu_structure, @res_structure,
  '2027-02-08 07:00:00.000000', '2027-02-26 16:00:00.000000'
WHERE @spt060 IS NOT NULL AND @res_structure IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM `scenario_planned_shifts` WHERE `scenario_planned_task_id` = @spt060 AND `sequence_no` = 1
  );

INSERT INTO `scenario_resource_assignments` (
  `scenario_planned_task_id`, `resource_id`, `scenario_planned_shift_id`,
  `assigned_start`, `assigned_end`
)
SELECT @spt060, @res_structure, NULL,
  '2027-02-08 07:00:00.000000', '2027-02-26 16:00:00.000000'
WHERE @spt060 IS NOT NULL AND @res_structure IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM `scenario_resource_assignments`
    WHERE `scenario_planned_task_id` = @spt060 AND `resource_id` = @res_structure
  );

INSERT INTO `scenario_planned_shifts` (
  `scenario_planned_task_id`, `sequence_no`, `tenant_user_id`, `resource_id`,
  `planned_start_utc`, `planned_end_utc`
)
SELECT @spt280, 1, @tu_site, @res_site,
  '2027-09-27 07:00:00.000000', '2027-10-01 16:00:00.000000'
WHERE @spt280 IS NOT NULL AND @res_site IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM `scenario_planned_shifts` WHERE `scenario_planned_task_id` = @spt280 AND `sequence_no` = 1
  );

-- ---------------------------------------------------------------------------
-- Manage draft records: partners (from Gantt legend) + delivery materials
-- ---------------------------------------------------------------------------
INSERT INTO `schedule_scenario_manage_records` (
  `tenant_id`, `schedule_scenario_id`, `category`, `record_key`, `name`,
  `parent_record_key`, `linked_master_id`, `attrs`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, @scenario_id, 'project', 'a1111111-1111-4111-8111-111111111101',
  'Nieuwbouw KDV Espelerweg te Emmeloord', NULL, @p_kdv,
  JSON_OBJECT(
    'customer', 'KDV Espelerweg',
    'location', 'Espelerweg, Emmeloord',
    'building', 'Blok A',
    'orderNumber', '2608267',
    'workNumber', 'IK00073394/400/404'
  ),
  @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `schedule_scenario_manage_records`
  WHERE `schedule_scenario_id` = @scenario_id AND `record_key` = 'a1111111-1111-4111-8111-111111111101'
);

INSERT INTO `schedule_scenario_manage_records` (
  `tenant_id`, `schedule_scenario_id`, `category`, `record_key`, `name`,
  `parent_record_key`, `linked_master_id`, `attrs`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, @scenario_id, 'partner', 'b2222222-2222-4222-8222-222222222201',
  'Heibedrijf', NULL, NULL,
  JSON_OBJECT('discipline', 'Piling', 'crews', 1, 'status', 'committed', 'notes', 'WBS 020'),
  @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `schedule_scenario_manage_records`
  WHERE `schedule_scenario_id` = @scenario_id AND `record_key` = 'b2222222-2222-4222-8222-222222222201'
);

INSERT INTO `schedule_scenario_manage_records` (
  `tenant_id`, `schedule_scenario_id`, `category`, `record_key`, `name`,
  `parent_record_key`, `linked_master_id`, `attrs`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, @scenario_id, 'partner', 'b2222222-2222-4222-8222-222222222202',
  'Staalconstructie', NULL, NULL,
  JSON_OBJECT('discipline', 'Steel structure', 'crews', 2, 'status', 'committed', 'notes', 'WBS 060/090/120'),
  @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `schedule_scenario_manage_records`
  WHERE `schedule_scenario_id` = @scenario_id AND `record_key` = 'b2222222-2222-4222-8222-222222222202'
);

INSERT INTO `schedule_scenario_manage_records` (
  `tenant_id`, `schedule_scenario_id`, `category`, `record_key`, `name`,
  `parent_record_key`, `linked_master_id`, `attrs`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, @scenario_id, 'partner', 'b2222222-2222-4222-8222-222222222203',
  'E installateur', NULL, NULL,
  JSON_OBJECT('discipline', 'Electrical', 'crews', 1, 'status', 'ready', 'notes', 'WBS 220'),
  @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `schedule_scenario_manage_records`
  WHERE `schedule_scenario_id` = @scenario_id AND `record_key` = 'b2222222-2222-4222-8222-222222222203'
);

INSERT INTO `schedule_scenario_manage_records` (
  `tenant_id`, `schedule_scenario_id`, `category`, `record_key`, `name`,
  `parent_record_key`, `linked_master_id`, `attrs`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, @scenario_id, 'partner', 'b2222222-2222-4222-8222-222222222204',
  'W installateur', NULL, NULL,
  JSON_OBJECT('discipline', 'Mechanical / plumbing', 'crews', 1, 'status', 'ready', 'notes', 'WBS 221 / 190'),
  @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `schedule_scenario_manage_records`
  WHERE `schedule_scenario_id` = @scenario_id AND `record_key` = 'b2222222-2222-4222-8222-222222222204'
);

INSERT INTO `schedule_scenario_manage_records` (
  `tenant_id`, `schedule_scenario_id`, `category`, `record_key`, `name`,
  `parent_record_key`, `linked_master_id`, `attrs`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, @scenario_id, 'partner', 'b2222222-2222-4222-8222-222222222205',
  'Metselaar', NULL, NULL,
  JSON_OBJECT('discipline', 'Masonry', 'crews', 1, 'status', 'committed', 'notes', 'WBS 121'),
  @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `schedule_scenario_manage_records`
  WHERE `schedule_scenario_id` = @scenario_id AND `record_key` = 'b2222222-2222-4222-8222-222222222205'
);

INSERT INTO `schedule_scenario_manage_records` (
  `tenant_id`, `schedule_scenario_id`, `category`, `record_key`, `name`,
  `parent_record_key`, `linked_master_id`, `attrs`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, @scenario_id, 'partner', 'b2222222-2222-4222-8222-222222222206',
  'Dakdekker', NULL, NULL,
  JSON_OBJECT('discipline', 'Roofing', 'crews', 1, 'status', 'at_risk', 'notes', 'WBS 150/151'),
  @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `schedule_scenario_manage_records`
  WHERE `schedule_scenario_id` = @scenario_id AND `record_key` = 'b2222222-2222-4222-8222-222222222206'
);

INSERT INTO `schedule_scenario_manage_records` (
  `tenant_id`, `schedule_scenario_id`, `category`, `record_key`, `name`,
  `parent_record_key`, `linked_master_id`, `attrs`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, @scenario_id, 'material', 'c3333333-3333-4333-8333-333333333301',
  'Leverpakket begane grond 680 m2', 'a1111111-1111-4111-8111-111111111101', NULL,
  JSON_OBJECT(
    'stock', 0, 'reserved', 680, 'unit', 'm2',
    'etaUtc', '2027-02-01T07:00:00.000Z',
    'projectRecordKey', 'a1111111-1111-4111-8111-111111111101',
    'notes', 'Order 2608267 · Tekening 1 · RES · desired week 5'
  ),
  @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `schedule_scenario_manage_records`
  WHERE `schedule_scenario_id` = @scenario_id AND `record_key` = 'c3333333-3333-4333-8333-333333333301'
);

INSERT INTO `schedule_scenario_manage_records` (
  `tenant_id`, `schedule_scenario_id`, `category`, `record_key`, `name`,
  `parent_record_key`, `linked_master_id`, `attrs`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, @scenario_id, 'material', 'c3333333-3333-4333-8333-333333333302',
  'Leverpakket 1e-verdieping 665 m2', 'a1111111-1111-4111-8111-111111111101', NULL,
  JSON_OBJECT(
    'stock', 0, 'reserved', 665, 'unit', 'm2',
    'etaUtc', '2027-02-22T07:00:00.000Z',
    'projectRecordKey', 'a1111111-1111-4111-8111-111111111101',
    'notes', 'Order 2608267 · Tekening 11 · RES · desired week 8'
  ),
  @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `schedule_scenario_manage_records`
  WHERE `schedule_scenario_id` = @scenario_id AND `record_key` = 'c3333333-3333-4333-8333-333333333302'
);

INSERT INTO `schedule_scenario_manage_records` (
  `tenant_id`, `schedule_scenario_id`, `category`, `record_key`, `name`,
  `parent_record_key`, `linked_master_id`, `attrs`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, @scenario_id, 'material', 'c3333333-3333-4333-8333-333333333303',
  'Leverpakket 2e-verdieping 115 m2', 'a1111111-1111-4111-8111-111111111101', NULL,
  JSON_OBJECT(
    'stock', 0, 'reserved', 115, 'unit', 'm2',
    'etaUtc', '2027-03-08T07:00:00.000Z',
    'projectRecordKey', 'a1111111-1111-4111-8111-111111111101',
    'notes', 'Order 2608267 · Tekening 21 · RES · desired week 10'
  ),
  @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `schedule_scenario_manage_records`
  WHERE `schedule_scenario_id` = @scenario_id AND `record_key` = 'c3333333-3333-4333-8333-333333333303'
);

INSERT INTO `schedule_scenario_events` (
  `schedule_scenario_id`, `scheduling_requirement_id`, `actor_user_id`,
  `kind`, `payload`, `created_at`
)
SELECT @scenario_id, @req_id, @tu_admin, 'created',
  JSON_OBJECT('seed', 'deboer-espelerweg-client-demo'), NOW(6)
WHERE @scenario_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM `schedule_scenario_events`
    WHERE `schedule_scenario_id` = @scenario_id AND `kind` = 'created'
  );

SELECT
  @deboer_tid AS tenant_id,
  @req_id AS requirement_id,
  @scenario_id AS scenario_id,
  (SELECT COUNT(*) FROM `scenario_planned_tasks` WHERE `schedule_scenario_id` = @scenario_id) AS planned_task_count,
  (SELECT COUNT(*) FROM `schedule_scenario_manage_records` WHERE `schedule_scenario_id` = @scenario_id AND `category` = 'partner') AS partner_count,
  CONCAT(
    'https://dynerto.guoah.com/planner?requirementId=',
    @req_id,
    '&scenarioId=',
    @scenario_id,
    '&view=both'
  ) AS planner_url,
  'deboer.admin@deboer.demo / DemoPass123!' AS login,
  'Week scale · Jan–Oct 2027 · Espelerweg Baseline Draft' AS tip;
