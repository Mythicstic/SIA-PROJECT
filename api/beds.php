<?php

declare(strict_types=1);

require_once __DIR__ . '/_rules.php';

/**
 * Write a bed activity record.
 */
function log_bed_activity(
    PDO $pdo,
    array $bed,
    array $user,
    string $action,
    ?string $previous_status,
    ?string $new_status,
    string $details
): void {
    $stmt = $pdo->prepare(
        'INSERT INTO bed_activity_logs
            (bed_id, ward_id, user_id, bed_number, ward_name,
             action, previous_status, new_status, details)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );

    $stmt->execute([
        $bed['id'] ?? null,
        $bed['ward_id'] ?? null,
        $user['id'] ?? null,
        $bed['bed_number'] ?? null,
        $bed['ward_name'] ?? null,
        $action,
        $previous_status,
        $new_status,
        $details
    ]);
}

$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        $user = require_role(['admitting_clerk', 'nurse_station']);

        if (($user['role'] ?? '') === 'nurse_station') {
            $stmt = db()->prepare(
                'SELECT b.id, b.ward_id, w.ward_name, b.bed_number, b.status
                 FROM beds b
                 JOIN wards w ON w.id = b.ward_id
                 WHERE b.ward_id = ?
                 ORDER BY b.id'
            );
            $stmt->execute([(int)$user['ward_id']]);
            json_out($stmt->fetchAll());
        }

        json_out(db()->query(
            'SELECT b.id, b.ward_id, w.ward_name, b.bed_number, b.status
             FROM beds b
             JOIN wards w ON w.id = b.ward_id
             ORDER BY b.ward_id, b.id'
        )->fetchAll());


    case 'POST':
        $user = require_role(['admitting_clerk']);
        $data = json_in();

        $ward_id = (int)($data['ward_id'] ?? 0);
        $bed_number = trim((string)($data['bed_number'] ?? ''));
        $status = trim((string)($data['status'] ?? 'available'));

        if ($ward_id <= 0) {
            json_out(['error' => 'Ward is required'], 400);
        }

        $allowed_statuses = ['available', 'maintenance'];

        if (!in_array($status, $allowed_statuses, true)) {
            json_out(['error' => 'Invalid bed status'], 422);
        }

        $ward = db()->prepare(
            'SELECT id, ward_name FROM wards WHERE id = ?'
        );
        $ward->execute([$ward_id]);
        $ward_row = $ward->fetch();

        if (!$ward_row) {
            json_out(['error' => 'Ward not found'], 404);
        }

        // Auto-generate the next bed number when none is typed.
        if ($bed_number === '') {
            $nums = db()->prepare(
                'SELECT bed_number FROM beds WHERE ward_id = ?'
            );
            $nums->execute([$ward_id]);

            $prefix = '';
            $max = 0;
            $width = 2;

            foreach ($nums->fetchAll() as $row) {
                if (preg_match('/^(.*?)(\d+)$/', (string)$row['bed_number'], $m)) {
                    $n = (int)$m[2];

                    if ($n >= $max) {
                        $max = $n;
                        $prefix = $m[1];
                        $width = max(2, strlen($m[2]));
                    }
                }
            }

            if ($prefix === '' && $max === 0) {
                $prefix = strtoupper(substr((string)$ward_row['ward_name'], 0, 1)) . '-';
            }

            $bed_number = $prefix . str_pad(
                (string)($max + 1),
                $width,
                '0',
                STR_PAD_LEFT
            );
        }

        $existing = db()->prepare(
            'SELECT id FROM beds WHERE ward_id = ? AND bed_number = ?'
        );
        $existing->execute([$ward_id, $bed_number]);

        if ($existing->fetch()) {
            json_out(['error' => 'Bed number already exists in this ward'], 409);
        }

        $pdo = db();

        $stmt = $pdo->prepare(
            'INSERT INTO beds (ward_id, bed_number, status)
             VALUES (?, ?, ?)'
        );
        $stmt->execute([$ward_id, $bed_number, $status]);

        $bed_id = (int)$pdo->lastInsertId();

        $bed_for_log = [
            'id' => $bed_id,
            'ward_id' => $ward_id,
            'bed_number' => $bed_number,
            'ward_name' => $ward_row['ward_name']
        ];

        log_bed_activity(
            $pdo,
            $bed_for_log,
            $user,
            'bed_created',
            null,
            $status,
            "Bed {$bed_number} was created in {$ward_row['ward_name']}."
        );

        json_out([
            'ok' => true,
            'bed_id' => $bed_id,
            'bed_number' => $bed_number,
            'status' => $status
        ], 201);


    case 'PUT':
        $user = require_role(['admitting_clerk', 'nurse_station']);
        $data = json_in();

        $bed_id = (int)($_GET['id'] ?? 0);

        if ($bed_id <= 0) {
            json_out(['error' => 'Missing or invalid bed id'], 400);
        }

        $stmt = db()->prepare(
            'SELECT b.id, b.ward_id, b.bed_number, b.status, w.ward_name
             FROM beds b
             JOIN wards w ON w.id = b.ward_id
             WHERE b.id = ?'
        );
        $stmt->execute([$bed_id]);
        $bed = $stmt->fetch();

        if (!$bed) {
            json_out(['error' => 'Bed not found'], 404);
        }

        // Admitting clerk: edit bed number and/or ward.
        if (($user['role'] ?? '') === 'admitting_clerk') {
            $ward_id = (int)($data['ward_id'] ?? $bed['ward_id']);
            $bed_number = trim((string)($data['bed_number'] ?? $bed['bed_number']));

            if ($ward_id <= 0 || $bed_number === '') {
                json_out(['error' => 'Ward and bed number are required'], 400);
            }

            if (in_array($bed['status'], ['occupied', 'cleaning'], true)) {
                json_out([
                    'error' => 'Cannot edit an occupied or cleaning bed'
                ], 409);
            }

            $ward = db()->prepare(
                'SELECT id, ward_name FROM wards WHERE id = ?'
            );
            $ward->execute([$ward_id]);
            $new_ward = $ward->fetch();

            if (!$new_ward) {
                json_out(['error' => 'Ward not found'], 404);
            }

            $existing = db()->prepare(
                'SELECT id FROM beds
                 WHERE ward_id = ? AND bed_number = ? AND id != ?'
            );
            $existing->execute([$ward_id, $bed_number, $bed_id]);

            if ($existing->fetch()) {
                json_out([
                    'error' => 'Bed number already exists in this ward'
                ], 409);
            }

            $update = db()->prepare(
                'UPDATE beds SET ward_id = ?, bed_number = ? WHERE id = ?'
            );
            $update->execute([$ward_id, $bed_number, $bed_id]);

            $updated_bed = [
                'id' => $bed_id,
                'ward_id' => $ward_id,
                'bed_number' => $bed_number,
                'ward_name' => $new_ward['ward_name']
            ];

            log_bed_activity(
                db(),
                $updated_bed,
                $user,
                'bed_edited',
                $bed['status'],
                $bed['status'],
                "Bed {$bed['bed_number']} in {$bed['ward_name']} was edited to {$bed_number} in {$new_ward['ward_name']}."
            );

            json_out([
                'ok' => true,
                'bed_id' => $bed_id,
                'ward_id' => $ward_id,
                'bed_number' => $bed_number,
                'status' => $bed['status']
            ]);
        }

        // Nurse station: retain the existing bed-status workflow.
        $status = trim((string)($data['status'] ?? ''));

        if (!in_array($status, ['available', 'maintenance'], true)) {
            json_out([
                'error' => 'You can only mark a bed available or under maintenance'
            ], 422);
        }

        require_ward_access($user, (int)$bed['ward_id']);

        if ($bed['status'] === 'occupied') {
            json_out([
                'error' => 'Occupied beds can only be changed through discharge or transfer'
            ], 409);
        }

        $current_status = $bed['status'];

        $valid_transition =
            ($current_status === 'cleaning' && $status === 'available') ||
            ($current_status === 'available' && $status === 'maintenance') ||
            ($current_status === 'maintenance' && $status === 'available');

        if (!$valid_transition) {
            json_out([
                'error' => "Cannot change bed status from {$current_status} to {$status}"
            ], 409);
        }

        $update = db()->prepare(
            'UPDATE beds SET status = ? WHERE id = ?'
        );
        $update->execute([$status, $bed_id]);

        log_bed_activity(
            db(),
            $bed,
            $user,
            'bed_status_changed',
            $current_status,
            $status,
            "Bed {$bed['bed_number']} status changed from {$current_status} to {$status}."
        );

        json_out([
            'ok' => true,
            'bed_id' => $bed_id,
            'status' => $status
        ]);


    case 'DELETE':
        $user = require_role(['admitting_clerk']);

        $bed_id = (int)($_GET['id'] ?? 0);

        if ($bed_id <= 0) {
            json_out(['error' => 'Missing or invalid bed id'], 400);
        }

        $stmt = db()->prepare(
            'SELECT b.id, b.ward_id, b.bed_number, b.status, w.ward_name
             FROM beds b
             JOIN wards w ON w.id = b.ward_id
             WHERE b.id = ?'
        );
        $stmt->execute([$bed_id]);
        $bed = $stmt->fetch();

        if (!$bed) {
            json_out(['error' => 'Bed not found'], 404);
        }

        if (in_array($bed['status'], ['occupied', 'cleaning'], true)) {
            json_out([
                'error' => 'Cannot delete an occupied or cleaning bed'
            ], 409);
        }

        $admission = db()->prepare(
            'SELECT id FROM admissions WHERE bed_id = ? LIMIT 1'
        );
        $admission->execute([$bed_id]);

        if ($admission->fetch()) {
            json_out([
                'error' => 'Cannot delete a bed with admission records'
            ], 409);
        }

        // Save the log before deleting the bed, since the log's bed_id
        // may become NULL due to the foreign-key ON DELETE rule.
        log_bed_activity(
            db(),
            $bed,
            $user,
            'bed_deleted',
            $bed['status'],
            null,
            "Bed {$bed['bed_number']} was deleted from {$bed['ward_name']}."
        );

        $stmt = db()->prepare('DELETE FROM beds WHERE id = ?');
        $stmt->execute([$bed_id]);

        json_out([
            'ok' => true,
            'bed_id' => $bed_id
        ]);


    default:
        header('Allow: GET, POST, PUT, DELETE');
        json_out(['error' => 'Method not allowed'], 405);
}