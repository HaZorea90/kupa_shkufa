"""Tests for the portal client with a fake HTTP session (no network)."""

from __future__ import annotations

import pytest

from kupa_pipeline.cerberus import CerberusClient, CerberusError

PAGE = '<html><head><meta name="csrftoken" content="{token}"/></head></html>'


class FakeResponse:
    def __init__(self, url, text="", payload=None, content=b""):
        self.url = url
        self.text = text
        self._payload = payload
        self._content = content

    def raise_for_status(self):
        return None

    def json(self):
        if self._payload is None:
            raise ValueError("not json")
        return self._payload

    def iter_content(self, chunk_size=1):
        yield self._content

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class FakeSession:
    def __init__(self, login_ok=True):
        self.headers = {}
        self.login_ok = login_ok
        self.posts = []

    def get(self, url, **kwargs):
        if url.endswith("/login"):
            return FakeResponse(url, PAGE.format(token="login-token"))
        if url.endswith("/file"):
            return FakeResponse(url, PAGE.format(token="file-token"))
        if "/file/d/" in url:
            return FakeResponse(url, content=b"gz-bytes")
        raise AssertionError(f"unexpected GET {url}")

    def post(self, url, data=None, **kwargs):
        self.posts.append((url, data))
        if url.endswith("/login/user"):
            base = url.removesuffix("/login/user")
            return FakeResponse(base + ("/file" if self.login_ok else "/login?r=%2Ffile"))
        if url.endswith("/file/json/dir"):
            return FakeResponse(
                url,
                payload={
                    "aaData": [
                        {"fname": "PriceFull1-001-015-20261216-001019.gz", "size": 5, "time": "t"},
                        {"fname": "folder", "type": "folder"},
                    ]
                },
            )
        raise AssertionError(f"unexpected POST {url}")


def test_login_list_and_download(tmp_path):
    session = FakeSession()
    client = CerberusClient("Stop_Market", session=session)

    files = client.list_files(search="-015-")
    assert [f.name for f in files] == ["PriceFull1-001-015-20261216-001019.gz"]

    login_url, login_data = session.posts[0]
    assert login_url.endswith("/login/user")
    assert login_data["username"] == "Stop_Market"
    assert login_data["password"] == ""
    assert login_data["csrftoken"] == "login-token"
    assert session.posts[1][1]["csrftoken"] == "file-token"
    assert session.posts[1][1]["sSearch"] == "-015-"

    path = client.download(files[0].name, tmp_path)
    assert path.read_bytes() == b"gz-bytes"


def test_failed_login_raises():
    client = CerberusClient("Stop_Market", session=FakeSession(login_ok=False))
    with pytest.raises(CerberusError):
        client.login()


def test_download_refuses_paths(tmp_path):
    client = CerberusClient("Stop_Market", session=FakeSession())
    with pytest.raises(CerberusError):
        client.download("../evil.gz", tmp_path)
