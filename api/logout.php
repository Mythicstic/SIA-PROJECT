<?php
declare(strict_types=1);

require_once __DIR__ . '/_auth.php';

$_SESSION = [];
session_destroy();

json_out(['ok' => true]);