-- Tables for the listening test engine. Run once; every test uses them.
-- The old answers_stradtest and survey_answers_stradtest tables are not
-- touched and keep the answers collected before.

-- One row per submitted test.
--   answer_test     the test folder name, e.g. stradivari
--   answer_ranking  sample ids from worst to best, e.g. D03,D00,D13
--   answer_notes    JSON of the sample notes by id, e.g. {"D00": "warm"}
--   answer_form     JSON of all other fields on the test's pages,
--                   e.g. {"age": "30", "musicalType": ["musicTeacher"]}
CREATE TABLE listening_answers (
    answer_id           INT AUTO_INCREMENT PRIMARY KEY,
    answer_test         VARCHAR(64) NOT NULL,
    answer_ranking      TEXT,
    answer_notes        TEXT,
    answer_form         TEXT,
    answer_secondsTaken INT
) CHARACTER SET utf8mb4;

-- The config's "unlinkedFields" (e.g. free feedback), stored apart from
-- the answers so they can't be connected to them.
CREATE TABLE listening_feedback (
    feedback_id   INT AUTO_INCREMENT PRIMARY KEY,
    feedback_test VARCHAR(64) NOT NULL,
    feedback_form TEXT
) CHARACTER SET utf8mb4;
