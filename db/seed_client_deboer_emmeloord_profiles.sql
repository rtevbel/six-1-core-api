--
-- De Boer tenant + user profile setup (timezone, week start, hours, locale)
-- Safe to re-run. Prerequisites: seed_client_deboer_emmeloord_demo_data.sql
--
-- NL construction defaults:
--   timezone Europe/Amsterdam · week Monday · EUR · DD-MM-YYYY · 24h
--   working hours Mon–Fri 07:00–16:00 (typical bouw)
--

SET @tenant_key := 'deboer-bouw';

SET @deboer_tid := (
  SELECT `tenant_id` FROM `tenants` WHERE `tenant_indentifier` = @tenant_key LIMIT 1
);
SET @tu_admin := (
  SELECT tu.`tenant_user_id`
  FROM `tenant_users` tu
  INNER JOIN `users` u ON u.`user_id` = tu.`user_id`
  WHERE tu.`tenant_id` = @deboer_tid AND u.`email` = 'deboer.admin@deboer.demo'
  LIMIT 1
);

SET @lang_nl := (
  SELECT `language_id` FROM `system_languages` WHERE `lang_code` IN ('nl', 'nl-NL') LIMIT 1
);
SET @lang_en := (
  SELECT `language_id` FROM `system_languages` WHERE `lang_code` = 'en' LIMIT 1
);
SET @lang_id := IFNULL(@lang_nl, IFNULL(@lang_en, 1));

SET @preflight := CASE
  WHEN @deboer_tid IS NULL THEN 'MISSING tenant deboer-bouw'
  WHEN @tu_admin IS NULL THEN 'MISSING deboer.admin tenant user'
  ELSE NULL
END;
SELECT IFNULL(@preflight, 'ok') AS preflight;
SET @signal_sql := IF(
  @preflight IS NULL,
  'SELECT ''preflight ok'' AS status',
  CONCAT('SIGNAL SQLSTATE ''45000'' SET MESSAGE_TEXT = ', QUOTE(@preflight))
);
PREPARE stmt FROM @signal_sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- Tenant configuration (upsert)
-- ---------------------------------------------------------------------------
INSERT INTO `tenant_configurations` (
  `tenant_id`, `timezone`, `language_id`, `default_currency`, `week_start_day`,
  `date_format`, `time_format`, `notification_preferences`,
  `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT
  @deboer_tid, 'Europe/Amsterdam', @lang_id, 'EUR', 'Monday',
  'DD-MM-YYYY', '24h', 'email',
  @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `tenant_configurations` WHERE `tenant_id` = @deboer_tid
);

UPDATE `tenant_configurations`
SET
  `timezone` = 'Europe/Amsterdam',
  `language_id` = @lang_id,
  `default_currency` = 'EUR',
  `week_start_day` = 'Monday',
  `date_format` = 'DD-MM-YYYY',
  `time_format` = '24h',
  `notification_preferences` = IFNULL(`notification_preferences`, 'email'),
  `updated_by` = @tu_admin,
  `updated_at` = NOW(6)
WHERE `tenant_id` = @deboer_tid;

-- ---------------------------------------------------------------------------
-- Tenant contact (company profile)
-- ---------------------------------------------------------------------------
INSERT INTO `tenant_contact_info` (
  `tenant_id`, `email`, `phone`, `address`, `city`, `state`, `country`, `postal_code`,
  `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT
  @deboer_tid, 'planning@deboer.demo', '+31-527-000000',
  'Espelerweg project office', 'Emmeloord', 'Flevoland', 'NL', '8302',
  @tu_admin, @tu_admin, NOW(6), NOW(6)
WHERE NOT EXISTS (
  SELECT 1 FROM `tenant_contact_info` WHERE `tenant_id` = @deboer_tid
);

UPDATE `tenant_contact_info`
SET
  `email` = 'planning@deboer.demo',
  `phone` = '+31-527-000000',
  `city` = 'Emmeloord',
  `state` = 'Flevoland',
  `country` = 'NL',
  `postal_code` = '8302',
  `updated_by` = @tu_admin,
  `updated_at` = NOW(6)
WHERE `tenant_id` = @deboer_tid;

-- ---------------------------------------------------------------------------
-- Tenant working hours Mon–Fri 07:00–16:00
-- ---------------------------------------------------------------------------
INSERT INTO `tenant_working_hours` (
  `tenant_id`, `day_of_week`, `start_time`, `end_time`, `created_by`, `updated_by`
)
SELECT @deboer_tid, d.day_name, '07:00:00', '16:00:00', @tu_admin, @tu_admin
FROM (
  SELECT 'monday' AS day_name UNION ALL SELECT 'tuesday' UNION ALL SELECT 'wednesday'
  UNION ALL SELECT 'thursday' UNION ALL SELECT 'friday'
) d
WHERE NOT EXISTS (
  SELECT 1 FROM `tenant_working_hours` h
  WHERE h.`tenant_id` = @deboer_tid AND h.`day_of_week` = d.day_name
);

UPDATE `tenant_working_hours`
SET `start_time` = '07:00:00', `end_time` = '16:00:00', `updated_by` = @tu_admin
WHERE `tenant_id` = @deboer_tid
  AND `day_of_week` IN ('monday','tuesday','wednesday','thursday','friday');

-- NL construction holidays / closed periods relevant to 2026–2027 demo horizon
INSERT INTO `tenant_off_days` (
  `tenant_id`, `off_date`, `description`, `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT @deboer_tid, d.off_date, d.description, @tu_admin, @tu_admin, NOW(6), NOW(6)
FROM (
  SELECT '2026-12-25' AS off_date, 'Eerste Kerstdag' AS description
  UNION ALL SELECT '2026-12-26', 'Tweede Kerstdag'
  UNION ALL SELECT '2027-01-01', 'Nieuwjaarsdag'
  UNION ALL SELECT '2027-04-05', '2e Paasdag'
  UNION ALL SELECT '2027-04-27', 'Koningsdag'
  UNION ALL SELECT '2027-05-13', 'Hemelvaartsdag'
  UNION ALL SELECT '2027-05-24', '2e Pinksterdag'
  UNION ALL SELECT '2027-07-26', 'Bouwvak (sample closed week start)'
  UNION ALL SELECT '2027-07-27', 'Bouwvak'
  UNION ALL SELECT '2027-07-28', 'Bouwvak'
  UNION ALL SELECT '2027-07-29', 'Bouwvak'
  UNION ALL SELECT '2027-07-30', 'Bouwvak'
) d
WHERE NOT EXISTS (
  SELECT 1 FROM `tenant_off_days` o
  WHERE o.`tenant_id` = @deboer_tid AND o.`off_date` = d.off_date
);

-- ---------------------------------------------------------------------------
-- Per-user configurations (all De Boer tenant users)
-- ---------------------------------------------------------------------------
INSERT INTO `tenant_user_configurations` (
  `tenant_user_id`, `timezone`, `language_id`, `default_currency`, `week_start_day`,
  `date_format`, `time_format`, `notification_preferences`,
  `created_by`, `updated_by`, `created_at`, `updated_at`
)
SELECT
  tu.`tenant_user_id`, 'Europe/Amsterdam', @lang_id, 'EUR', 'Monday',
  'DD-MM-YYYY', '24h', 'email',
  @tu_admin, @tu_admin, NOW(6), NOW(6)
FROM `tenant_users` tu
WHERE tu.`tenant_id` = @deboer_tid
  AND NOT EXISTS (
    SELECT 1 FROM `tenant_user_configurations` c WHERE c.`tenant_user_id` = tu.`tenant_user_id`
  );

UPDATE `tenant_user_configurations` c
INNER JOIN `tenant_users` tu ON tu.`tenant_user_id` = c.`tenant_user_id`
SET
  c.`timezone` = 'Europe/Amsterdam',
  c.`language_id` = @lang_id,
  c.`default_currency` = 'EUR',
  c.`week_start_day` = 'Monday',
  c.`date_format` = 'DD-MM-YYYY',
  c.`time_format` = '24h',
  c.`notification_preferences` = 'email',
  c.`updated_by` = @tu_admin,
  c.`updated_at` = NOW(6)
WHERE tu.`tenant_id` = @deboer_tid;

-- ---------------------------------------------------------------------------
-- Per-user working hours Mon–Fri 07:00–16:00
-- ---------------------------------------------------------------------------
INSERT INTO `tenant_user_working_hours` (
  `tenant_user_id`, `day_of_week`, `start_time`, `end_time`,
  `created_by`, `updated_by`
)
SELECT tu.`tenant_user_id`, d.day_name, '07:00:00', '16:00:00', @tu_admin, @tu_admin
FROM `tenant_users` tu
CROSS JOIN (
  SELECT 'monday' AS day_name UNION ALL SELECT 'tuesday' UNION ALL SELECT 'wednesday'
  UNION ALL SELECT 'thursday' UNION ALL SELECT 'friday'
) d
WHERE tu.`tenant_id` = @deboer_tid
  AND NOT EXISTS (
    SELECT 1 FROM `tenant_user_working_hours` h
    WHERE h.`tenant_user_id` = tu.`tenant_user_id` AND h.`day_of_week` = d.day_name
  );

UPDATE `tenant_user_working_hours` h
INNER JOIN `tenant_users` tu ON tu.`tenant_user_id` = h.`tenant_user_id`
SET h.`start_time` = '07:00:00', h.`end_time` = '16:00:00', h.`updated_by` = @tu_admin
WHERE tu.`tenant_id` = @deboer_tid
  AND h.`day_of_week` IN ('monday','tuesday','wednesday','thursday','friday');

-- Sample personal off days (align with tenant holidays for demo)
INSERT INTO `tenant_user_off_days` (
  `tenant_user_id`, `off_date`, `description`, `created_by`, `updated_by`
)
SELECT tu.`tenant_user_id`, '2027-01-01', 'Nieuwjaarsdag', @tu_admin, @tu_admin
FROM `tenant_users` tu
WHERE tu.`tenant_id` = @deboer_tid
  AND NOT EXISTS (
    SELECT 1 FROM `tenant_user_off_days` o
    WHERE o.`tenant_user_id` = tu.`tenant_user_id` AND o.`off_date` = '2027-01-01'
  );

-- ---------------------------------------------------------------------------
-- Verify
-- ---------------------------------------------------------------------------
SELECT
  t.`tenant_id`,
  t.`name`,
  tc.`timezone`,
  tc.`week_start_day`,
  tc.`default_currency`,
  tc.`date_format`,
  tc.`time_format`,
  (SELECT COUNT(*) FROM `tenant_working_hours` wh WHERE wh.`tenant_id` = t.`tenant_id`) AS tenant_wh_rows,
  (SELECT COUNT(*) FROM `tenant_user_configurations` c
     INNER JOIN `tenant_users` tu ON tu.`tenant_user_id` = c.`tenant_user_id`
     WHERE tu.`tenant_id` = t.`tenant_id`) AS user_config_rows,
  (SELECT COUNT(*) FROM `tenant_user_working_hours` h
     INNER JOIN `tenant_users` tu ON tu.`tenant_user_id` = h.`tenant_user_id`
     WHERE tu.`tenant_id` = t.`tenant_id`) AS user_wh_rows
FROM `tenants` t
LEFT JOIN `tenant_configurations` tc ON tc.`tenant_id` = t.`tenant_id`
WHERE t.`tenant_indentifier` = @tenant_key;
