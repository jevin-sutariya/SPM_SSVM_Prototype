"""Run scheduled BorrowIT notifications as an external process or job."""

import time

from config import settings
from server import notification_scheduler


if __name__ == "__main__":
    if not settings.notification_scheduler_enabled:
        raise SystemExit("Set NOTIFICATION_SCHEDULER_ENABLED=true for the notification worker.")
    notification_scheduler()