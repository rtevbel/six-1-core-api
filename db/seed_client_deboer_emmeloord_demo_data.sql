--
-- Client demo SoR: De Boer bouw & ontwikkeling — Nieuwbouw KDV Espelerweg, Emmeloord
-- Source: client PDFs (Actuele planning 2608267 + Bouwplanning gew. 23 sep 2026)
--
-- Prerequisites: roles/lookups; scheduler migrations applied.
-- Demo login: deboer.admin@deboer.demo / DemoPass123!
--
-- Apply:
--   mysql … < db/seed_client_deboer_emmeloord_demo_data.sql
-- Then:
--   mysql … < db/seed_planner_deboer_espelerweg_draft.sql
--

SET FOREIGN_KEY_CHECKS = 0;

SET @demo_password := '$2b$10$TvigNLymBlyIZCxY4DblWus2TrCzjVuAqgHveTOEDLilyPBWsPSDa';
SET @creator_tu := (
  SELECT `tenant_user_id` FROM `tenant_users` ORDER BY `tenant_user_id` ASC LIMIT 1
);
SET @status_active := (
  SELECT `status_id` FROM `system_statuses` ORDER BY `status_id` ASC LIMIT 1
);
SET @lang_nl := (
  SELECT `language_id` FROM `system_languages` WHERE `lang_code` IN ('nl', 'nl-NL') LIMIT 1
);
SET @lang_en := (
  SELECT `language_id` FROM `system_languages` WHERE `lang_code` = 'en' LIMIT 1
);
SET @lang_id := IFNULL(@lang_nl, IFNULL(@lang_en, 1));
SET @tenant_type_company := (
  SELECT `tenant_type_id` FROM `tenant_types` WHERE `name` = 'company' LIMIT 1
);
SET @tenant_type_company := IFNULL(@tenant_type_company, (
  SELECT `tenant_type_id` FROM `tenant_types` ORDER BY `tenant_type_id` ASC LIMIT 1
));
SET @role_admin := 2;
SET @role_manager := 3;
SET @role_member := 5;
SET @role_customer := 7;
SET @role_planner := (
  SELECT r.`role_id`
  FROM `roles` r
  JOIN `role_descriptions` rd ON rd.`role_id` = r.`role_id` AND rd.`language_id` = 1
  WHERE rd.`name` = 'Planner'
  LIMIT 1
);
SET @role_planner := IFNULL(@role_planner, 133);

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------
INSERT INTO `users` (
  `email`, `username`, `first_name`, `last_name`, `password`, `status`, `display_name`, `created_at`, `updated_at`
)
SELECT 'deboer.admin@deboer.demo', 'deboer.admin', 'Jan', 'de Boer', @demo_password, 1, 'Jan de Boer', NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `users` WHERE `email` = 'deboer.admin@deboer.demo');

INSERT INTO `users` (
  `email`, `username`, `first_name`, `last_name`, `password`, `status`, `display_name`, `created_at`, `updated_at`
)
SELECT 'deboer.site@deboer.demo', 'deboer.site', 'Sanne', 'Visser', @demo_password, 1, 'Sanne Visser', NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `users` WHERE `email` = 'deboer.site@deboer.demo');

INSERT INTO `users` (
  `email`, `username`, `first_name`, `last_name`, `password`, `status`, `display_name`, `created_at`, `updated_at`
)
SELECT 'deboer.structure@deboer.demo', 'deboer.structure', 'Mark', 'Bakker', @demo_password, 1, 'Mark Bakker', NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `users` WHERE `email` = 'deboer.structure@deboer.demo');

INSERT INTO `users` (
  `email`, `username`, `first_name`, `last_name`, `password`, `status`, `display_name`, `created_at`, `updated_at`
)
SELECT 'deboer.finish@deboer.demo', 'deboer.finish', 'Lisa', 'Jansen', @demo_password, 1, 'Lisa Jansen', NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `users` WHERE `email` = 'deboer.finish@deboer.demo');

SET @u_admin := (SELECT `user_id` FROM `users` WHERE `email` = 'deboer.admin@deboer.demo' LIMIT 1);
SET @u_site := (SELECT `user_id` FROM `users` WHERE `email` = 'deboer.site@deboer.demo' LIMIT 1);
SET @u_structure := (SELECT `user_id` FROM `users` WHERE `email` = 'deboer.structure@deboer.demo' LIMIT 1);
SET @u_finish := (SELECT `user_id` FROM `users` WHERE `email` = 'deboer.finish@deboer.demo' LIMIT 1);

INSERT INTO `user_roles` (`user_id`, `role_id`, `created_by`, `created_at`)
SELECT @u_admin, @role_admin, @u_admin, NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `user_roles` WHERE `user_id` = @u_admin AND `role_id` = @role_admin
);

-- ---------------------------------------------------------------------------
-- Tenant
-- ---------------------------------------------------------------------------
INSERT INTO `tenants` (
  `name`, `tenant_type_id`, `tenant_indentifier`, `user_id`, `status_id`, `created_at`, `updated_at`
)
SELECT 'De Boer bouw & ontwikkeling', @tenant_type_company, 'deboer-bouw', @u_admin, @status_active, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenants` WHERE `tenant_indentifier` = 'deboer-bouw');

SET @deboer_tid := (SELECT `tenant_id` FROM `tenants` WHERE `tenant_indentifier` = 'deboer-bouw' LIMIT 1);

INSERT INTO `tenant_users` (`tenant_id`, `user_id`, `status_id`, `created_by`, `updated_by`, `created_at`, `updated_at`)
SELECT @deboer_tid, @u_admin, @status_active, @creator_tu, @creator_tu, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `tenant_users` WHERE `tenant_id` = @deboer_tid AND `user_id` = @u_admin
);

SET @tu_admin := (
  SELECT `tenant_user_id` FROM `tenant_users` WHERE `tenant_id` = @deboer_tid AND `user_id` = @u_admin LIMIT 1
);

INSERT INTO `tenant_users` (`tenant_id`, `user_id`, `status_id`, `created_by`, `updated_by`, `created_at`, `updated_at`)
SELECT @deboer_tid, @u_site, @status_active, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `tenant_users` WHERE `tenant_id` = @deboer_tid AND `user_id` = @u_site
);
INSERT INTO `tenant_users` (`tenant_id`, `user_id`, `status_id`, `created_by`, `updated_by`, `created_at`, `updated_at`)
SELECT @deboer_tid, @u_structure, @status_active, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `tenant_users` WHERE `tenant_id` = @deboer_tid AND `user_id` = @u_structure
);
INSERT INTO `tenant_users` (`tenant_id`, `user_id`, `status_id`, `created_by`, `updated_by`, `created_at`, `updated_at`)
SELECT @deboer_tid, @u_finish, @status_active, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `tenant_users` WHERE `tenant_id` = @deboer_tid AND `user_id` = @u_finish
);

SET @tu_site := (SELECT `tenant_user_id` FROM `tenant_users` WHERE `tenant_id` = @deboer_tid AND `user_id` = @u_site LIMIT 1);
SET @tu_structure := (SELECT `tenant_user_id` FROM `tenant_users` WHERE `tenant_id` = @deboer_tid AND `user_id` = @u_structure LIMIT 1);
SET @tu_finish := (SELECT `tenant_user_id` FROM `tenant_users` WHERE `tenant_id` = @deboer_tid AND `user_id` = @u_finish LIMIT 1);

INSERT INTO `tenant_user_roles` (`tenant_user_id`, `role_id`, `created_by`, `created_at`)
SELECT @tu_admin, @role_admin, @tu_admin, NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_user_roles` WHERE `tenant_user_id` = @tu_admin AND `role_id` = @role_admin);
INSERT INTO `tenant_user_roles` (`tenant_user_id`, `role_id`, `created_by`, `created_at`)
SELECT @tu_site, @role_manager, @tu_admin, NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_user_roles` WHERE `tenant_user_id` = @tu_site AND `role_id` = @role_manager);
INSERT INTO `tenant_user_roles` (`tenant_user_id`, `role_id`, `created_by`, `created_at`)
SELECT @tu_structure, @role_planner, @tu_admin, NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_user_roles` WHERE `tenant_user_id` = @tu_structure AND `role_id` = @role_planner);
INSERT INTO `tenant_user_roles` (`tenant_user_id`, `role_id`, `created_by`, `created_at`)
SELECT @tu_finish, @role_member, @tu_admin, NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_user_roles` WHERE `tenant_user_id` = @tu_finish AND `role_id` = @role_member);

INSERT INTO `tenant_configurations` (
  `tenant_id`, `timezone`, `language_id`, `default_currency`, `week_start_day`,
  `date_format`, `time_format`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, 'Europe/Amsterdam', @lang_id, 'EUR', 'Monday', 'DD-MM-YYYY', '24h', @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_configurations` WHERE `tenant_id` = @deboer_tid);

-- Per-user locale/hours/off-days + tenant hours/contact: see
-- db/seed_client_deboer_emmeloord_profiles.sql (safe re-run; applied on staging).

-- ---------------------------------------------------------------------------
-- Teams
-- ---------------------------------------------------------------------------
INSERT INTO `tenant_teams` (
  `tenant_id`, `team_identifier`, `name`, `description`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, 'deboer-site', 'Uitvoering Emmeloord', 'Site / execution crew for KDV Espelerweg', @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_teams` WHERE `team_identifier` = 'deboer-site');
INSERT INTO `tenant_teams` (
  `tenant_id`, `team_identifier`, `name`, `description`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, 'deboer-structure', 'Casco / constructie', 'Structure and shell crew', @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_teams` WHERE `team_identifier` = 'deboer-structure');
INSERT INTO `tenant_teams` (
  `tenant_id`, `team_identifier`, `name`, `description`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, 'deboer-finish', 'Afbouw', 'Finishing crew', @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_teams` WHERE `team_identifier` = 'deboer-finish');

SET @team_site := (SELECT `tenant_team_id` FROM `tenant_teams` WHERE `team_identifier` = 'deboer-site' LIMIT 1);
SET @team_structure := (SELECT `tenant_team_id` FROM `tenant_teams` WHERE `team_identifier` = 'deboer-structure' LIMIT 1);
SET @team_finish := (SELECT `tenant_team_id` FROM `tenant_teams` WHERE `team_identifier` = 'deboer-finish' LIMIT 1);

INSERT INTO `tenant_team_members` (`tenant_team_id`, `tenant_user_id`, `role_id`, `created_at`)
SELECT @team_site, @tu_site, @role_manager, NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_team_members` WHERE `tenant_team_id` = @team_site AND `tenant_user_id` = @tu_site);
INSERT INTO `tenant_team_members` (`tenant_team_id`, `tenant_user_id`, `role_id`, `created_at`)
SELECT @team_structure, @tu_structure, @role_member, NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_team_members` WHERE `tenant_team_id` = @team_structure AND `tenant_user_id` = @tu_structure);
INSERT INTO `tenant_team_members` (`tenant_team_id`, `tenant_user_id`, `role_id`, `created_at`)
SELECT @team_finish, @tu_finish, @role_member, NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_team_members` WHERE `tenant_team_id` = @team_finish AND `tenant_user_id` = @tu_finish);

-- ---------------------------------------------------------------------------
-- Resources (People board)
-- ---------------------------------------------------------------------------
INSERT INTO `resources` (`name`, `description`, `tenant_user_id`, `type`, `tenant_id`, `is_shared`, `created_at`)
SELECT 'Sanne Visser', 'Site manager — Emmeloord', @tu_site, 'human', @deboer_tid, 0, NOW()
WHERE NOT EXISTS (SELECT 1 FROM `resources` WHERE `tenant_id` = @deboer_tid AND `name` = 'Sanne Visser');
INSERT INTO `resources` (`name`, `description`, `tenant_user_id`, `type`, `tenant_id`, `is_shared`, `created_at`)
SELECT 'Mark Bakker', 'Structure lead', @tu_structure, 'human', @deboer_tid, 0, NOW()
WHERE NOT EXISTS (SELECT 1 FROM `resources` WHERE `tenant_id` = @deboer_tid AND `name` = 'Mark Bakker');
INSERT INTO `resources` (`name`, `description`, `tenant_user_id`, `type`, `tenant_id`, `is_shared`, `created_at`)
SELECT 'Lisa Jansen', 'Finishing lead', @tu_finish, 'human', @deboer_tid, 0, NOW()
WHERE NOT EXISTS (SELECT 1 FROM `resources` WHERE `tenant_id` = @deboer_tid AND `name` = 'Lisa Jansen');
INSERT INTO `resources` (`name`, `description`, `tenant_user_id`, `type`, `tenant_id`, `is_shared`, `created_at`)
SELECT 'Torenkraan KDV', 'Tower crane on site', 0, 'equipment', @deboer_tid, 0, NOW()
WHERE NOT EXISTS (SELECT 1 FROM `resources` WHERE `tenant_id` = @deboer_tid AND `name` = 'Torenkraan KDV');

SET @res_site := (SELECT `resource_id` FROM `resources` WHERE `tenant_id` = @deboer_tid AND `name` = 'Sanne Visser' LIMIT 1);
SET @res_structure := (SELECT `resource_id` FROM `resources` WHERE `tenant_id` = @deboer_tid AND `name` = 'Mark Bakker' LIMIT 1);
SET @res_finish := (SELECT `resource_id` FROM `resources` WHERE `tenant_id` = @deboer_tid AND `name` = 'Lisa Jansen' LIMIT 1);
SET @res_crane := (SELECT `resource_id` FROM `resources` WHERE `tenant_id` = @deboer_tid AND `name` = 'Torenkraan KDV' LIMIT 1);

INSERT INTO `resource_meta` (`resource_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @res_site, JSON_OBJECT('region', 'Emmeloord', 'skills', JSON_ARRAY('site_management', 'planning')), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `resource_meta` WHERE `resource_id` = @res_site);
INSERT INTO `resource_meta` (`resource_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @res_structure, JSON_OBJECT('region', 'Emmeloord', 'skills', JSON_ARRAY('steel', 'concrete', 'scaffold')), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `resource_meta` WHERE `resource_id` = @res_structure);
INSERT INTO `resource_meta` (`resource_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @res_finish, JSON_OBJECT('region', 'Emmeloord', 'skills', JSON_ARRAY('finishing', 'MEP_coord')), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `resource_meta` WHERE `resource_id` = @res_finish);

-- ---------------------------------------------------------------------------
-- Customer (daycare operator / client of De Boer)
-- ---------------------------------------------------------------------------
INSERT INTO `customers` (`email`, `first_name`, `last_name`, `is_profile_completed`, `password`, `created_at`, `updated_at`)
SELECT 'kdv.espelerweg@client.demo', 'KDV', 'Espelerweg', 1, @demo_password, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `customers` WHERE `email` = 'kdv.espelerweg@client.demo');

SET @c_kdv := (SELECT `customer_id` FROM `customers` WHERE `email` = 'kdv.espelerweg@client.demo' LIMIT 1);

INSERT INTO `customer_contact_info` (
  `customer_id`, `secondary_email`, `phone`, `address`, `city`, `state`, `country`, `postal_code`,
  `timezone`, `language_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @c_kdv, 'kdv.site@client.demo', '+31-527-000000', 'Espelerweg', 'Emmeloord', 'Flevoland', 'NL', '8302',
  'Europe/Amsterdam', @lang_id, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `customer_contact_info` WHERE `customer_id` = @c_kdv);

-- ---------------------------------------------------------------------------
-- Project
-- ---------------------------------------------------------------------------
INSERT INTO `projects` (
  `name`, `description`, `project_indentifier`, `parent_project_id`, `tenant_id`,
  `is_shared`, `status`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT
  'Nieuwbouw KDV Espelerweg te Emmeloord',
  'New-build daycare Espelerweg — order 2608267 / work IK00073394/400/404 — plan gew. 23 sep 2026',
  'DBBO-KDV-ESPELERWEG',
  0,
  @deboer_tid,
  0,
  'active',
  @tu_admin,
  @tu_admin,
  NOW(6),
  NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `projects` WHERE `project_indentifier` = 'DBBO-KDV-ESPELERWEG');

SET @p_kdv := (SELECT `project_id` FROM `projects` WHERE `project_indentifier` = 'DBBO-KDV-ESPELERWEG' LIMIT 1);

INSERT INTO `project_meta` (`project_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @p_kdv, JSON_OBJECT(
  'order_number', '2608267',
  'work_number', 'IK00073394/400/404',
  'site_address', 'Espelerweg, Emmeloord',
  'bouwplaats', 'EMMELOORD',
  'plan_revision', '2026-09-23',
  'supplier_plan_date', '2026-09-30',
  'blocks', JSON_ARRAY('Blok A begane grond', 'Blok A 1e-verdieping', 'Blok A 2e-verdieping')
), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `project_meta` WHERE `project_id` = @p_kdv);

INSERT INTO `project_task_statuses` (`name`, `tenant_id`, `project_id`, `status_order`, `created_by`, `updated_by`)
SELECT 'To Do', @deboer_tid, @p_kdv, 1, @tu_admin, @tu_admin
WHERE NOT EXISTS (SELECT 1 FROM `project_task_statuses` WHERE `project_id` = @p_kdv AND `name` = 'To Do');
INSERT INTO `project_task_statuses` (`name`, `tenant_id`, `project_id`, `status_order`, `created_by`, `updated_by`)
SELECT 'Ready', @deboer_tid, @p_kdv, 2, @tu_admin, @tu_admin
WHERE NOT EXISTS (SELECT 1 FROM `project_task_statuses` WHERE `project_id` = @p_kdv AND `name` = 'Ready');
INSERT INTO `project_task_statuses` (`name`, `tenant_id`, `project_id`, `status_order`, `created_by`, `updated_by`)
SELECT 'In Progress', @deboer_tid, @p_kdv, 3, @tu_admin, @tu_admin
WHERE NOT EXISTS (SELECT 1 FROM `project_task_statuses` WHERE `project_id` = @p_kdv AND `name` = 'In Progress');
INSERT INTO `project_task_statuses` (`name`, `tenant_id`, `project_id`, `status_order`, `created_by`, `updated_by`)
SELECT 'Blocked', @deboer_tid, @p_kdv, 4, @tu_admin, @tu_admin
WHERE NOT EXISTS (SELECT 1 FROM `project_task_statuses` WHERE `project_id` = @p_kdv AND `name` = 'Blocked');
INSERT INTO `project_task_statuses` (`name`, `tenant_id`, `project_id`, `status_order`, `created_by`, `updated_by`)
SELECT 'Done', @deboer_tid, @p_kdv, 5, @tu_admin, @tu_admin
WHERE NOT EXISTS (SELECT 1 FROM `project_task_statuses` WHERE `project_id` = @p_kdv AND `name` = 'Done');

SET @st_todo := (SELECT `project_task_status_id` FROM `project_task_statuses` WHERE `project_id` = @p_kdv AND `name` = 'To Do' LIMIT 1);
SET @st_ready := (SELECT `project_task_status_id` FROM `project_task_statuses` WHERE `project_id` = @p_kdv AND `name` = 'Ready' LIMIT 1);
SET @st_wip := (SELECT `project_task_status_id` FROM `project_task_statuses` WHERE `project_id` = @p_kdv AND `name` = 'In Progress' LIMIT 1);

INSERT INTO `tenant_team_projects` (`tenant_team_id`, `project_id`, `created_by`, `created_at`)
SELECT @team_site, @p_kdv, @tu_admin, NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_team_projects` WHERE `tenant_team_id` = @team_site AND `project_id` = @p_kdv);
INSERT INTO `tenant_team_projects` (`tenant_team_id`, `project_id`, `created_by`, `created_at`)
SELECT @team_structure, @p_kdv, @tu_admin, NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_team_projects` WHERE `tenant_team_id` = @team_structure AND `project_id` = @p_kdv);
INSERT INTO `tenant_team_projects` (`tenant_team_id`, `project_id`, `created_by`, `created_at`)
SELECT @team_finish, @p_kdv, @tu_admin, NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tenant_team_projects` WHERE `tenant_team_id` = @team_finish AND `project_id` = @p_kdv);

INSERT INTO `customer_project_members` (`project_id`, `customer_id`, `role_id`, `joined_at`)
SELECT @p_kdv, @c_kdv, @role_customer, NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `customer_project_members` WHERE `project_id` = @p_kdv AND `customer_id` = @c_kdv);

-- ---------------------------------------------------------------------------
-- WBS tasks (curated demo set from client Gantt — Dutch names as on PDF)
-- ---------------------------------------------------------------------------
-- Helper: insert if missing by task_indentifier
INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-010', 'Bouwplaatsinrichting', 'WBS 010 — site setup', @st_ready,
  'high', 'manual', @tu_site, @team_site, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-010');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-011', 'Ontgraven', 'WBS 011 — excavation', @st_todo,
  'high', 'manual', @tu_site, @team_site, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-011');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-020', 'Heiwerk + kraken van de palen', 'WBS 020 — piling (Heibedrijf)', @st_todo,
  'high', 'manual', @tu_structure, @team_structure, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-020');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-030', 'Fundatie', 'WBS 030 — foundation', @st_todo,
  'high', 'manual', @tu_structure, @team_structure, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-030');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-050', 'Begane grondvloer', 'WBS 050 — ground floor slab', @st_todo,
  'high', 'manual', @tu_structure, @team_structure, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-050');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-060', 'Staalconstructie', 'WBS 060 — steel structure GF', @st_todo,
  'high', 'manual', @tu_structure, @team_structure, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-060');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-070', 'Kalkzandsteen lijmen begane grond', 'WBS 070 — calcium silicate GF', @st_todo,
  'medium', 'manual', @tu_structure, @team_structure, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-070');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-080', '1e verdiepings vloer', 'WBS 080 — 1st floor slab', @st_todo,
  'high', 'manual', @tu_structure, @team_structure, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-080');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-110', '2e verdiepingsvloer', 'WBS 110 — 2nd floor slab', @st_todo,
  'high', 'manual', @tu_structure, @team_structure, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-110');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-121', 'Gevelmetselwerk', 'WBS 121 — façade masonry (Metselaar)', @st_todo,
  'medium', 'manual', @tu_structure, @team_structure, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-121');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-122', 'Monteren aluminium kozijnen', 'WBS 122 — aluminium frames', @st_todo,
  'medium', 'manual', @tu_structure, @team_structure, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-122');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-150', 'Aanbrengen schuine daken/lichtkoepels en plat dak', 'WBS 150 — roofs', @st_todo,
  'high', 'manual', @tu_structure, @team_structure, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-150');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-190', 'Tackerplaat en vloerverwarming aanbrengen', 'WBS 190 — underfloor heating', @st_todo,
  'medium', 'manual', @tu_finish, @team_finish, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-190');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-200', 'Cementdekvloer', 'WBS 200 — screed', @st_todo,
  'medium', 'manual', @tu_finish, @team_finish, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-200');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-220', 'Installatiewerk E', 'WBS 220 — electrical install', @st_todo,
  'high', 'manual', @tu_finish, @team_finish, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-220');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-221', 'Installatiewerk W', 'WBS 221 — mechanical/plumbing install', @st_todo,
  'high', 'manual', @tu_finish, @team_finish, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-221');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-240', 'Tegelwerk', 'WBS 240 — tiling', @st_todo,
  'medium', 'manual', @tu_finish, @team_finish, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-240');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-250', 'Schilderwerk', 'WBS 250 — painting', @st_todo,
  'medium', 'manual', @tu_finish, @team_finish, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-250');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-270', 'Vooroplevering', 'WBS 270 — pre-handover', @st_todo,
  'high', 'manual', @tu_site, @team_site, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-270');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-280', 'Overdracht', 'WBS 280 — handover', @st_todo,
  'high', 'manual', @tu_site, @team_site, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-280');

-- Supplier delivery packages (from Actuele planning — m² by floor)
INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-DEL-GF', 'Levering Blok A begane grond (680 m2)',
  'Supplier desired delivery week 5 / 2027 — order 2608267 drawing 1', @st_todo,
  'high', 'manual', @tu_site, @team_site, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-DEL-GF');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-DEL-1F', 'Levering Blok A 1e-verdieping (665 m2)',
  'Supplier desired delivery week 8 / 2027 — order 2608267 drawing 11', @st_todo,
  'high', 'manual', @tu_site, @team_site, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-DEL-1F');

INSERT INTO `tasks` (
  `project_id`, `tenant_id`, `task_indentifier`, `name`, `description`, `task_status_id`,
  `priority`, `status_control`, `primary_assignee_id`, `team_id`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @p_kdv, @deboer_tid, 'KDV-DEL-2F', 'Levering Blok A 2e-verdieping (115 m2)',
  'Supplier desired delivery week 10 / 2027 — order 2608267 drawing 21', @st_todo,
  'medium', 'manual', @tu_site, @team_site, @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `task_indentifier` = 'KDV-DEL-2F');

-- Task meta (WBS + partner discipline hints)
SET @t010 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-010' LIMIT 1);
SET @t011 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-011' LIMIT 1);
SET @t020 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-020' LIMIT 1);
SET @t030 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-030' LIMIT 1);
SET @t050 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-050' LIMIT 1);
SET @t060 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-060' LIMIT 1);
SET @t070 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-070' LIMIT 1);
SET @t080 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-080' LIMIT 1);
SET @t110 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-110' LIMIT 1);
SET @t121 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-121' LIMIT 1);
SET @t122 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-122' LIMIT 1);
SET @t150 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-150' LIMIT 1);
SET @t190 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-190' LIMIT 1);
SET @t200 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-200' LIMIT 1);
SET @t220 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-220' LIMIT 1);
SET @t221 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-221' LIMIT 1);
SET @t240 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-240' LIMIT 1);
SET @t250 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-250' LIMIT 1);
SET @t270 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-270' LIMIT 1);
SET @t280 := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-280' LIMIT 1);
SET @tdgf := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-DEL-GF' LIMIT 1);
SET @td1f := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-DEL-1F' LIMIT 1);
SET @td2f := (SELECT `task_id` FROM `tasks` WHERE `task_indentifier` = 'KDV-DEL-2F' LIMIT 1);

INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t010, JSON_OBJECT('wbs', '010', 'partner', 'DBBO', 'phase', 'pre'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t010);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t011, JSON_OBJECT('wbs', '011', 'partner', 'Grondboer', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t011);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t020, JSON_OBJECT('wbs', '020', 'partner', 'Heibedrijf', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t020);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t030, JSON_OBJECT('wbs', '030', 'partner', 'DBBO', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t030);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t050, JSON_OBJECT('wbs', '050', 'partner', 'DBBO', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t050);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t060, JSON_OBJECT('wbs', '060', 'partner', 'Staalconstructie', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t060);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t070, JSON_OBJECT('wbs', '070', 'partner', 'DBBO', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t070);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t080, JSON_OBJECT('wbs', '080', 'partner', 'DBBO', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t080);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t110, JSON_OBJECT('wbs', '110', 'partner', 'DBBO', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t110);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t121, JSON_OBJECT('wbs', '121', 'partner', 'Metselaar', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t121);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t122, JSON_OBJECT('wbs', '122', 'partner', 'Kozijnen, ramen, deuren', 'phase', 'logistics'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t122);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t150, JSON_OBJECT('wbs', '150', 'partner', 'Dakdekker', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t150);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t190, JSON_OBJECT('wbs', '190', 'partner', 'W installateur', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t190);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t200, JSON_OBJECT('wbs', '200', 'partner', 'Dekvloeren', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t200);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t220, JSON_OBJECT('wbs', '220', 'partner', 'E installateur', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t220);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t221, JSON_OBJECT('wbs', '221', 'partner', 'W installateur', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t221);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t240, JSON_OBJECT('wbs', '240', 'partner', 'Tegelzetter', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t240);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t250, JSON_OBJECT('wbs', '250', 'partner', 'Schilder', 'phase', 'execute'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t250);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t270, JSON_OBJECT('wbs', '270', 'partner', 'DBBO', 'phase', 'close'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t270);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @t280, JSON_OBJECT('wbs', '280', 'partner', 'DBBO', 'phase', 'close'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @t280);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @tdgf, JSON_OBJECT('order', '2608267', 'drawing', '1', 'm2', 680, 'desired_week', 5, 'status', 'RES'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @tdgf);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @td1f, JSON_OBJECT('order', '2608267', 'drawing', '11', 'm2', 665, 'desired_week', 8, 'status', 'RES'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @td1f);
INSERT INTO `task_meta` (`task_id`, `meta_json`, `created_at`, `updated_at`)
SELECT @td2f, JSON_OBJECT('order', '2608267', 'drawing', '21', 'm2', 115, 'desired_week', 10, 'status', 'RES'), NOW(6), NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `task_meta` WHERE `task_id` = @td2f);

SET FOREIGN_KEY_CHECKS = 1;

SELECT
  @deboer_tid AS tenant_id,
  @p_kdv AS project_id,
  'deboer.admin@deboer.demo' AS login_email,
  'DemoPass123!' AS login_password,
  'De Boer bouw & ontwikkeling' AS workspace,
  'Nieuwbouw KDV Espelerweg te Emmeloord' AS project_name,
  (SELECT COUNT(*) FROM `tasks` WHERE `project_id` = @p_kdv) AS task_count;
