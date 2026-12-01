<?php

declare(strict_types=1);

require_once __DIR__ . '/_rules.php';

$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        $user = require_login();

        if (($user['role'] ?? '') === 'nurse_station') {
            $stmt = db()->prepare(
                'SELECT id, ward_name, ward_type, floor_number, description
                 FROM wards
                 WHERE id = ?
                 ORDER BY id'
            );
            $stmt->execute([(int)$user['ward_id']]);
            json_out($stmt->fetchAll());
        }

        json_out(db()->query(
            'SELECT id, ward_name, ward_type, floor_number, description
             FROM wards
             ORDER BY id'
        )->fetchAll());

    case 'POST':
        require_role(['admitting_clerk']);
        $data = json_in();

        $ward_name = trim((string)($data['ward_name'] ?? ''));
        $ward_type = trim((string)($data['ward_type'] ?? ''));
        $floor_number = filter_var(
            $data['floor_number'] ?? null,
            FILTER_VALIDATE_INT
        );
        $description = trim((string)($data['description'] ?? ''));

        if ($ward_name === '' || $ward_type === '' || $floor_number === false || $floor_number === null) {
            json_out(['error' => 'Ward name, ward type, and valid floor number are required'], 400);
        }

        // Optional: create the ward's nurse account at the same time
        $nurse_username = trim((string)($data['nurse_username'] ?? ''));
        $nurse_password = (string)($data['nurse_password'] ?? '');
        $nurse_name = trim((string)($data['nurse_full_name'] ?? ''));
        $create_nurse = $nurse_username !== '' || $nurse_password !== '' || $nurse_name !== '';

        if ($create_nurse) {
            if ($nurse_username === '' || $nurse_password === '' || $nurse_name === '') {
                json_out(['error' => 'To create a nurse account, fill in the username, full name and password'], 422);
            }

            if (!preg_match('/^[A-Za-z0-9_.-]{3,50}$/', $nurse_username)) {
                json_out(['error' => 'Username must be 3-50 characters: letters, numbers, dot, dash or underscore'], 422);
            }

            if (mb_strlen($nurse_name) > 100) {
                json_out(['error' => 'Nurse name is too long (max 100 characters)'], 422);
            }

            if (strlen($nurse_password) < 8 || strlen($nurse_password) > 72) {
                json_out(['error' => 'Password must be 8 to 72 characters'], 422);
            }

            $taken = db()->prepare('SELECT id FROM users WHERE username = ?');
            $taken->execute([$nurse_username]);

            if ($taken->fetch()) {
                json_out(['error' => 'That username is already taken'], 409);
            }
        }

        $pdo = db();

        try {
            $pdo->beginTransaction();

            $stmt = $pdo->prepare(
                'INSERT INTO wards (ward_name, ward_type, floor_number, description)
                 VALUES (?, ?, ?, ?)'
            );
            $stmt->execute([$ward_name, $ward_type, $floor_number, $description]);

            $new_ward_id = (int)$pdo->lastInsertId();

            if ($create_nurse) {
                $stmt = $pdo->prepare(
                    'INSERT INTO users (username, password_hash, full_name, role, ward_id)
                     VALUES (?, ?, ?, "nurse_station", ?)'
                );
                $stmt->execute([
                    $nurse_username,
                    password_hash($nurse_password, PASSWORD_DEFAULT),
                    $nurse_name,
                    $new_ward_id
                ]);
            }

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }

            if ($e instanceof PDOException && $e->getCode() === '23000') {
                json_out(['error' => 'That username is already taken'], 409);
            }

            throw $e;
        }

        json_out([
            'ok' => true,
            'ward_id' => $new_ward_id,
            'nurse_username' => $create_nurse ? $nurse_username : null
        ], 201);

        
        require_role(['admitting_clerk']);
        $data = json_in();

        $ward_name = trim((string)($data['ward_name'] ?? ''));
        $ward_type = trim((string)($data['ward_type'] ?? ''));
        $floor_number = filter_var(
            $data['floor_number'] ?? null,
            FILTER_VALIDATE_INT
        );
        $description = trim((string)($data['description'] ?? ''));

        if ($ward_name === '' || $ward_type === '' || $floor_number === false || $floor_number === null) {
            json_out(['error' => 'Ward name, ward type, and valid floor number are required'], 400);
        }

        $stmt = db()->prepare(
            'INSERT INTO wards (ward_name, ward_type, floor_number, description)
             VALUES (?, ?, ?, ?)'
        );
        $stmt->execute([$ward_name, $ward_type, $floor_number, $description]);

        json_out([
            'ok' => true,
            'ward_id' => (int)db()->lastInsertId()
        ], 201);

    case 'PUT':
        require_role(['admitting_clerk']);
        $data = json_in();

        $ward_id = (int)($_GET['id'] ?? 0);
        $ward_name = trim((string)($data['ward_name'] ?? ''));
        $ward_type = trim((string)($data['ward_type'] ?? ''));
        $floor_number = filter_var(
            $data['floor_number'] ?? null,
            FILTER_VALIDATE_INT
        );
        $description = trim((string)($data['description'] ?? ''));

        if ($ward_id <= 0) {
            json_out(['error' => 'Missing or invalid ward id'], 400);
        }

        if ($ward_name === '' || $ward_type === '' || $floor_number === false || $floor_number === null) {
            json_out(['error' => 'Ward name, ward type, and valid floor number are required'], 400);
        }

        $check = db()->prepare('SELECT id FROM wards WHERE id = ?');
        $check->execute([$ward_id]);

        if (!$check->fetch()) {
            json_out(['error' => 'Ward not found'], 404);
        }

        $stmt = db()->prepare(
            'UPDATE wards
             SET ward_name = ?, ward_type = ?, floor_number = ?, description = ?
             WHERE id = ?'
        );
        $stmt->execute([$ward_name, $ward_type, $floor_number, $description, $ward_id]);

        json_out(['ok' => true, 'ward_id' => $ward_id]);

    case 'DELETE':
        require_role(['admitting_clerk']);

        $ward_id = (int)($_GET['id'] ?? 0);

        if ($ward_id <= 0) {
            json_out(['error' => 'Missing or invalid ward id'], 400);
        }

        $check = db()->prepare('SELECT id FROM wards WHERE id = ?');
        $check->execute([$ward_id]);

        if (!$check->fetch()) {
            json_out(['error' => 'Ward not found'], 404);
        }

        try {
            $stmt = db()->prepare('DELETE FROM wards WHERE id = ?');
            $stmt->execute([$ward_id]);
        } catch (PDOException $e) {
            json_out(['error' => 'Cannot delete a ward that still has beds or related records'], 409);
        }

        json_out(['ok' => true, 'ward_id' => $ward_id]);

    default:
        header('Allow: GET, POST, PUT, DELETE');
        json_out(['error' => 'Method not allowed'], 405);
}
