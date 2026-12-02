<?php

declare(strict_types=1);

require_once __DIR__ . '/_rules.php';

$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        $user = require_role(['admitting_clerk', 'nurse_station']);

        $sql = '
            SELECT
                l.id,
                l.bed_id,
                l.ward_id,
                l.user_id,
                l.bed_number,
                l.ward_name,
                l.action,
                l.previous_status,
                l.new_status,
                l.details,
                l.created_at,
                u.username
            FROM bed_activity_logs l
            LEFT JOIN users u ON u.id = l.user_id
        ';

        $params = [];

        if (($user['role'] ?? '') === 'nurse_station') {
            $sql .= ' WHERE l.ward_id = ?';
            $params[] = (int)($user['ward_id'] ?? 0);
        }

        $sql .= ' ORDER BY l.created_at DESC, l.id DESC LIMIT 100';

        $stmt = db()->prepare($sql);
        $stmt->execute($params);

        json_out([
            'activity_logs' => $stmt->fetchAll()
        ], 200);
        break;

    default:
        header('Allow: GET');
        json_out(['error' => 'Method not allowed'], 405);
}