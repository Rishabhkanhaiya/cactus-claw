I have successfully scanned all 30 log files in `app_logs/`, extracted the `ERROR` lines, and counted the occurrences for the specified error codes (`ERR_DB_1` through `ERR_DB_4`).

The results have been written to `incident_summary.json`:

```json
{
  "ERR_DB_1": 7,
  "ERR_DB_2": 8,
  "ERR_DB_3": 8,
  "ERR_DB_4": 7
}
```