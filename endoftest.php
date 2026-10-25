<?php
// Saves the answers of a listening test and shows its thank you page.
//
// The ranking and the sample notes go to listening_answers together with
// every other field of the test's pages as JSON. The fields listed in
// "unlinkedFields" of the config go to listening_feedback instead, with
// nothing that links them to the answers.

require __DIR__ . '/loadtest.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    die("Nothing to save");
}

$testName = isset($_POST['test']) ? $_POST['test'] : '';
$test = load_test($testName);

$violinNames = [];
foreach ($test['samples'] as $sample) {
    $violinNames[$sample['id']] = $sample['name'];
}

// Ranking from worst to best, only ids of this test
$ranking = [];
$posted = isset($_POST['ranking']) && is_string($_POST['ranking']) ? explode(",", $_POST['ranking']) : [];
foreach ($posted as $id) {
    $id = trim($id);
    if (isset($violinNames[$id])) {
        $ranking[] = $id;
    }
}

// Sample notes, keyed by sample id
$postedNotes = isset($_POST['notes']) && is_array($_POST['notes']) ? $_POST['notes'] : [];
$notes = [];
foreach ($violinNames as $id => $name) {
    $notes[$id] = isset($postedNotes[$id]) && is_string($postedNotes[$id]) ? $postedNotes[$id] : '';
}

$secondsTaken = isset($_POST['secondsTaken']) ? (int) $_POST['secondsTaken'] : 0;

// Everything else the test's pages asked
$unlinkedNames = isset($test['unlinkedFields']) ? $test['unlinkedFields'] : [];
$form = [];
$unlinked = [];
foreach ($_POST as $key => $value) {
    if (in_array($key, ['test', 'ranking', 'notes', 'secondsTaken'], true)) {
        continue;
    }
    if (in_array($key, $unlinkedNames, true)) {
        // Empty ones are skipped: a feedback row for every answer would let
        // the rows be matched up by their order.
        if (is_array($value) ? $value : trim($value) !== '') {
            $unlinked[$key] = $value;
        }
    } else {
        $form[$key] = $value;
    }
}

$rankingText = implode(",", $ranking);
$notesJson   = json_encode($notes, JSON_UNESCAPED_UNICODE);
$formJson    = json_encode((object) $form, JSON_UNESCAPED_UNICODE);

$config = parse_ini_file('../../stradtest_config.ini');
$connection = mysqli_connect('localhost', $config['username'], $config['password'], $config['dbname']);

if (mysqli_connect_errno()) {
    die("Connection failed: " . mysqli_connect_error());
}
mysqli_set_charset($connection, 'utf8mb4');

// --- Insert 1: answers ---
$stmt = mysqli_prepare($connection,
    "INSERT INTO listening_answers (
        answer_test,
        answer_ranking,
        answer_notes,
        answer_form,
        answer_secondsTaken
    ) VALUES (?,?,?,?,?)"
);

if (!$stmt) {
    die("Prepare failed: " . mysqli_error($connection));
}

mysqli_stmt_bind_param($stmt, 'ssssi', $testName, $rankingText, $notesJson, $formJson, $secondsTaken);

if (!mysqli_stmt_execute($stmt)) {
    echo 'Error in insert: ', mysqli_stmt_error($stmt);
}
mysqli_stmt_close($stmt);

// --- Insert 2: unlinked feedback ---
if ($unlinked) {
    $stmt2 = mysqli_prepare($connection,
        "INSERT INTO listening_feedback (feedback_test, feedback_form) VALUES (?,?)"
    );

    if (!$stmt2) {
        die("Prepare failed: " . mysqli_error($connection));
    }

    $unlinkedJson = json_encode($unlinked, JSON_UNESCAPED_UNICODE);
    mysqli_stmt_bind_param($stmt2, 'ss', $testName, $unlinkedJson);

    if (!mysqli_stmt_execute($stmt2)) {
        echo 'Error in insert: ', mysqli_stmt_error($stmt2);
    }
    mysqli_stmt_close($stmt2);
}

mysqli_close($connection);

// --- Show the thank you page, with the ranking at <!-- results --> ---
$results = '';
foreach ($ranking as $id) {
    $results .= htmlspecialchars($violinNames[$id]) . "<br>\n";
}

$page = file_get_contents(__DIR__ . '/tests/' . $testName . '/thankyou.html');
echo str_replace('<!-- results -->', $results, $page);
?>
