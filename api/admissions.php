<?php
declare(strict_types=1);

require_once __DIR__ . '/_rules.php';

$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    // ---------------------------------------------------------------
    // READ: clerks see all admissions, nurses see only their own ward
    // ---------------------------------------------------------------
    case 'GET':
        $user = require_role(['admitting_clerk', 'nurse_station']);

        $sql = 'SELECT a.id, a.patient_name, a.patient_age, a.patient_gender,
                       a.bed_id, a.admission_date, a.discharge_date, a.status,
                       b.bed_number, b.ward_id, w.ward_name
                FROM admissions a
                JOIN beds b ON b.id = a.bed_id
                JOIN wards w ON w.id = b.ward_id';

        if (($user['role'] ?? '') === 'nurse_station') {
            $sql .= ' WHERE b.ward_id = ?';
            $stmt = db()->prepare($sql . ' ORDER BY a.id DESC');
            $stmt->execute([(int)$user['ward_id']]);
            json_out($stmt->fetchAll());
        }

        json_out(db()->query($sql . ' ORDER BY a.id DESC')->fetchAll());

    // ---------------------------------------------------------------
    // CREATE: clerks admit a patient into a vacant bed
    // ---------------------------------------------------------------
    case 'POST':
        require_role(['admitting_clerk']);
        $data = json_in();

        $patient_name = trim((string)($data['patient_name'] ?? ''));
        $patient_age = (int)($data['patient_age'] ?? 0);
        $patient_gender = (string)($data['patient_gender'] ?? '');
        $bed_id = (int)($data['bed_id'] ?? 0);

        if ($patient_name === '' || mb_strlen($patient_name) > 100) {
            json_out(['error' => 'Patient name is required (max 100 characters)'], 422);
        }

        if ($patient_age < 0 || $patient_age > 120) {
            json_out(['error' => 'Patient age must be between 0 and 120'], 422);
        }

        if (!in_array($patient_gender, ['male', 'female', 'other'], true)) {
            json_out(['error' => 'Invalid patient gender'], 422);
        }

        if ($bed_id <= 0) {
            json_out(['error' => 'Valid bed_id is required'], 422);
        }

        $pdo = db();

        try {
            $pdo->beginTransaction();

            $stmt = $pdo->prepare(
                'SELECT id, ward_id, status FROM beds WHERE id = ? FOR UPDATE'
            );
            $stmt->execute([$bed_id]);
            $bed = $stmt->fetch();

            if (!$bed) {
                $pdo->rollBack();
                json_out(['error' => 'Bed not found'], 404);
            }

            if ($bed['status'] !== 'available') {
                $pdo->rollBack();
                json_out([
                    'error' => 'Bed is not available',
                    'current_status' => $bed['status']
                ], 409);
            }

            $stmt = $pdo->prepare(
                'INSERT INTO admissions
                    (patient_name, patient_age, patient_gender, bed_id, status)
                 VALUES (?, ?, ?, ?, "admitted")'
            );
            $stmt->execute([$patient_name, $patient_age, $patient_gender, $bed_id]);

            $admission_id = (int)$pdo->lastInsertId();

            $stmt = $pdo->prepare(
                'UPDATE beds SET status = "occupied" WHERE id = ?'
            );
            $stmt->execute([$bed_id]);

            $pdo->commit();

            json_out([
                'ok' => true,
                'admission_id' => $admission_id,
                'bed_id' => $bed_id,
                'bed_status' => 'occupied'
            ], 201);
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

    // ---------------------------------------------------------------
    // UPDATE
    //   edit      -> clerks correct patient details
    //   discharge -> nurses, own ward only
    //   transfer  -> nurses, own ward only
    // ---------------------------------------------------------------
    case 'PUT':
        $user = require_role(['admitting_clerk', 'nurse_station']);

        $admission_id = (int)($_GET['id'] ?? 0);
        $data = json_in();
        $action = (string)($data['action'] ?? '');

        if ($admission_id <= 0) {
            json_out(['error' => 'Missing or invalid admission id'], 400);
        }

        if (!in_array($action, ['edit', 'discharge', 'transfer'], true)) {
            json_out(['error' => 'Action must be edit, discharge or transfer'], 422);
        }

        // ----- edit patient details (clerks only) -----
        if ($action === 'edit') {
            if (($user['role'] ?? '') !== 'admitting_clerk') {
                json_out(['error' => 'Only admitting clerks can edit patient details'], 403);
            }

            $patient_name = trim((string)($data['patient_name'] ?? ''));
            $patient_age = (int)($data['patient_age'] ?? -1);
            $patient_gender = (string)($data['patient_gender'] ?? '');

            if ($patient_name === '' || mb_strlen($patient_name) > 100) {
                json_out(['error' => 'Patient name is required (max 100 characters)'], 422);
            }

            if ($patient_age < 0 || $patient_age > 120) {
                json_out(['error' => 'Patient age must be between 0 and 120'], 422);
            }

            if (!in_array($patient_gender, ['male', 'female', 'other'], true)) {
                json_out(['error' => 'Invalid patient gender'], 422);
            }

            $check = db()->prepare('SELECT id FROM admissions WHERE id = ?');
            $check->execute([$admission_id]);

            if (!$check->fetch()) {
                json_out(['error' => 'Admission not found'], 404);
            }

            $stmt = db()->prepare(
                'UPDATE admissions
                 SET patient_name = ?, patient_age = ?, patient_gender = ?
                 WHERE id = ?'
            );
            $stmt->execute([$patient_name, $patient_age, $patient_gender, $admission_id]);

            json_out(['ok' => true, 'admission_id' => $admission_id]);
        }

        // ----- discharge / transfer (nurses only) -----
        if (($user['role'] ?? '') !== 'nurse_station') {
            json_out(['error' => 'Only nurse stations can discharge or transfer patients'], 403);
        }

        $pdo = db();

        try {
            $pdo->beginTransaction();

            $stmt = $pdo->prepare(
                'SELECT a.id, a.bed_id, a.status, b.ward_id
                 FROM admissions a
                 JOIN beds b ON b.id = a.bed_id
                 WHERE a.id = ?
                 FOR UPDATE'
            );
            $stmt->execute([$admission_id]);
            $admission = $stmt->fetch();

            if (!$admission) {
                $pdo->rollBack();
                json_out(['error' => 'Admission not found'], 404);
            }

            require_ward_access($user, (int)$admission['ward_id']);

            if ($admission['status'] !== 'admitted') {
                $pdo->rollBack();
                json_out(['error' => 'Admission is not currently active'], 409);
            }

            $old_bed_id = (int)$admission['bed_id'];

            if ($action === 'discharge') {
                $stmt = $pdo->prepare(
                    'UPDATE admissions
                     SET status = "discharged", discharge_date = NOW()
                     WHERE id = ?'
                );
                $stmt->execute([$admission_id]);

                $stmt = $pdo->prepare(
                    'UPDATE beds SET status = "cleaning" WHERE id = ?'
                );
                $stmt->execute([$old_bed_id]);

                $pdo->commit();

                json_out([
                    'ok' => true,
                    'action' => 'discharge',
                    'admission_id' => $admission_id,
                    'bed_id' => $old_bed_id,
                    'bed_status' => 'cleaning'
                ]);
            }

            // action === 'transfer'
            $new_bed_id = (int)($data['target_bed_id'] ?? 0);

            if ($new_bed_id <= 0 || $new_bed_id === $old_bed_id) {
                $pdo->rollBack();
                json_out(['error' => 'Provide a different valid target_bed_id'], 422);
            }

            $stmt = $pdo->prepare(
                'SELECT id, ward_id, status
                 FROM beds
                 WHERE id = ?
                 FOR UPDATE'
            );
            $stmt->execute([$new_bed_id]);
            $new_bed = $stmt->fetch();

            if (!$new_bed) {
                $pdo->rollBack();
                json_out(['error' => 'Target bed not found'], 404);
            }

            if ((int)$new_bed['ward_id'] !== (int)$admission['ward_id']) {
                $pdo->rollBack();
                json_out(['error' => 'Transfers are only allowed within the same ward'], 403);
            }

            if ($new_bed['status'] !== 'available') {
                $pdo->rollBack();
                json_out([
                    'error' => 'Target bed is not available',
                    'current_status' => $new_bed['status']
                ], 409);
            }

            $stmt = $pdo->prepare(
                'UPDATE admissions SET bed_id = ? WHERE id = ?'
            );
            $stmt->execute([$new_bed_id, $admission_id]);

            $stmt = $pdo->prepare(
                'UPDATE beds SET status = "cleaning" WHERE id = ?'
            );
            $stmt->execute([$old_bed_id]);

            $stmt = $pdo->prepare(
                'UPDATE beds SET status = "occupied" WHERE id = ?'
            );
            $stmt->execute([$new_bed_id]);

            $pdo->commit();

            json_out([
                'ok' => true,
                'action' => 'transfer',
                'admission_id' => $admission_id,
                'old_bed_id' => $old_bed_id,
                'old_bed_status' => 'cleaning',
                'new_bed_id' => $new_bed_id,
                'new_bed_status' => 'occupied'
            ]);
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

    // ---------------------------------------------------------------
    // DELETE: clerks delete discharged records only
    // ---------------------------------------------------------------
    case 'DELETE':
        require_role(['admitting_clerk']);

        $admission_id = (int)($_GET['id'] ?? 0);

        if ($admission_id <= 0) {
            json_out(['error' => 'Missing or invalid admission id'], 400);
        }

        $stmt = db()->prepare(
            'SELECT id, status FROM admissions WHERE id = ?'
        );
        $stmt->execute([$admission_id]);
        $admission = $stmt->fetch();

        if (!$admission) {
            json_out(['error' => 'Admission not found'], 404);
        }

        if ($admission['status'] !== 'discharged') {
            json_out([
                'error' => 'Cannot delete an active admission; discharge the patient first'
            ], 409);
        }

        $stmt = db()->prepare('DELETE FROM admissions WHERE id = ?');
        $stmt->execute([$admission_id]);

        json_out([
            'ok' => true,
            'admission_id' => $admission_id
        ]);

    default:
        header('Allow: GET, POST, PUT, DELETE');
        json_out(['error' => 'Method not allowed'], 405);
}   