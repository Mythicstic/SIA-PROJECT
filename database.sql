-- Your tables and sample data.
-- The server imports this file into YOUR database whenever it changes
-- (that resets the tables, so keep your sample data in here).
-- Do NOT add CREATE DATABASE or USE lines; the server picks the database for you.

CREATE TABLE notes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO notes (title) VALUES
  ('Welcome! This note came from database.sql'),
  ('Edit or delete me to test your API');

-- KamaLumina: Hospital Bed Availability
-- Developer: Jules Vincent Oco (BSIT-3A)
-- Your server handles the database selection and import.
-- Keep sample data in this file because the server resets tables.

-- =====================================================
-- 1. WARDS TABLE
-- =====================================================

CREATE TABLE wards (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ward_name VARCHAR(100) NOT NULL,
  ward_type VARCHAR(50) NOT NULL,
  floor_number INT NOT NULL,
  description TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO wards (ward_name, ward_type, floor_number, description) VALUES
('Medical Ward', 'General', 1, 'General medical patients'),
('Surgical Ward', 'Surgical', 2, 'Patients requiring surgical care'),
('Pediatric Ward', 'Pediatric', 3, 'Care for children');

-- =====================================================
-- 2. USERS TABLE
-- =====================================================

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  role ENUM('admitting_clerk', 'nurse_station') NOT NULL,
  ward_id INT NULL,

  FOREIGN KEY (ward_id) REFERENCES wards(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Sample accounts
-- Replace these sample password hashes with hashes generated
-- using PHP password_hash() before using them for login.

INSERT INTO users
(username, password_hash, full_name, role, ward_id)
VALUES
('clerk1', 'REPLACE_WITH_PASSWORD_HASH',
 'Sample Admitting Clerk', 'admitting_clerk', NULL),

('nurse1', 'REPLACE_WITH_PASSWORD_HASH',
 'Sample Medical Ward Nurse', 'nurse_station', 1),

('nurse2', 'REPLACE_WITH_PASSWORD_HASH',
 'Sample Surgical Ward Nurse', 'nurse_station', 2);

-- =====================================================
-- 3. BEDS TABLE
-- =====================================================

CREATE TABLE beds (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ward_id INT NOT NULL,
  bed_number VARCHAR(20) NOT NULL,
  status ENUM(
    'available',
    'occupied',
    'cleaning',
    'maintenance'
  ) NOT NULL DEFAULT 'available',

  UNIQUE (ward_id, bed_number),

  FOREIGN KEY (ward_id) REFERENCES wards(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Sample beds for testing admission rules

INSERT INTO beds (ward_id, bed_number, status) VALUES
(1, 'M-01', 'available'),
(1, 'M-02', 'occupied'),
(1, 'M-03', 'cleaning'),
(1, 'M-04', 'maintenance'),
(2, 'S-01', 'available'),
(2, 'S-02', 'occupied'),
(3, 'P-01', 'available');

-- =====================================================
-- 4. ADMISSIONS TABLE
-- =====================================================

CREATE TABLE admissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  patient_name VARCHAR(100) NOT NULL,
  patient_age INT NOT NULL,
  patient_gender ENUM('male', 'female', 'other') NOT NULL,
  bed_id INT NOT NULL,
  admission_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  discharge_date DATETIME NULL,
  status ENUM('admitted', 'discharged') NOT NULL DEFAULT 'admitted',

  FOREIGN KEY (bed_id) REFERENCES beds(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Sample active admissions
-- Bed IDs 2 and 6 are occupied by these patients.

INSERT INTO admissions
(patient_name, patient_age, patient_gender, bed_id,
 admission_date, discharge_date, status)
VALUES
('Juan Dela Cruz', 45, 'male', 2,
 '2026-11-20 09:00:00', NULL, 'admitted'),

('Maria Santos', 32, 'female', 6,
 '2026-11-21 10:30:00', NULL, 'admitted');