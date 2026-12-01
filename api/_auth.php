<?php

declare(strict_types=1);

require_once __DIR__ . '/_db.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

function current_user(): ?array
{
    return $_SESSION['user'] ?? null;
}

function require_login(): array
{
    $user = current_user();

    if (!$user) {
        json_out(['error' => 'Unauthorized. Please log in.'], 401);
    }

    return $user;
}

function require_role(array $allowed_roles): array
{
    $user = require_login();

    if (!in_array($user['role'] ?? '', $allowed_roles, true)) {
        json_out(['error' => 'Forbidden. You do not have permission.'], 403);
    }

    return $user;
}
