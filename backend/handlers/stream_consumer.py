"""
ThawOrThrow DynamoDB Streams Event Consumer (Milestone 13 / Phase 1 Step 2).

Strict architectural invariants:
  1. Read-only observability consumer.
  2. Emits custom CloudWatch metric 'EventsPersistedCount' under namespace 'ThawOrThrow/Events'.
  3. Strict one-way telemetry: NEVER writes back to ThawOrThrow-Events-dev DynamoDB table
     (guarantees mathematical impossibility of recursive invocation loops).
"""
from __future__ import annotations

from datetime import datetime, timezone
import logging
import os
from typing import Any, Dict

import boto3

logger = logging.getLogger(__name__)

AWS_REGION = os.environ.get("AWS_REGION", "ap-south-1")
THAW_OR_THROW_ENV = os.environ.get("THAW_OR_THROW_ENV", "dev")


def dynamodb_stream_consumer_handler(event: Dict[str, Any], context: Any = None) -> Dict[str, Any]:
    """Consume DynamoDB stream records and emit persisted count metric to CloudWatch."""
    records = event.get("Records", [])
    record_count = len(records)
    if not record_count:
        logger.info("No records present in DynamoDB stream invocation batch.")
        return {"status": "NO_RECORDS", "events_persisted": 0}

    logger.info("DynamoDB Stream consumer received %d records", record_count)

    # Emit CloudWatch custom metric under ThawOrThrow/Events namespace
    try:
        cw = boto3.client("cloudwatch", region_name=AWS_REGION)
        cw.put_metric_data(
            Namespace="ThawOrThrow/Events",
            MetricData=[
                {
                    "MetricName": "EventsPersistedCount",
                    "Value": float(record_count),
                    "Unit": "Count",
                    "Dimensions": [
                        {"Name": "Environment", "Value": THAW_OR_THROW_ENV}
                    ],
                    "Timestamp": datetime.now(timezone.utc),
                }
            ],
        )
        logger.info("Emitted EventsPersistedCount=%d to ThawOrThrow/Events", record_count)
    except Exception as exc:
        logger.warning("Failed to emit EventsPersistedCount metric to CloudWatch: %s", exc)

    return {
        "status": "PROCESSED",
        "events_persisted": record_count,
        "environment": THAW_OR_THROW_ENV,
    }
