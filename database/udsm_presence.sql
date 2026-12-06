-- UDSM Smart Presence Verification System
-- Relational Database Schema (MySQL 8+ / MariaDB 10.6+)
-- Default local connection: host=127.0.0.1, port=3306, user=root, password=""

CREATE DATABASE IF NOT EXISTS `udsm_presence`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `udsm_presence`;

CREATE TABLE IF NOT EXISTS `users` (
  `uid` VARCHAR(64) NOT NULL PRIMARY KEY,
  `email` VARCHAR(255) NOT NULL UNIQUE,
  `display_name` VARCHAR(255) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `password_salt` VARCHAR(255) NOT NULL,
  `email_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `verification_code_hash` VARCHAR(255) NULL,
  `verification_expires_at` BIGINT NULL,
  `reset_code_hash` VARCHAR(255) NULL,
  `reset_expires_at` BIGINT NULL,
  `role` VARCHAR(32) NOT NULL DEFAULT 'student',
  `requested_role` VARCHAR(32) NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'active',
  `registration_number` VARCHAR(64) NULL,
  `programme` VARCHAR(255) NULL,
  `year_of_study` VARCHAR(64) NULL,
  `registrar_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `consent_accepted` TINYINT(1) NOT NULL DEFAULT 0,
  `consent_version` VARCHAR(64) NULL,
  `consent_at` VARCHAR(64) NULL,
  `has_biometric_template` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  INDEX `idx_users_role` (`role`),
  INDEX `idx_users_reg_number` (`registration_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `biometric_templates` (
  `uid` VARCHAR(64) NOT NULL PRIMARY KEY,
  `template_hash` VARCHAR(255) NOT NULL,
  `vector_json` TEXT NOT NULL,
  `consent_version` VARCHAR(64) NOT NULL,
  `enrolled_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  CONSTRAINT `fk_biometric_user`
    FOREIGN KEY (`uid`) REFERENCES `users`(`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `official_students` (
  `reg_number` VARCHAR(64) NOT NULL PRIMARY KEY,
  `full_name` VARCHAR(255) NOT NULL,
  `programme` VARCHAR(255) NOT NULL,
  `year_of_study` VARCHAR(64) NOT NULL,
  `email` VARCHAR(255) NULL,
  `academic_status` VARCHAR(32) NOT NULL DEFAULT 'active',
  `imported_by` VARCHAR(255) NOT NULL,
  `imported_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `venues` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `name` VARCHAR(255) NOT NULL,
  `building` VARCHAR(255) NOT NULL,
  `campus_zone` VARCHAR(255) NOT NULL,
  `wifi_ssid` VARCHAR(255) NOT NULL,
  `capacity` INT NOT NULL DEFAULT 60,
  `created_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `courses` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `code` VARCHAR(64) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `department` VARCHAR(255) NOT NULL,
  `programme` VARCHAR(255) NOT NULL,
  `lecturer_uid` VARCHAR(64) NOT NULL,
  `lecturer_name` VARCHAR(255) NOT NULL,
  `semester` VARCHAR(128) NULL,
  `visibility` VARCHAR(32) NOT NULL DEFAULT 'campus',
  `created_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sessions` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `course_id` VARCHAR(64) NOT NULL,
  `course_code` VARCHAR(64) NOT NULL,
  `course_title` VARCHAR(255) NOT NULL,
  `programme` VARCHAR(255) NOT NULL,
  `session_type` VARCHAR(32) NOT NULL,
  `room` VARCHAR(255) NOT NULL,
  `wifi_ssid` VARCHAR(255) NOT NULL,
  `campus_zone` VARCHAR(255) NULL,
  `date_str` VARCHAR(32) NOT NULL,
  `start_time` VARCHAR(32) NOT NULL,
  `end_time` VARCHAR(32) NOT NULL,
  `late_threshold_minutes` INT NOT NULL DEFAULT 15,
  `grace_period_minutes` INT NOT NULL DEFAULT 15,
  `expected_students` INT NULL,
  `lecturer_uid` VARCHAR(64) NOT NULL,
  `lecturer_name` VARCHAR(255) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'scheduled',
  `visibility` VARCHAR(32) NOT NULL DEFAULT 'campus',
  `created_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  INDEX `idx_sessions_date` (`date_str`),
  CONSTRAINT `fk_session_course`
    FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `attendance_records` (
  `session_id` VARCHAR(64) NOT NULL,
  `student_uid` VARCHAR(64) NOT NULL,
  `course_id` VARCHAR(64) NOT NULL,
  `course_code` VARCHAR(64) NOT NULL,
  `lecturer_uid` VARCHAR(64) NOT NULL,
  `student_name` VARCHAR(255) NOT NULL,
  `registration_number` VARCHAR(64) NOT NULL,
  `status` VARCHAR(32) NOT NULL,
  `method` VARCHAR(32) NOT NULL,
  `liveness_passed` TINYINT(1) NOT NULL DEFAULT 0,
  `face_match_score` DOUBLE NOT NULL DEFAULT 0,
  `wifi_ssid` VARCHAR(255) NULL,
  `location_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `distance_meters` DOUBLE NULL,
  `is_manual` TINYINT(1) NOT NULL DEFAULT 0,
  `manual_reason` TEXT NULL,
  `marked_by_uid` VARCHAR(64) NULL,
  `marked_by_name` VARCHAR(255) NULL,
  `checked_in_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`session_id`, `student_uid`),
  CONSTRAINT `fk_record_session`
    FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `actor_uid` VARCHAR(64) NOT NULL,
  `actor_email` VARCHAR(255) NOT NULL,
  `actor_role` VARCHAR(64) NOT NULL,
  `action` VARCHAR(64) NOT NULL,
  `target_id` VARCHAR(128) NULL,
  `details` TEXT NOT NULL,
  `old_value` TEXT NULL,
  `new_value` TEXT NULL,
  `created_at` VARCHAR(64) NOT NULL,
  INDEX `idx_audit_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `system_settings` (
  `id` INT NOT NULL PRIMARY KEY,
  `campus_name` VARCHAR(255) NOT NULL,
  `allowed_ssids_json` TEXT NOT NULL,
  `coict_lat` DOUBLE NOT NULL,
  `coict_lng` DOUBLE NOT NULL,
  `max_radius_meters` INT NOT NULL,
  `default_late_lecture_min` INT NOT NULL,
  `default_late_tutorial_min` INT NOT NULL,
  `default_late_practical_min` INT NOT NULL,
  `exam_eligibility_threshold` INT NOT NULL,
  `updated_by` VARCHAR(255) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
