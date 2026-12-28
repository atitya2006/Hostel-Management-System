-- SISTec Hostel Management System: all MySQL tables.
-- This file shows the structure of the database, without records.
-- The portal creates these tables by itself when backend/run.py starts, so this file is for reading.

CREATE DATABASE IF NOT EXISTS sistec_hostel_db CHARACTER SET utf8mb4;
USE sistec_hostel_db;

-- Who did what
CREATE TABLE IF NOT EXISTS `activity_logs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_name` varchar(120) NOT NULL,
  `role` varchar(20) NOT NULL,
  `module` varchar(40) NOT NULL,
  `action` varchar(300) NOT NULL,
  `severity` enum('Info','Success','Warning','Danger') NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_activity_logs_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Logins that were ended
CREATE TABLE IF NOT EXISTS `blocked_tokens` (
  `jti` varchar(36) NOT NULL,
  `expires_at` datetime NOT NULL,
  PRIMARY KEY (`jti`),
  KEY `ix_blocked_tokens_expires_at` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Events
CREATE TABLE IF NOT EXISTS `events` (
  `id` varchar(40) NOT NULL,
  `title` varchar(200) NOT NULL,
  `date` date NOT NULL,
  `category` varchar(40) NOT NULL,
  `audience` varchar(120) NOT NULL,
  `description` varchar(1000) NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_events_date` (`date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Hostel inventory
CREATE TABLE IF NOT EXISTS `inventory` (
  `id` varchar(40) NOT NULL,
  `name` varchar(120) NOT NULL,
  `category` varchar(40) NOT NULL,
  `block` varchar(80) NOT NULL,
  `quantity` int NOT NULL,
  `min_quantity` int NOT NULL,
  `condition` enum('Good','Needs repair','Damaged') NOT NULL,
  `updated_on` date NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Mess menu
CREATE TABLE IF NOT EXISTS `mess_menu` (
  `id` int NOT NULL AUTO_INCREMENT,
  `day` enum('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday') NOT NULL,
  `category` varchar(40) NOT NULL,
  `breakfast` varchar(300) NOT NULL,
  `lunch` varchar(300) NOT NULL,
  `dinner` varchar(300) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `day` (`day`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Notices
CREATE TABLE IF NOT EXISTS `notices` (
  `id` varchar(40) NOT NULL,
  `title` varchar(200) NOT NULL,
  `content` text NOT NULL,
  `category` varchar(40) NOT NULL,
  `priority` enum('Normal','Urgent') NOT NULL,
  `audience` varchar(120) NOT NULL,
  `pinned` tinyint(1) NOT NULL,
  `posted_by` varchar(120) NOT NULL,
  `date` date NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Rooms
CREATE TABLE IF NOT EXISTS `rooms` (
  `id` varchar(40) NOT NULL,
  `number` varchar(20) NOT NULL,
  `block` varchar(40) NOT NULL,
  `floor` varchar(40) NOT NULL,
  `type` varchar(40) NOT NULL,
  `capacity` int NOT NULL,
  `monthly_rent` decimal(10,2) NOT NULL,
  `under_maintenance` tinyint(1) NOT NULL,
  `amenities` varchar(500) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `number` (`number`),
  KEY `ix_rooms_block` (`block`),
  CONSTRAINT `ck_rooms_capacity` CHECK ((`capacity` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Login accounts (passwords are saved only as a hash)
CREATE TABLE IF NOT EXISTS `users` (
  `id` varchar(40) NOT NULL,
  `name` varchar(120) NOT NULL,
  `email` varchar(190) NOT NULL,
  `phone` varchar(25) NOT NULL,
  `role` enum('ADMIN','WARDEN','STUDENT','STAFF') NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `designation` varchar(120) NOT NULL,
  `department` varchar(120) NOT NULL,
  `is_active` tinyint(1) NOT NULL,
  `token_version` int NOT NULL,
  `last_login_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  KEY `ix_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Feedback on the mess
CREATE TABLE IF NOT EXISTS `mess_feedback` (
  `id` varchar(40) NOT NULL,
  `user_id` varchar(40) NOT NULL,
  `meal` enum('Breakfast','Lunch','Dinner') NOT NULL,
  `rating` int NOT NULL,
  `comment` varchar(500) NOT NULL,
  `date` date NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_mess_feedback_user_id` (`user_id`),
  CONSTRAINT `mess_feedback_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `ck_mess_feedback_rating` CHECK ((`rating` between 1 and 5))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Messages in the bell menu
CREATE TABLE IF NOT EXISTS `notifications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` varchar(40) NOT NULL,
  `type` varchar(30) NOT NULL,
  `title` varchar(150) NOT NULL,
  `message` varchar(300) NOT NULL,
  `link` varchar(200) NOT NULL,
  `is_read` tinyint(1) NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_notifications_user_id` (`user_id`),
  CONSTRAINT `notifications_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Requests for a new password
CREATE TABLE IF NOT EXISTS `password_resets` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` varchar(40) NOT NULL,
  `status` enum('requested','issued','used','dismissed') NOT NULL,
  `token_hash` varchar(64) DEFAULT NULL,
  `expires_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `token_hash` (`token_hash`),
  KEY `ix_password_resets_user_id` (`user_id`),
  CONSTRAINT `password_resets_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Hostel staff
CREATE TABLE IF NOT EXISTS `staff` (
  `id` varchar(40) NOT NULL,
  `user_id` varchar(40) DEFAULT NULL,
  `name` varchar(120) NOT NULL,
  `designation` varchar(120) NOT NULL,
  `department` varchar(120) NOT NULL,
  `phone` varchar(25) NOT NULL,
  `email` varchar(190) NOT NULL,
  `salary` decimal(10,2) NOT NULL,
  `shift` varchar(60) NOT NULL,
  `joined` date NOT NULL,
  `status` enum('Active','Inactive') NOT NULL,
  `attendance_status` varchar(10) NOT NULL,
  `attendance_date` date DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `user_id` (`user_id`),
  CONSTRAINT `staff_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Students of the hostel
CREATE TABLE IF NOT EXISTS `students` (
  `id` varchar(40) NOT NULL,
  `user_id` varchar(40) DEFAULT NULL,
  `enrollment_no` varchar(30) DEFAULT NULL,
  `name` varchar(120) NOT NULL,
  `father_name` varchar(120) NOT NULL,
  `mother_name` varchar(120) NOT NULL,
  `course` varchar(40) NOT NULL,
  `branch` varchar(80) NOT NULL,
  `year` varchar(20) NOT NULL,
  `semester` varchar(20) NOT NULL,
  `phone` varchar(25) NOT NULL,
  `email` varchar(190) DEFAULT NULL,
  `address` varchar(500) NOT NULL,
  `emergency_contact` varchar(25) NOT NULL,
  `blood_group` varchar(5) NOT NULL,
  `gender` varchar(10) NOT NULL,
  `hostel_type` varchar(20) NOT NULL,
  `id_proof` varchar(60) NOT NULL,
  `photo_file` varchar(40) NOT NULL,
  `admission_date` date NOT NULL,
  `status` enum('Active','On Leave','Inactive') NOT NULL,
  `verification` varchar(30) NOT NULL,
  `is_removed` tinyint(1) NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `enrollment_no` (`enrollment_no`),
  UNIQUE KEY `user_id` (`user_id`),
  KEY `ix_students_name` (`name`),
  KEY `ix_students_photo_file` (`photo_file`),
  CONSTRAINT `students_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Daily attendance
CREATE TABLE IF NOT EXISTS `attendance` (
  `id` int NOT NULL AUTO_INCREMENT,
  `student_id` varchar(40) NOT NULL,
  `date` date NOT NULL,
  `status` enum('Present','Absent','Leave') NOT NULL,
  `remarks` varchar(300) NOT NULL,
  `marked_by` varchar(40) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_attendance_per_day` (`student_id`,`date`),
  KEY `marked_by` (`marked_by`),
  KEY `ix_attendance_date` (`date`),
  CONSTRAINT `attendance_ibfk_1` FOREIGN KEY (`marked_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `attendance_ibfk_2` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Complaints
CREATE TABLE IF NOT EXISTS `complaints` (
  `id` varchar(40) NOT NULL,
  `student_id` varchar(40) NOT NULL,
  `room` varchar(20) NOT NULL,
  `category` varchar(40) NOT NULL,
  `priority` enum('Low','Medium','High') NOT NULL,
  `subject` varchar(150) NOT NULL,
  `description` varchar(1000) NOT NULL,
  `status` enum('Pending','In Progress','Resolved') NOT NULL,
  `staff_id` varchar(40) DEFAULT NULL,
  `resolution_note` varchar(500) NOT NULL,
  `date` date NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_complaints_staff_id` (`staff_id`),
  KEY `ix_complaints_status` (`status`),
  KEY `ix_complaints_student_id` (`student_id`),
  CONSTRAINT `complaints_ibfk_1` FOREIGN KEY (`staff_id`) REFERENCES `staff` (`id`) ON DELETE SET NULL,
  CONSTRAINT `complaints_ibfk_2` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Fee bills
CREATE TABLE IF NOT EXISTS `fees` (
  `id` varchar(40) NOT NULL,
  `student_id` varchar(40) NOT NULL,
  `month` varchar(40) NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `due_date` date NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_fee_per_month` (`student_id`,`month`),
  KEY `ix_fees_due_date` (`due_date`),
  CONSTRAINT `fees_ibfk_1` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `ck_fees_amount` CHECK ((`amount` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Gate passes
CREATE TABLE IF NOT EXISTS `gate_pass` (
  `id` varchar(40) NOT NULL,
  `student_id` varchar(40) NOT NULL,
  `destination` varchar(150) NOT NULL,
  `reason` varchar(500) NOT NULL,
  `departure` datetime NOT NULL,
  `expected_return` datetime NOT NULL,
  `status` enum('Pending','Approved','Rejected') NOT NULL,
  `approved_by` varchar(40) DEFAULT NULL,
  `reviewed_by` varchar(120) NOT NULL,
  `applied_on` date NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `approved_by` (`approved_by`),
  KEY `ix_gate_pass_status` (`status`),
  KEY `ix_gate_pass_student_id` (`student_id`),
  CONSTRAINT `gate_pass_ibfk_1` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `gate_pass_ibfk_2` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Leave requests
CREATE TABLE IF NOT EXISTS `leave_requests` (
  `id` varchar(40) NOT NULL,
  `student_id` varchar(40) NOT NULL,
  `type` varchar(40) NOT NULL,
  `from_date` date NOT NULL,
  `to_date` date NOT NULL,
  `reason` varchar(500) NOT NULL,
  `contact` varchar(25) NOT NULL,
  `status` enum('Pending','Approved','Rejected') NOT NULL,
  `reviewed_by` varchar(120) NOT NULL,
  `applied_on` date NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_leave_requests_student_id` (`student_id`),
  CONSTRAINT `leave_requests_ibfk_1` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Registration requests for the admin
CREATE TABLE IF NOT EXISTS `registrations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source` enum('online','office') NOT NULL,
  `student_id` varchar(40) DEFAULT NULL,
  `name` varchar(120) NOT NULL,
  `enrollment_no` varchar(30) NOT NULL,
  `email` varchar(190) NOT NULL,
  `phone` varchar(25) NOT NULL,
  `course` varchar(40) NOT NULL,
  `branch` varchar(80) NOT NULL,
  `year` varchar(20) NOT NULL,
  `semester` varchar(20) NOT NULL,
  `gender` varchar(10) NOT NULL,
  `hostel_type` varchar(20) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `photo_file` varchar(40) NOT NULL,
  `status` enum('pending','approved','rejected') NOT NULL,
  `waiting_email` varchar(190) GENERATED ALWAYS AS (if((`status` = _utf8mb4'pending'),`email`,NULL)) STORED,
  `registered_by` varchar(120) NOT NULL,
  `reviewed_by` varchar(120) NOT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `review_note` varchar(300) NOT NULL,
  `token_hash` varchar(64) DEFAULT NULL,
  `token_expires` datetime DEFAULT NULL,
  `email_status` enum('waiting','sending','sent','failed') NOT NULL,
  `email_error` varchar(200) NOT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `token_hash` (`token_hash`),
  UNIQUE KEY `waiting_email` (`waiting_email`),
  KEY `ix_registrations_email` (`email`),
  KEY `ix_registrations_enrollment_no` (`enrollment_no`),
  KEY `ix_registrations_status` (`status`),
  KEY `ix_registrations_student_id` (`student_id`),
  CONSTRAINT `registrations_ibfk_1` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Which student lives in which room
CREATE TABLE IF NOT EXISTS `room_allocations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `student_id` varchar(40) NOT NULL,
  `room_id` varchar(40) NOT NULL,
  `allocated_on` date NOT NULL,
  `released_on` date DEFAULT NULL,
  `active` tinyint(1) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_one_room_per_student` (`student_id`,`active`),
  KEY `ix_room_allocations_room_id` (`room_id`),
  CONSTRAINT `room_allocations_ibfk_1` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`) ON DELETE CASCADE,
  CONSTRAINT `room_allocations_ibfk_2` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Visitor log
CREATE TABLE IF NOT EXISTS `visitors` (
  `id` varchar(40) NOT NULL,
  `student_id` varchar(40) NOT NULL,
  `name` varchar(120) NOT NULL,
  `phone` varchar(25) NOT NULL,
  `relation` varchar(40) NOT NULL,
  `purpose` varchar(300) NOT NULL,
  `id_proof` varchar(60) NOT NULL,
  `check_in` datetime NOT NULL,
  `check_out` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_visitors_student_id` (`student_id`),
  CONSTRAINT `visitors_ibfk_1` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Payments of the bills
CREATE TABLE IF NOT EXISTS `payments` (
  `id` varchar(40) NOT NULL,
  `fee_id` varchar(40) NOT NULL,
  `student_id` varchar(40) NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `payment_date` date NOT NULL,
  `method` enum('UPI','Card','Net Banking','Bank Transfer','Cash') NOT NULL,
  `transaction_reference` varchar(80) DEFAULT NULL,
  `status` enum('Pending','Paid','Failed','Refunded') NOT NULL,
  `confirmed_by` varchar(40) DEFAULT NULL,
  `confirmed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `transaction_reference` (`transaction_reference`),
  KEY `confirmed_by` (`confirmed_by`),
  KEY `ix_payments_fee_id` (`fee_id`),
  KEY `ix_payments_student_id` (`student_id`),
  CONSTRAINT `payments_ibfk_1` FOREIGN KEY (`confirmed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `payments_ibfk_2` FOREIGN KEY (`fee_id`) REFERENCES `fees` (`id`),
  CONSTRAINT `payments_ibfk_3` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `ck_payments_amount` CHECK ((`amount` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
