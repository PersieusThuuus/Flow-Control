"""SQLite access shared by the simulator, the control tests and the CLI.

Prisma stores DateTime columns in SQLite as Unix epoch milliseconds and
BigInt as INTEGER, so everything here works on plain ints.
"""

from __future__ import annotations

import os
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Morocco has used UTC+1 all year since 2018 (it drops to UTC+0 during
# Ramadan, which we ignore: the off-hours test has a one-hour margin anyway).
LOCAL_TZ = timezone(timedelta(hours=1), "Africa/Casablanca")


def _read_dotenv() -> dict[str, str]:
    env_file = ROOT / ".env"
    values: dict[str, str] = {}
    if not env_file.exists():
        return values
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def database_path(explicit: str | None = None) -> Path:
    """Resolve the SQLite file the same way Prisma does.

    Prisma resolves a relative ``file:`` URL against the directory that holds
    schema.prisma, so ``file:./db/custom.db`` means ``prisma/db/custom.db``.
    """
    if explicit:
        return Path(explicit).resolve()
    url = os.environ.get("DATABASE_URL") or _read_dotenv().get("DATABASE_URL")
    if not url:
        raise SystemExit("DATABASE_URL is not set (neither in the environment nor in .env).")
    if not url.startswith("file:"):
        raise SystemExit(f"Only SQLite file: URLs are supported by the analytics module, got {url!r}.")
    raw = url[len("file:"):]
    path = Path(raw)
    return path if path.is_absolute() else (ROOT / "prisma" / path).resolve()


def connect(path: Path | str) -> sqlite3.Connection:
    conn = sqlite3.connect(str(path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def ms(dt: datetime) -> int:
    return int(dt.timestamp() * 1000)


def from_ms(value: int) -> datetime:
    return datetime.fromtimestamp(value / 1000, tz=timezone.utc)


def iso_ms(value: int) -> str:
    """Same string as JavaScript's Date.prototype.toISOString()."""
    dt = from_ms(value)
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{value % 1000:03d}Z"
