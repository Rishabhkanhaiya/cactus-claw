# Meridian Dispatch P1 Recovery Playbook

1. Isolate Failing Queue Partition: Cordon impaired Kafka consumer group within 90 seconds.
2. Drain In-Flight Telemetry Workers: Wait up to 45 seconds for batch commit flush.
3. Verify Checksum Integrity: Validate manifest blocks using BLAKE3 digests.
4. Replay Dead-Letter Batch: Re-enqueue quarantine records in strict sequence order.
5. Restore Edge Webhook Routing: Shift traffic back across Austin and Reno gateways.
6. Publish Post-Incident Timeline: Confirm RPO 15 minutes compliance and notify ops.
