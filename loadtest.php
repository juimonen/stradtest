<?php
// Reads tests/<name>/config.json. The name comes from the browser, so it
// may only be a plain folder name.
function load_test($name) {
    if (!is_string($name) || !preg_match('/^[A-Za-z0-9_-]+$/', $name)) {
        http_response_code(400);
        die("Invalid test name");
    }
    $path = __DIR__ . '/tests/' . $name . '/config.json';
    if (!is_file($path)) {
        http_response_code(404);
        die("No such test: " . htmlspecialchars($name));
    }
    $config = json_decode(file_get_contents($path), true);
    if (!$config) {
        http_response_code(500);
        die("tests/" . htmlspecialchars($name) . "/config.json is not valid JSON");
    }
    return $config;
}
