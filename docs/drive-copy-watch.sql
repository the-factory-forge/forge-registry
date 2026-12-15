-- Run once with the schema upgrade, before starting the new application.
-- Legacy cleaned tickets may have lost their marker even when COPY is still in flight.
INSERT INTO drive_copy_watch (storage_id, space_id, storage_name, next_check)
SELECT u.storage_id, u.space_id, u.storage_name, 0
FROM drive_upload AS u
JOIN drive_space AS s ON s.id = u.space_id
WHERE u.state = 'cancelled'
ON CONFLICT (storage_id) DO NOTHING;
