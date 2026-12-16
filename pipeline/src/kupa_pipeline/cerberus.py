"""Client for the Cerberus web portal that Israeli chains use to publish price files.

The flow below was checked by hand against https://url.publishedprices.co.il on
16.12.2026 with the public Stop Market account (user name only, empty password):

1. GET  /login            -> HTML with <meta name="csrftoken" content="...">
2. POST /login/user       -> form: r, username, password, Submit, csrftoken; redirects to /file
3. GET  /file             -> HTML with a fresh csrftoken
4. POST /file/json/dir    -> JSON, list of files in ``aaData`` (fname, size, time)
5. GET  /file/d/<fname>   -> the file itself (gzip)
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

import requests

DEFAULT_BASE_URL = "https://url.publishedprices.co.il"
USER_AGENT = "kupa-shkufa-pipeline/0.1 (+https://github.com/HaZorea90)"

_CSRF_RE = re.compile(r'<meta\s+name="csrftoken"\s+content="([^"]+)"', re.IGNORECASE)


class CerberusError(RuntimeError):
    """The portal answered in a way the pipeline does not understand."""


@dataclass(frozen=True)
class RemoteFile:
    name: str
    size: int
    time: str  # ISO time in UTC, as the portal reports it


class CerberusClient:
    def __init__(
        self,
        username: str,
        password: str = "",
        base_url: str = DEFAULT_BASE_URL,
        timeout: float = 60.0,
        session: requests.Session | None = None,
    ) -> None:
        self.username = username
        self.password = password
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.session = session or requests.Session()
        self.session.headers.setdefault("User-Agent", USER_AGENT)
        self._logged_in = False

    # -- helpers ---------------------------------------------------------

    def _url(self, path: str) -> str:
        return f"{self.base_url}{path}"

    def _csrf_token(self, path: str) -> str:
        response = self.session.get(self._url(path), timeout=self.timeout)
        response.raise_for_status()
        match = _CSRF_RE.search(response.text)
        if not match:
            raise CerberusError(f"no csrftoken found in {path}")
        return match.group(1)

    # -- public API ------------------------------------------------------

    def login(self) -> None:
        token = self._csrf_token("/login")
        response = self.session.post(
            self._url("/login/user"),
            data={
                "r": "/file",
                "username": self.username,
                "password": self.password,
                "Submit": "Sign in",
                "csrftoken": token,
            },
            timeout=self.timeout,
        )
        response.raise_for_status()
        if "/login" in response.url:
            raise CerberusError(f"login failed for user {self.username!r}")
        self._logged_in = True

    def list_files(self, search: str = "") -> list[RemoteFile]:
        """List files in the account's root folder. ``search`` filters by file name."""
        if not self._logged_in:
            self.login()
        token = self._csrf_token("/file")
        response = self.session.post(
            self._url("/file/json/dir"),
            data={
                "sEcho": "1",
                "iColumns": "5",
                "sColumns": ",,,,",
                "iDisplayStart": "0",
                "iDisplayLength": "100000",
                "mDataProp_0": "fname",
                "mDataProp_1": "typeLabel",
                "mDataProp_2": "size",
                "mDataProp_3": "ftime",
                "mDataProp_4": "",
                "sSearch": search,
                "bRegex": "false",
                "iSortingCols": "0",
                "cd": "/",
                "csrftoken": token,
            },
            timeout=self.timeout,
        )
        response.raise_for_status()
        try:
            rows = response.json()["aaData"]
        except (ValueError, KeyError) as exc:
            raise CerberusError("unexpected answer from /file/json/dir") from exc
        return [
            RemoteFile(name=row["fname"], size=int(row.get("size") or 0), time=row.get("time", ""))
            for row in rows
            if row.get("type", "file") == "file"
        ]

    def download(self, name: str, dest_dir: Path) -> Path:
        """Download one file into ``dest_dir`` and return its local path."""
        if not self._logged_in:
            self.login()
        if "/" in name or "\\" in name or name.startswith("."):
            raise CerberusError(f"refusing suspicious file name {name!r}")
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest = dest_dir / name
        with self.session.get(
            self._url(f"/file/d/{name}"), timeout=self.timeout, stream=True
        ) as response:
            response.raise_for_status()
            with dest.open("wb") as handle:
                for chunk in response.iter_content(chunk_size=1 << 16):
                    handle.write(chunk)
        return dest


_STAMP_RE = re.compile(r"-(\d{8})-(\d{6})\.gz$")


def latest_file(files: list[RemoteFile], prefix: str, store_id: str) -> RemoteFile | None:
    """Newest file named ``<prefix><chain>-<sub>-<store>-<date>-<time>.gz`` for one store."""
    wanted = [
        f
        for f in files
        if f.name.startswith(prefix)
        and f"-{store_id}-" in f.name
        and _STAMP_RE.search(f.name)
        # "Price" is also a prefix of "PriceFull"; keep exact matches only.
        and f.name[len(prefix) : len(prefix) + 1].isdigit()
    ]
    if not wanted:
        return None
    return max(wanted, key=lambda f: _STAMP_RE.search(f.name).groups())  # type: ignore[union-attr]


def file_timestamp(name: str) -> str | None:
    """``PriceFull...-20261216-001019.gz`` -> ``2026-12-16T00:10:19`` (Israel local time)."""
    match = _STAMP_RE.search(name)
    if not match:
        return None
    d, t = match.groups()
    return f"{d[:4]}-{d[4:6]}-{d[6:]}T{t[:2]}:{t[2:4]}:{t[4:]}"
