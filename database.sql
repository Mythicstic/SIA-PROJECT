-- KamaLumina: Hospital Bed Availability
-- Developer: Jules Vincent Oco (BSIT-3A)
-- Sample data only. Safe to import more than once.
DROP TABLE IF EXISTS admissions;

DROP TABLE IF EXISTS beds;

DROP TABLE IF EXISTS users;

DROP TABLE IF EXISTS wards;

-- 1. WARDS
CREATE TABLE
  wards (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ward_name VARCHAR(100) NOT NULL,
    ward_type VARCHAR(50) NOT NULL,
    floor_number INT NOT NULL,
    description TEXT
  ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

INSERT INTO
  wards (ward_name, ward_type, floor_number, description)
VALUES
  (
    'Medical Ward',
    'General',
    1,
    'General medical patients'
  ),
  (
    'Surgical Ward',
    'Surgical',
    2,
    'Patients requiring surgical care'
  ),
  (
    'Pediatric Ward',
    'Pediatric',
    3,
    'Care for children'
  ),
  (
    'Maternity Ward',
    'Obstetrics',
    4,
    'Care for mothers and newborns'
  );

-- 2. USERS (sample password for every account is listed in the README)
CREATE TABLE
  users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    role ENUM ('admitting_clerk', 'nurse_station') NOT NULL,
    ward_id INT NULL,
    FOREIGN KEY (ward_id) REFERENCES wards (id)
  ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

INSERT INTO users (username, password_hash, full_name, role, ward_id) VALUES
('clerk1', '$2y$10$ZnlZna4K8UHSICzB67aNN.M971gSoP41lDL8ZQSnCTWcdGtFmzjmS', 'Admitting Clerk', 'admitting_clerk', NULL),
('nurse1', '$2y$10$ZnlZna4K8UHSICzB67aNN.M971gSoP41lDL8ZQSnCTWcdGtFmzjmS', 'Medical Ward Nurse', 'nurse_station', 1),
('nurse2', '$2y$10$ZnlZna4K8UHSICzB67aNN.M971gSoP41lDL8ZQSnCTWcdGtFmzjmS', 'Surgical Ward Nurse', 'nurse_station', 2),
('nurse3', '$2y$10$ZnlZna4K8UHSICzB67aNN.M971gSoP41lDL8ZQSnCTWcdGtFmzjmS', 'Maternity Ward Nurse', 'nurse_station', 4),
('nurse4', '$2y$10$ZnlZna4K8UHSICzB67aNN.M971gSoP41lDL8ZQSnCTWcdGtFmzjmS', 'Pediatric Ward Nurse', 'nurse_station', 3);
-- 3. BEDS
CREATE TABLE
  beds (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ward_id INT NOT NULL,
    bed_number VARCHAR(20) NOT NULL,
    status ENUM (
      'available',
      'occupied',
      'cleaning',
      'maintenance'
    ) NOT NULL DEFAULT 'available',
    UNIQUE (ward_id, bed_number),
    FOREIGN KEY (ward_id) REFERENCES wards (id)
  ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

INSERT INTO
  beds (ward_id, bed_number, status)
VALUES
  (1, 'M-01', 'available'),
  (1, 'M-02', 'occupied'),
  (1, 'M-03', 'cleaning'),
  (1, 'M-04', 'maintenance'),
  (1, 'M-05', 'available'),
  (2, 'S-01', 'available'),
  (2, 'S-02', 'occupied'),
  (2, 'S-03', 'available'),
  (3, 'P-01', 'available'),
  (3, 'P-02', 'available'),
  (4, 'MT-01', 'available'),
  (4, 'MT-02', 'available');

-- 4. ADMISSIONS (beds 2 and 7 are the occupied ones above)
CREATE TABLE
  admissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    patient_name VARCHAR(100) NOT NULL,
    patient_age INT NOT NULL,
    patient_gender ENUM ('male', 'female', 'other') NOT NULL,
    bed_id INT NOT NULL,
    admission_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    discharge_date DATETIME NULL,
    status ENUM ('admitted', 'discharged') NOT NULL DEFAULT 'admitted',
    FOREIGN KEY (bed_id) REFERENCES beds (id)
  ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

INSERT INTO
  admissions (
    patient_name,
    patient_age,
    patient_gender,
    bed_id,
    admission_date,
    discharge_date,
    status
  )
VALUES
  (
    'Juan Dela Cruz',
    45,
    'male',
    2,
    '2026-11-20 09:00:00',
    NULL,
    'admitted'
  ),
  (
    'Maria Santos',
    32,
    'female',
    7,
    '2026-11-21 10:30:00',
    NULL,
    'admitted'
  ),
  (
    'Pedro Reyes',
    60,
    'male',
    3,
    '2026-11-18 08:00:00',
    '2026-11-22 14:00:00',
    'discharged'
  );