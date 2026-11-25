<?php
declare(strict_types=1);

require_once __DIR__ . '/_db.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    json_out(['error' => 'Method not allowed'], 405);
}

$data = json_in();
$username = trim((string)($data['username'] ?? ''));
$password = (string)($data['password'] ?? '');

if ($username === '' || $password === '') {
    json_out(['error' => 'Username and password are required'], 422);
}

$stmt = db()->prepare(
    'SELECT id, username, password_hash, full_name, role, ward_id
     FROM users
     WHERE username = ?'
);
$stmt->execute([$username]);
$user = $stmt->fetch();

if (!$user || !password_verify($password, $user['password_hash'])) {
    json_out(['error' => 'Invalid username or password'], 401);
}

session_regenerate_id(true);

$_SESSION['user'] = [
    'id' => (int)$user['id'],
    'username' => $user['username'],
    'full_name' => $user['full_name'],
    'role' => $user['role'],
    'ward_id' => $user['ward_id'] === null ? null : (int)$user['ward_id'],
];

json_out(['ok' => true, 'user' => $_SESSION['user']]);