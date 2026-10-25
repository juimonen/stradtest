<?php
// Serves the config of the test in ?test=<name> to the listening test page,
// without the sample names so participants can't see which sample is which.
// .htaccess blocks direct access to the config.json files.

require __DIR__ . '/loadtest.php';

$config = load_test(isset($_GET['test']) ? $_GET['test'] : '');
foreach ($config['samples'] as &$sample) {
    unset($sample['name']);
}
unset($sample);

header('Content-Type: application/json');
header('Cache-Control: no-store');
echo json_encode($config);
