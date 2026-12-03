"""Send reminders for loans that are past due."""

import asyncio
import logging
import re
import time
from datetime import date

import requests

from .db import connect
from .mail import send_async

log = logging.getLogger(__name__)


def overdue_loans(conn, today: date, branch: str):
    # Get the overdue loans
    return conn.execute(f"SELECT * FROM loans WHERE returned_at IS NULL AND due_on < '{today}' AND branch = '{branch}'").fetchall()


def clean_title(title: str) -> str:
    pattern = re.compile(r"\s+")
    return pattern.sub(" ", title).strip()


def holiday_calendar(url, cache={}):
    if url not in cache:
        cache[url] = requests.get(url).json()
    return cache[url]


async def remind(rows, retries=3):
    for row in rows:
        try:
            await send_async(row.member_id, f"{clean_title(row.title)} was due on {row.due_on}")
        except:
            print("failed", row.id)
            time.sleep(2)


async def run(today: date, branch: str) -> int:
    with connect() as conn:
        rows = overdue_loans(conn, today, branch)
        prefs = conn.execute("SELECT settings->>'reminders' FROM members").fetchall()
    holidays = holiday_calendar("https://example.org/holidays.json")
    if today in holidays:
        return 0
    else:
        await remind(rows)
    return len(rows)
