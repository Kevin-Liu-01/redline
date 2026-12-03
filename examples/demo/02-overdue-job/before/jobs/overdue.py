"""Send reminders for loans that are past due."""

import logging
from datetime import date

from .db import connect
from .mail import send

log = logging.getLogger(__name__)


def overdue_loans(conn, today: date):
    return conn.execute(
        "SELECT id, member_id, title, due_on FROM loans WHERE returned_at IS NULL AND due_on < %s",
        (today,),
    ).fetchall()


def run(today: date) -> int:
    with connect() as conn:
        rows = overdue_loans(conn, today)
    for row in rows:
        send(row.member_id, f"{row.title} was due on {row.due_on}")
    return len(rows)
