#!/usr/bin/env python3
"""Local API smoke test for LumiShelf.

Run from the repository root:
    python tests/smoke_test.py

The test starts real app.py subprocesses with an isolated data directory,
then exercises the local and LAN HTTPS APIs. It intentionally uses only the
standard library so it works on a clean Windows/Python install.
"""

from __future__ import annotations

import http.cookiejar
import json
import os
import shutil
import ssl
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "app.py"


def wait_http(base: str, timeout: float = 15.0) -> None:
    deadline = time.time() + timeout
    last = None
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(base + "/api/health", timeout=1) as response:
                if response.status == 200:
                    return
        except Exception as exc:  # noqa: BLE001
            last = exc
            time.sleep(0.15)
    raise AssertionError(f"server did not become ready: {last}")


def start_server(data_dir: Path, preferred_port: int) -> tuple[subprocess.Popen, str, int]:
    env = os.environ.copy()
    env["LUMISHELF_DATA_DIR"] = str(data_dir)
    env["PYTHONIOENCODING"] = "utf-8"
    log_path = data_dir / "smoke-server.log"
    log_file = log_path.open("ab")
    process = subprocess.Popen(
        [sys.executable, str(APP), "--no-browser", "--port", str(preferred_port)],
        cwd=str(ROOT),
        env=env,
        stdout=log_file,
        stderr=subprocess.STDOUT,
    )
    # app.py prints the actual port, and may increment it if occupied.
    # Poll only the requested port here; scanning 40 unbound ports with a
    # Windows sandbox can turn each refused connection into a timeout.
    deadline = time.time() + 15
    port = preferred_port
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=0.5) as response:
                if response.status == 200:
                    log_file.close()
                    return process, f"http://127.0.0.1:{port}", port
        except Exception:
            pass
        if process.poll() is not None:
            log_file.close()
            output = log_path.read_text(encoding="utf-8", errors="replace") if log_path.exists() else ""
            raise AssertionError(f"app exited before ready (code {process.returncode}): {output}")
        time.sleep(0.2)
    log_file.close()
    process.terminate()
    raise AssertionError("server did not start")


def stop_server(process: subprocess.Popen) -> None:
    if process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()


class Client:
    def __init__(self, base: str, insecure_tls: bool = False) -> None:
        self.base = base.rstrip("/")
        self.jar = http.cookiejar.CookieJar()
        handlers: list[urllib.request.BaseHandler] = [
            urllib.request.HTTPCookieProcessor(self.jar)
        ]
        if insecure_tls:
            handlers.append(urllib.request.HTTPSHandler(context=ssl._create_unverified_context()))
        self.opener = urllib.request.build_opener(*handlers)

    def request(self, path: str, data: bytes | None = None, headers: dict[str, str] | None = None):
        hdrs = {"Origin": self.base, "Content-Type": "application/json"}
        hdrs.update(headers or {})
        req = urllib.request.Request(
            self.base + path,
            data=data,
            method="POST" if data is not None else "GET",
            headers=hdrs,
        )
        return self.opener.open(req, timeout=30)

    def json(self, path: str, data: dict | None = None, headers: dict[str, str] | None = None):
        raw = None if data is None else json.dumps(data).encode("utf-8")
        with self.request(path, raw, headers) as response:
            return json.loads(response.read().decode("utf-8"))


def main() -> int:
    # Keep test data under the repository's workspace. Some Windows sandboxes
    # deny writes to the system %TEMP% directory, which is unrelated to the app.
    work = Path(tempfile.mkdtemp(prefix="lumishelf-smoke-", dir=str(ROOT.parent)))
    media = work / "media"
    media.mkdir()
    shutil.copy2(ROOT / "samples" / "晨雾山谷.jpg", media / "晨雾山谷.jpg")
    wav = Path(r"C:\Windows\Media\dm\Windows Background.wav")
    if wav.is_file():
        shutil.copy2(wav, media / "Windows Background.wav")
    data = work / "data"
    data.mkdir()

    process = None
    lan_started = False
    try:
        process, base, port = start_server(data, 9100)
        local = Client(base)
        local.request("/")
        initial = local.json("/api/initial")
        assert initial["version"], "missing version"
        assert "library" in initial, "missing library state"

        scan = local.json("/api/scan", {"path": str(media)})
        assert scan["root"] == str(media)
        time.sleep(0.8)
        snap = local.json(f"/api/scan/{scan['scanId']}?since=0")
        assert snap["status"] in {"scanning", "done"}

        # Second launch with the same data directory and cached index.
        stop_server(process)
        process, base, port = start_server(data, 9101)
        local = Client(base)
        local.request("/")
        started = time.time()
        scan2 = local.json("/api/scan", {"path": str(media)})
        while time.time() - started < 8:
            snap2 = local.json(f"/api/scan/{scan2['scanId']}?since=0")
            if snap2["status"] in {"done", "error", "cancelled"}:
                break
            time.sleep(0.15)
        assert snap2["status"] == "done", f"second scan incomplete: {snap2['status']}"
        assert time.time() - started < 8, "second launch scan too slow"

        # Passwords, LAN, CA, QR, login, sessions.
        assert local.json("/api/lan/password", {"password": "ViewPass12345"})["ok"]
        assert local.json("/api/lan/control-password", {"password": "CtrlPass12345"})["ok"]
        status = local.json("/api/lan/start", {})
        lan_started = True
        assert status["running"] and status["urls"]
        assert status["passwordSet"] and status["controlPasswordSet"]
        url = status["urls"][0]
        lan = Client(url, insecure_tls=True)

        with lan.request("/api/lan/ca.crt") as response:
            ca = response.read()
            assert ca.startswith(b"-----BEGIN CERTIFICATE-----")

        login = lan.json("/api/lan/login", {"password": "ViewPass12345"})
        assert login["ok"]
        assert lan.json("/api/initial")["lan"] is True
        assert local.json("/api/lan/status")["sessions"] == 1

        with lan.request("/api/lan/qr?url=" + urllib.parse.quote(url)) as response:
            assert response.headers.get("Content-Type") == "image/png"
            assert response.read(8) == b"\x89PNG\r\n\x1a\n"

        # Remote download is allowed in read-only mode.
        media_path = str(media / "晨雾山谷.jpg")
        with lan.request("/api/download?path=" + urllib.parse.quote(media_path)) as response:
            assert response.status == 200
            assert response.read(10)
        if wav.is_file():
            audio_info = lan.json("/api/audioinfo?path=" + urllib.parse.quote(str(media / "Windows Background.wav")))
            assert audio_info["title"]
            assert audio_info["duration"] > 0

        # Directory browsing is control-only.
        try:
            lan.request("/api/browse?path=" + urllib.parse.quote(str(work)))
            raise AssertionError("browse should be forbidden before control mode")
        except urllib.error.HTTPError as exc:
            assert exc.code == 403

        control = lan.json("/api/lan/control/login", {"password": "CtrlPass12345"})
        token = control["token"]
        assert token
        headers = {"X-LumiShelf-Control": token}
        with lan.request("/api/browse?path=" + urllib.parse.quote(str(work)), headers=headers) as response:
            assert response.status == 200
        notice = local.json("/api/control/notice")
        assert notice["action"] == "enter"

        # Remote directory change publishes library state.
        changed = lan.json("/api/scan", {"path": str(media)}, headers=headers)
        assert changed["source"] == "remote"
        assert local.json("/api/library/state")["root"] == str(media)

        # Upload into the inbox, then delete the uploaded copy via recycle bin.
        payload = b"ID3" + b"x" * 2048
        upload_req = urllib.request.Request(
            url + "/api/upload?name=" + urllib.parse.quote("smoke-upload.mp3"),
            data=payload,
            method="POST",
            headers={
                "Origin": url.rstrip("/"),
                "Content-Type": "audio/mpeg",
                "X-LumiShelf-Control": token,
            },
        )
        with lan.opener.open(upload_req, timeout=30) as response:
            uploaded = json.loads(response.read().decode("utf-8"))
        upload_path = Path(uploaded["path"])
        assert upload_path.is_file()
        delete = lan.json("/api/delete", {"path": str(upload_path)}, headers=headers)
        assert delete["ok"]
        assert not upload_path.exists()

        # Revoke sessions and verify old cookie is dead.
        revoked = local.json("/api/lan/sessions/revoke", {})
        assert revoked["revoked"] >= 1
        try:
            lan.request("/api/initial")
            raise AssertionError("revoked session should be unauthorized")
        except urllib.error.HTTPError as exc:
            assert exc.code == 401

        stats = local.json("/api/cache/stats")
        assert stats["limitBytes"] > 0
        backgrounds = local.json("/api/backgrounds")
        assert backgrounds["items"], "sample backgrounds should be available"
        with local.request(backgrounds["items"][0]["url"]) as response:
            assert response.status == 200
            assert response.read(8)
        assert local.json("/api/sync")["enabled"] is True
        assert local.json("/api/sync", {"enabled": False})["enabled"] is False
        assert local.json("/api/library/state")["syncEnabled"] is False
        assert local.json("/api/sync", {"enabled": True})["enabled"] is True
        local.json("/api/lan/stop", {})
        lan_started = False

        # UI contract checks.
        html = (ROOT / "static" / "index.html").read_text(encoding="utf-8")
        css = (ROOT / "static" / "style.css").read_text(encoding="utf-8")
        assert 'id="lanStatus"' in html
        assert 'id="lanQr"' in html
        assert 'id="sampleBgGrid"' in html
        assert 'id="syncToggle"' in html
        assert 'id="sizeFilter"' in html
        assert 'id="typeFilter"' in html
        assert 'id="thumbSizeRange"' in html
        assert "card-delete" in (ROOT / "static" / "app.js").read_text(encoding="utf-8")
        assert 'data-theme="light"' in html
        assert "overflow-y: auto" in css
        assert 'data-style="glass"] .sidebar' in css
        assert 'data-native="true"][data-style="glass"]' in css
        print("SMOKE OK")
        return 0
    finally:
        if process is not None:
            stop_server(process)
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())

