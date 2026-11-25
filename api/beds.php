<?php

declare(strict_types=1);

require_once __DIR__ . '/_rules.php';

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
        require_role(['admitting_clerk']);
        $data = json_in();

        $ward_id = (int)($data['ward_id'] ?? 0);
        $bed_number = trim((string)($data['bed_number'] ?? ''));
        $status = trim((string)($data['status'] ?? 'available'));

        if ($ward_id <= 0 || $bed_number === '') {
            json_out(['error' => 'Ward id and bed number are required'], 400);
        }

        $allowed_statuses = ['available', 'maintenance'];
        if (!in_array($status, $allowed_statuses, true)) {
            json_out(['error' => 'Invalid bed status'], 422);
        }

        $ward = db()->prepare('SELECT id FROM wards WHERE id = ?');
        $ward->execute([$ward_id]);

        if (!$ward->fetch()) {
            json_out(['error' => 'Ward not found'], 404);
        }

        $existing = db()->prepare(
            'SELECT id FROM beds WHERE ward_id = ? AND bed_number = ?'
        );
        $existing->execute([$ward_id, $bed_number]);

        if ($existing->fetch()) {
            json_out(['error' => 'Bed number already exists in this ward'], 409);
        }

        $stmt = db()->prepare(
            'INSERT INTO beds (ward_id, bed_number, status) VALUES (?, ?, ?)'
        );
        $stmt->execute([$ward_id, $bed_number, $status]);

        json_out([
            'ok' => true,
            'bed_id' => (int)db()->lastInsertId(),
            'status' => $status
        ], 201);


    case 'PUT':
        $user = require_role(['nurse_station']);
        $data = json_in();

        $bed_id = (int)($_GET['id'] ?? 0);
        $status = trim((string)($data['status'] ?? ''));

        if ($bed_id <= 0) {
            json_out(['error' => 'Missing or invalid bed id'], 400);
        }

        $allowed_statuses = ['available', 'occupied', 'cleaning', 'maintenance'];
        if (!in_array($status, $allowed_statuses, true)) {
            json_out(['error' => 'Invalid bed status'], 422);
        }

        if ($status === 'occupied') {
            json_out([
                'error' => 'Beds can only be marked occupied through an admission or transfer'
            ], 409);
        }

        $stmt = db()->prepare(
            'SELECT id, ward_id, status FROM beds WHERE id = ?'
        );
        $stmt->execute([$bed_id]);
        $bed = $stmt->fetch();

        if (!$bed) {
            json_out(['error' => 'Bed not found'], 404);
        }

        require_ward_access($user, (int)$bed['ward_id']);

        if ($bed['status'] === 'occupied') {
            json_out([
                'error' => 'Occupied beds can only be changed through discharge or transfer'
            ], 409);
        }

        $stmt = db()->prepare('UPDATE beds SET status = ? WHERE id = ?');
        $stmt->execute([$status, $bed_id]);

        json_out([
            'ok' => true,
            'bed_id' => $bed_id,
            'status' => $status
        ]);

    case 'DELETE':
        require_role(['admitting_clerk']);

        $bed_id = (int)($_GET['id'] ?? 0);

        if ($bed_id <= 0) {
            json_out(['error' => 'Missing or invalid bed id'], 400);
        }

        $stmt = db()->prepare('SELECT id, ward_id, status FROM beds WHERE id = ?');
        $stmt->execute([$bed_id]);
        $bed = $stmt->fetch();

        if (!$bed) {
            json_out(['error' => 'Bed not found'], 404);
        }

        if ($bed['status'] === 'occupied' || $bed['status'] === 'cleaning') {
            json_out(['error' => 'Cannot delete an occupied or cleaning bed'], 409);
        }

        $admission = db()->prepare('SELECT id FROM admissions WHERE bed_id = ? LIMIT 1');
        $admission->execute([$bed_id]);

        if ($admission->fetch()) {
            json_out(['error' => 'Cannot delete a bed with admission records'], 409);
        }

        $stmt = db()->prepare('DELETE FROM beds WHERE id = ?');
        $stmt->execute([$bed_id]);

        json_out(['ok' => true, 'bed_id' => $bed_id]);


    default:
        header('Allow: GET, POST, PUT, DELETE');
        json_out(['error' => 'Method not allowed'], 405);
}
