<?php
declare(strict_types=1);

require_once __DIR__ . '/_db.php';
require_once __DIR__ . '/_auth.php';

/**
 * Check that the bed exists and is currently available.
 * Returns the bed row, or sends an HTTP error response.
 */
function require_available_bed(int $bed_id): array
{
    $stmt = db()->prepare(
        'SELECT id, ward_id, bed_number, status FROM beds WHERE id = ?'
    );
    $stmt->execute([$bed_id]);
    $bed = $stmt->fetch();

    if (!$bed) {
        json_out(['error' => 'Bed not found.'], 404);
    }

    if ($bed['status'] !== 'available') {
        $messages = [
            'occupied' => 'This bed is currently occupied.',
            'cleaning' => 'This bed is still being cleaned.',
            'maintenance' => 'This bed is under maintenance.',
        ];

        json_out([
            'error' => $messages[$bed['status']] ?? 'This bed is not available.',
            'current_status' => $bed['status'],
        ], 409);
    }

    return $bed;
}

/**
 * Nurses may only manage beds in their assigned ward.
 * Admitting clerks may manage beds in any ward.
 */
function require_ward_access(array $user, int $ward_id): void
{
    if (
        ($user['role'] ?? '') === 'nurse_station'
        && (int)($user['ward_id'] ?? 0) !== $ward_id
    ) {
        json_out([
            'error' => 'You can only manage beds in your assigned ward.',
        ], 403);
    }
}