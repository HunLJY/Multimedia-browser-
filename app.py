#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""LumiShelf — a private, local-first image & video browser.

No cloud, no account, no external web service. The app serves a small web UI
from localhost and reads media from folders chosen by the user.
"""

from __future__ import annotations

import argparse
import base64
import ctypes
import gzip
import hashlib
import hmac
import io
import ipaddress
import json
import mimetypes
import os
import re
import secrets
import shutil
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import uuid
import webbrowser
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

APP_ROOT = (
    Path(getattr(sys, "_MEIPASS", Path(sys.executable).resolve().parent))
    if getattr(sys, "frozen", False)
    else Path(__file__).resolve().parent
)
VENDOR_DIR = APP_ROOT / "vendor"
if VENDOR_DIR.is_dir():
    if str(VENDOR_DIR) not in sys.path:
        sys.path.insert(0, str(VENDOR_DIR))
    if os.name == "nt" and hasattr(os, "add_dll_directory"):
        try:
            os.add_dll_directory(str(VENDOR_DIR))
        except OSError:
            pass

try:
    from PIL import Image, ImageOps, features
except ImportError:  # pragma: no cover - startup check below gives a clearer message
    Image = ImageOps = features = None

HEIF_SUPPORT = False
try:
    import segno
except ImportError:  # optional; QR panel hides itself when unavailable
    segno = None
try:
    from send2trash import send2trash
except ImportError:  # optional; delete will report a clear error
    send2trash = None
try:
    import mutagen
except ImportError:  # optional; audio metadata panel hides itself
    mutagen = None
if Image is not None:
    # Guard against decompression bombs from untrusted media.
    Image.MAX_IMAGE_PIXELS = 160_000_000
    try:
        from pillow_heif import register_heif_opener
        register_heif_opener()
        HEIF_SUPPORT = True
    except Exception:
        HEIF_SUPPORT = False

try:
    import cv2
except ImportError:  # pragma: no cover
    cv2 = None


STATIC_DIR = APP_ROOT / "static"
SAMPLES_DIR = APP_ROOT / "samples"


def _writable_directory(candidate: Path) -> bool:
    try:
        candidate.mkdir(parents=True, exist_ok=True)
        probe = candidate / ".lumishelf-write-test"
        probe.write_text("ok", encoding="ascii")
        probe.unlink(missing_ok=True)
        return True
    except OSError:
        return False


def _choose_data_root() -> Path:
    override = os.environ.get("LUMISHELF_DATA_DIR")
    if override:
        return Path(os.path.expandvars(os.path.expanduser(override)))
    if not getattr(sys, "frozen", False):
        return APP_ROOT
    local = Path(os.environ.get("LOCALAPPDATA") or (Path.home() / "AppData" / "Local"))
    roaming = Path(os.environ.get("APPDATA") or (Path.home() / "AppData" / "Roaming"))
    try:
        temp_root = Path(tempfile.gettempdir())
    except (FileNotFoundError, OSError):
        temp_root = local / "LumiShelf" / "temp"
    candidates = [
        local / "LumiShelf",
        roaming / "LumiShelf",
        temp_root / "LumiShelf",
        Path(sys.executable).resolve().parent / "LumiShelfData",
    ]
    for candidate in candidates:
        if _writable_directory(candidate):
            return candidate
    # Extremely locked-down machine: use a per-user temp directory anyway.
    fallback = temp_root / "LumiShelf"
    fallback.mkdir(parents=True, exist_ok=True)
    return fallback


DATA_ROOT = _choose_data_root()
CACHE_DIR = DATA_ROOT / "cache"
THUMB_DIR = CACHE_DIR / "thumbnails"
PREVIEW_DIR = CACHE_DIR / "previews"
TRANSCODE_DIR = CACHE_DIR / "transcoded"
INDEX_DIR = CACHE_DIR / "indexes"
for folder in (DATA_ROOT, CACHE_DIR, THUMB_DIR, PREVIEW_DIR, TRANSCODE_DIR, INDEX_DIR):
    folder.mkdir(parents=True, exist_ok=True)


def allow_root(path: Path) -> None:
    try:
        real = os.path.normcase(os.path.realpath(os.fspath(path)))
    except OSError:
        return
    with ALLOWED_ROOTS_LOCK:
        ALLOWED_ROOTS.add(real)


def path_is_allowed(path: Path) -> bool:
    """Only media under folders the user explicitly opened may be served."""
    try:
        real = os.path.normcase(os.path.realpath(os.fspath(path)))
    except OSError:
        return False
    with ALLOWED_ROOTS_LOCK:
        roots = tuple(ALLOWED_ROOTS)
    for root in roots:
        try:
            if os.path.commonpath((real, root)) == root:
                return True
        except (ValueError, OSError):
            continue
    return False


LAN_PBKDF2_ITERATIONS = 240_000


def audit_event(event: str, **fields: Any) -> None:
    try:
        record = {"ts": datetime.now(timezone.utc).isoformat(timespec="seconds"), "event": event}
        record.update({key: value for key, value in fields.items() if value is not None})
        with AUDIT_LOCK:
            AUDIT_LOG.parent.mkdir(parents=True, exist_ok=True)
            with AUDIT_LOG.open("a", encoding="utf-8") as handle:
                handle.write(json.dumps(record, ensure_ascii=False) + "\n")
        try:
            os.chmod(AUDIT_LOG, 0o600)
        except OSError:
            pass
    except OSError:
        pass


def cache_stats() -> dict[str, Any]:
    total = 0
    count = 0
    for root in (THUMB_DIR, PREVIEW_DIR, TRANSCODE_DIR, INDEX_DIR):
        if not root.exists():
            continue
        for file in root.rglob("*"):
            try:
                if file.is_file():
                    total += file.stat().st_size
                    count += 1
            except OSError:
                continue
    return {
        "bytes": total,
        "count": count,
        "limitBytes": CACHE_MAX_BYTES,
        "human": human_size(total),
    }


def prune_cache(max_bytes: int | None = None) -> int:
    limit = int(max_bytes or CACHE_MAX_BYTES)
    entries: list[tuple[float, int, Path]] = []
    total = 0
    for root in (THUMB_DIR, PREVIEW_DIR, TRANSCODE_DIR, INDEX_DIR):
        if not root.exists():
            continue
        for file in root.rglob("*"):
            try:
                if not file.is_file():
                    continue
                stat = file.stat()
                entries.append((stat.st_mtime, stat.st_size, file))
                total += stat.st_size
            except OSError:
                continue
    if total <= limit:
        return 0
    target = int(limit * 0.9)
    entries.sort(key=lambda entry: entry[0])
    removed = 0
    now = time.time()
    for mtime, size, file in entries:
        if total <= target:
            break
        if now - mtime < 600:
            continue
        try:
            file.unlink()
            total -= size
            removed += 1
        except OSError:
            continue
    if removed:
        audit_event("cache_prune", removed=removed, bytes=total)
    return removed


def maybe_prune_cache(force: bool = False) -> None:
    global CACHE_WRITE_COUNTER
    CACHE_WRITE_COUNTER += 1
    if not force and CACHE_WRITE_COUNTER % 40 != 0:
        return
    if not CACHE_PRUNE_LOCK.acquire(blocking=False):
        return
    try:
        prune_cache()
    finally:
        CACHE_PRUNE_LOCK.release()



def _read_lan_auth() -> dict[str, Any] | None:
    try:
        data = json.loads(LAN_AUTH_FILE.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            return None
        return data
    except (OSError, ValueError):
        return None


def lan_password_is_set() -> bool:
    with LAN_AUTH_LOCK:
        data = _read_lan_auth()
    return bool(data and data.get("salt") and data.get("hash"))


def set_lan_password(password: str) -> None:
    password = str(password or "")
    if len(password) < 8:
        raise ValueError("访问密码至少需要 8 个字符")
    if len(password) > 256:
        raise ValueError("访问密码过长")
    salt = os.urandom(16)
    iterations = LAN_PBKDF2_ITERATIONS
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    payload = {
        "version": 1,
        "salt": base64.b64encode(salt).decode("ascii"),
        "hash": base64.b64encode(digest).decode("ascii"),
        "iterations": iterations,
        "updatedAt": int(time.time()),
    }
    with LAN_AUTH_LOCK:
        existing = _read_lan_auth() or {}
        existing.update(payload)
        LAN_AUTH_FILE.parent.mkdir(parents=True, exist_ok=True)
        temp_path = LAN_AUTH_FILE.with_suffix(".tmp")
        temp_path.write_text(json.dumps(existing, ensure_ascii=False), encoding="utf-8")
        os.replace(temp_path, LAN_AUTH_FILE)
        # Invalidate all existing LAN browser sessions and control tokens.
        with LAN_SESSIONS_LOCK:
            LAN_SESSIONS.clear()
        clear_control_sessions()


def set_lan_control_password(password: str) -> None:
    password = str(password or "")
    if len(password) < 8:
        raise ValueError("控制密码至少需要 8 个字符")
    if len(password) > 256:
        raise ValueError("控制密码过长")
    salt = os.urandom(16)
    iterations = LAN_PBKDF2_ITERATIONS
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    with LAN_AUTH_LOCK:
        existing = _read_lan_auth() or {}
        existing.update({
            "controlSalt": base64.b64encode(salt).decode("ascii"),
            "controlHash": base64.b64encode(digest).decode("ascii"),
            "controlIterations": iterations,
            "controlUpdatedAt": int(time.time()),
        })
        LAN_AUTH_FILE.parent.mkdir(parents=True, exist_ok=True)
        temp_path = LAN_AUTH_FILE.with_suffix(".tmp")
        temp_path.write_text(json.dumps(existing, ensure_ascii=False), encoding="utf-8")
        os.replace(temp_path, LAN_AUTH_FILE)
    clear_control_sessions()


def lan_control_password_is_set() -> bool:
    with LAN_AUTH_LOCK:
        data = _read_lan_auth()
    return bool(data and data.get("controlSalt") and data.get("controlHash"))


def verify_lan_control_password(password: str) -> bool:
    with LAN_AUTH_LOCK:
        data = _read_lan_auth()
    if not data:
        return False
    try:
        salt = base64.b64decode(str(data["controlSalt"]))
        expected = base64.b64decode(str(data["controlHash"]))
        iterations = int(data.get("controlIterations") or LAN_PBKDF2_ITERATIONS)
    except (KeyError, ValueError):
        return False
    candidate = hashlib.pbkdf2_hmac(
        "sha256", str(password or "").encode("utf-8"), salt, iterations
    )
    return hmac.compare_digest(candidate, expected)


def verify_lan_password(password: str) -> bool:
    with LAN_AUTH_LOCK:
        data = _read_lan_auth()
    if not data:
        return False
    try:
        salt = base64.b64decode(str(data["salt"]))
        expected = base64.b64decode(str(data["hash"]))
        iterations = int(data.get("iterations") or LAN_PBKDF2_ITERATIONS)
    except (KeyError, ValueError):
        return False
    candidate = hashlib.pbkdf2_hmac(
        "sha256", str(password or "").encode("utf-8"), salt, iterations
    )
    return hmac.compare_digest(candidate, expected)


def ensure_lan_tls_certificate() -> tuple[Path, Path, Path]:
    """Create a local root CA and a server certificate signed by it.

    The CA private key never leaves this machine. The server certificate is
    regenerated for the current hotspot/Wi-Fi addresses, while the root CA is
    stable so a phone only has to trust it once.
    """
    cert_path = TLS_DIR / "lan-cert.pem"
    chain_path = TLS_DIR / "lan-chain.pem"
    key_path = TLS_DIR / "lan-key.pem"
    ca_cert_path = TLS_DIR / "lan-ca-cert.pem"
    ca_key_path = TLS_DIR / "lan-ca-key.pem"
    try:
        from cryptography import x509
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import rsa
        from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID
    except ImportError as exc:
        raise RuntimeError("缺少 cryptography 组件，无法启用 HTTPS") from exc
    TLS_DIR.mkdir(parents=True, exist_ok=True)
    now = datetime.now(timezone.utc)

    if ca_cert_path.is_file() and ca_key_path.is_file():
        try:
            ca_key = serialization.load_pem_private_key(ca_key_path.read_bytes(), password=None)
            ca_cert = x509.load_pem_x509_certificate(ca_cert_path.read_bytes())
        except Exception:
            ca_key = None
            ca_cert = None
    else:
        ca_key = None
        ca_cert = None

    if ca_key is None or ca_cert is None:
        ca_key = rsa.generate_private_key(public_exponent=65537, key_size=3072)
        ca_name = x509.Name([
            x509.NameAttribute(NameOID.COMMON_NAME, "LumiShelf Local Root CA"),
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Hun"),
            x509.NameAttribute(NameOID.ORGANIZATIONAL_UNIT_NAME, "LumiShelf LAN"),
        ])
        ca_cert = (
            x509.CertificateBuilder()
            .subject_name(ca_name)
            .issuer_name(ca_name)
            .public_key(ca_key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(now - timedelta(days=1))
            .not_valid_after(now + timedelta(days=3650))
            .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
            .add_extension(
                x509.KeyUsage(
                    digital_signature=True,
                    content_commitment=False,
                    key_encipherment=False,
                    data_encipherment=False,
                    key_agreement=False,
                    key_cert_sign=True,
                    crl_sign=True,
                    encipher_only=False,
                    decipher_only=False,
                ),
                critical=True,
            )
            .add_extension(
                x509.SubjectKeyIdentifier.from_public_key(ca_key.public_key()),
                critical=False,
            )
            .sign(ca_key, hashes.SHA256())
        )
        ca_key_path.write_bytes(
            ca_key.private_bytes(
                encoding=serialization.Encoding.PEM,
                format=serialization.PrivateFormat.PKCS8,
                encryption_algorithm=serialization.NoEncryption(),
            )
        )
        ca_cert_path.write_bytes(ca_cert.public_bytes(serialization.Encoding.PEM))
        try:
            os.chmod(ca_key_path, 0o600)
        except OSError:
            pass

    server_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    san_entries = [x509.DNSName("localhost")]
    seen_ips = {"127.0.0.1", "192.168.137.1", "172.20.10.1"}
    for pinned in ("127.0.0.1", "192.168.137.1", "172.20.10.1"):
        san_entries.append(x509.IPAddress(ipaddress.ip_address(pinned)))
    for value in local_ipv4_addresses():
        if value in seen_ips:
            continue
        seen_ips.add(value)
        san_entries.append(x509.IPAddress(ipaddress.ip_address(value)))

    server_name = x509.Name([
        x509.NameAttribute(NameOID.COMMON_NAME, "LumiShelf LAN"),
        x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Hun"),
    ])
    cert = (
        x509.CertificateBuilder()
        .subject_name(server_name)
        .issuer_name(ca_cert.subject)
        .public_key(server_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(days=1))
        .not_valid_after(now + timedelta(days=397))
        .add_extension(x509.SubjectAlternativeName(san_entries), critical=False)
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .add_extension(
            x509.KeyUsage(
                digital_signature=True,
                content_commitment=False,
                key_encipherment=True,
                data_encipherment=False,
                key_agreement=False,
                key_cert_sign=False,
                crl_sign=False,
                encipher_only=False,
                decipher_only=False,
            ),
            critical=True,
        )
        .add_extension(
            x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), critical=False
        )
        .add_extension(
            x509.AuthorityKeyIdentifier.from_issuer_public_key(ca_key.public_key()),
            critical=False,
        )
        .sign(ca_key, hashes.SHA256())
    )
    key_path.write_bytes(
        server_key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption(),
        )
    )
    cert_path.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    chain_path.write_bytes(
        cert.public_bytes(serialization.Encoding.PEM)
        + ca_cert.public_bytes(serialization.Encoding.PEM)
    )
    try:
        os.chmod(key_path, 0o600)
    except OSError:
        pass
    return chain_path, key_path, ca_cert_path


def lan_ca_fingerprint() -> str:
    path = TLS_DIR / "lan-ca-cert.pem"
    try:
        from cryptography import x509
        from cryptography.hazmat.primitives import hashes
        cert = x509.load_pem_x509_certificate(path.read_bytes())
        digest = cert.fingerprint(hashes.SHA256()).hex().upper()
        return ":".join(digest[i:i + 2] for i in range(0, len(digest), 2))
    except Exception:
        return ""



def local_ipv4_addresses() -> list[str]:
    import socket
    addresses: set[str] = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            addresses.add(info[4][0])
    except OSError:
        pass
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("8.8.8.8", 80))
            addresses.add(sock.getsockname()[0])
    except OSError:
        pass
    for hotspot_address in ("192.168.137.1", "172.20.10.1"):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
                probe.bind((hotspot_address, 0))
            addresses.add(hotspot_address)
        except OSError:
            pass
    result = []
    for value in addresses:
        try:
            address = ipaddress.ip_address(value)
        except ValueError:
            continue
        if address.is_loopback or not (address.is_private or address.is_link_local):
            continue
        result.append(value)
    return sorted(set(result), key=lambda ip: (not ip.startswith("192.168."), ip))


def library_state() -> dict[str, Any]:
    with LIBRARY_LOCK:
        return {
            "root": LIBRARY_ROOT,
            "version": LIBRARY_VERSION,
            "updatedAt": LIBRARY_UPDATED_AT,
            "source": LIBRARY_SOURCE,
            "syncEnabled": sync_enabled(),
        }


def sync_enabled() -> bool:
    global SYNC_ENABLED
    with SYNC_LOCK:
        try:
            data = json.loads(SYNC_FILE.read_text(encoding="utf-8"))
            SYNC_ENABLED = bool(data.get("enabled", True))
        except (OSError, ValueError, AttributeError):
            pass
        return SYNC_ENABLED


def set_sync_enabled(enabled: bool) -> bool:
    global SYNC_ENABLED
    with SYNC_LOCK:
        SYNC_ENABLED = bool(enabled)
        try:
            SYNC_FILE.parent.mkdir(parents=True, exist_ok=True)
            temp = SYNC_FILE.with_suffix(".tmp")
            temp.write_text(json.dumps({"enabled": SYNC_ENABLED}), encoding="utf-8")
            os.replace(temp, SYNC_FILE)
        except OSError:
            pass
        audit_event("sync_toggle", enabled=SYNC_ENABLED)
        return SYNC_ENABLED


# ----- native desktop window preferences (JadeView host only) --------------

def get_desktop_settings() -> dict[str, Any]:
    """Return the persisted native-window preferences (backdrop / opacity / tray)."""
    with DESKTOP_SETTINGS_LOCK:
        try:
            data = json.loads(DESKTOP_SETTINGS_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                if str(data.get("backdrop") or "").lower() in DESKTOP_BACKDROPS:
                    DESKTOP_SETTINGS["backdrop"] = str(data["backdrop"]).lower()
                if isinstance(data.get("opacity"), (int, float)):
                    DESKTOP_SETTINGS["opacity"] = max(50, min(100, int(data["opacity"])))
                if isinstance(data.get("blur"), (int, float)):
                    DESKTOP_SETTINGS["blur"] = max(0, min(60, int(data["blur"])))
        except (OSError, ValueError, AttributeError):
            pass
        return dict(DESKTOP_SETTINGS)


def update_desktop_settings(updates: dict[str, Any]) -> dict[str, Any]:
    """Merge and persist native-window preferences."""
    with DESKTOP_SETTINGS_LOCK:
        if "backdrop" in updates:
            name = str(updates.get("backdrop") or "").lower()
            if name in DESKTOP_BACKDROPS:
                DESKTOP_SETTINGS["backdrop"] = name
        if "opacity" in updates:
            try:
                DESKTOP_SETTINGS["opacity"] = max(50, min(100, int(float(updates["opacity"]))))
            except (TypeError, ValueError):
                pass
        if "blur" in updates:
            try:
                DESKTOP_SETTINGS["blur"] = max(0, min(60, int(float(updates["blur"]))))
            except (TypeError, ValueError):
                pass
        try:
            DESKTOP_SETTINGS_FILE.parent.mkdir(parents=True, exist_ok=True)
            temp = DESKTOP_SETTINGS_FILE.with_suffix(".tmp")
            temp.write_text(json.dumps(DESKTOP_SETTINGS, ensure_ascii=False), encoding="utf-8")
            os.replace(temp, DESKTOP_SETTINGS_FILE)
        except OSError:
            pass
        return dict(DESKTOP_SETTINGS)


def _is_permission_error(exc: BaseException) -> bool:
    if isinstance(exc, PermissionError):
        return True
    winerror = getattr(exc, "winerror", None)
    if winerror in (5, 32):
        return True
    text = str(exc).lower()
    return any(token in text for token in ("access is denied", "permission denied", "拒绝访问"))


def publish_library_root(path: str, source: str) -> int:
    global LIBRARY_ROOT, LIBRARY_VERSION, LIBRARY_UPDATED_AT, LIBRARY_SOURCE
    with LIBRARY_LOCK:
        if LIBRARY_ROOT != path:
            LIBRARY_VERSION += 1
            LIBRARY_ROOT = path
            LIBRARY_SOURCE = source
            LIBRARY_UPDATED_AT = time.time()
        return LIBRARY_VERSION


def push_control_notice(action: str, ip: str = "", user_agent: str = "") -> None:
    global CONTROL_NOTICE_SEQ
    with LIBRARY_LOCK:
        CONTROL_NOTICE_SEQ += 1
        CONTROL_NOTICES.append({
            "id": CONTROL_NOTICE_SEQ,
            "action": action,
            "ip": ip,
            "userAgent": user_agent[:240],
            "at": int(time.time()),
        })
        del CONTROL_NOTICES[:-20]


def latest_control_notice() -> dict[str, Any]:
    with LIBRARY_LOCK:
        if not CONTROL_NOTICES:
            return {"id": 0, "action": ""}
        return dict(CONTROL_NOTICES[-1])


def lan_status_payload() -> dict[str, Any]:
    with LAN_LOCK:
        running = LAN_SERVER is not None and LAN_PORT is not None
        port = LAN_PORT
    urls = []
    if running and port:
        for ip in local_ipv4_addresses():
            urls.append(f"https://{ip}:{port}/")
    return {
        "running": running,
        "port": port,
        "urls": urls,
        "passwordSet": lan_password_is_set(),
        "controlPasswordSet": lan_control_password_is_set(),
        "sessions": len(LAN_SESSIONS),
        "sessionMaxAge": LAN_SESSION_MAX_AGE,
        "tls": True,
        "caFingerprint": lan_ca_fingerprint(),
        "caReady": (TLS_DIR / "lan-ca-cert.pem").is_file(),
        "hotspotSupported": os.name == "nt",
    }


def start_lan_server() -> dict[str, Any]:
    global LAN_SERVER, LAN_THREAD, LAN_PORT, LAN_KEY
    if not lan_password_is_set():
        raise RuntimeError("请先在局域网共享中设置访问密码（至少 8 位）")
    with LAN_LOCK:
        if LAN_SERVER is not None:
            return lan_status_payload()
        cert_path, key_path, _ca_path = ensure_lan_tls_certificate()
        server = None
        port = 0
        for candidate in range(8900, 8940):
            try:
                server = LumiServer(("0.0.0.0", candidate), MediaHandler)
                port = candidate
                break
            except OSError:
                continue
        if server is None:
            raise RuntimeError("没有可用的局域网端口（8900-8939）")
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        context.load_cert_chain(str(cert_path), str(key_path))
        server.socket = context.wrap_socket(server.socket, server_side=True)
        server.is_lan = True
        server.require_lan_key = False
        server.require_password = True
        LAN_KEY = None
        LAN_PORT = port
        LAN_SERVER = server
        LAN_THREAD = threading.Thread(
            target=server.serve_forever,
            kwargs={"poll_interval": 0.2},
            name="lumishelf-lan-https",
            daemon=True,
        )
        LAN_THREAD.start()
    audit_event("lan_start", port=LAN_PORT)
    return lan_status_payload()


def stop_lan_server() -> dict[str, Any]:
    global LAN_SERVER, LAN_THREAD, LAN_PORT, LAN_KEY
    with LAN_LOCK:
        server = LAN_SERVER
        thread = LAN_THREAD
        LAN_SERVER = None
        LAN_THREAD = None
        LAN_PORT = None
        LAN_KEY = None
    if server is not None:
        try:
            server.shutdown()
            server.server_close()
        except Exception:
            pass
    if thread is not None and thread.is_alive():
        thread.join(timeout=2)
    with LAN_SESSIONS_LOCK:
        LAN_SESSIONS.clear()
    audit_event("lan_stop")
    return lan_status_payload()


def open_hotspot_settings() -> None:
    if os.name != "nt":
        raise RuntimeError("Windows 移动热点设置仅支持 Windows")
    try:
        os.startfile("ms-settings:network-mobilehotspot")  # type: ignore[attr-defined]
    except OSError as exc:
        raise RuntimeError(f"无法打开系统移动热点设置：{exc}") from exc


def open_folder_in_explorer(folder: str) -> bool:
    """Open a folder via the Windows shell API (no explorer.exe command line).

    ShellExecuteW("explorer.exe", ...) can hit 0xc0000142 and os.startfile can
    raise WinError 5 on restricted folders. SHOpenFolderAndSelectItems is the
    shell's own folder-opening API and avoids both problems.
    """
    if os.name != "nt":
        return False
    shell32 = ctypes.windll.shell32
    ole32 = ctypes.windll.ole32
    pidl = ctypes.c_void_p()
    attrs = ctypes.c_ulong()
    com_initialized = False
    try:
        # SHOpenFolderAndSelectItems requires COM on the calling thread.
        init_hr = ole32.CoInitialize(None)
        com_initialized = init_hr in (0, 1)  # S_OK / S_FALSE
        shell32.SHParseDisplayName.argtypes = [
            ctypes.c_wchar_p, ctypes.c_void_p,
            ctypes.POINTER(ctypes.c_void_p), ctypes.c_ulong,
            ctypes.POINTER(ctypes.c_ulong),
        ]
        shell32.SHOpenFolderAndSelectItems.argtypes = [
            ctypes.c_void_p, ctypes.c_uint, ctypes.c_void_p, ctypes.c_ulong,
        ]
        hr = shell32.SHParseDisplayName(
            str(folder), None, ctypes.byref(pidl), 0, ctypes.byref(attrs)
        )
        if hr != 0 or not pidl.value:
            return False
        try:
            hr = shell32.SHOpenFolderAndSelectItems(pidl, 0, None, 0)
        finally:
            ole32.CoTaskMemFree(pidl)
        return hr == 0
    except Exception:
        return False
    finally:
        if com_initialized:
            try:
                ole32.CoUninitialize()
            except Exception:
                pass


def open_firewall_helper() -> None:
    if os.name != "nt":
        raise RuntimeError("防火墙修复仅支持 Windows")
    candidates = [
        Path(sys.executable).resolve().parent / "allow-lan-firewall.ps1",
        APP_ROOT / "assets" / "allow-lan-firewall.ps1",
        APP_ROOT / "allow-lan-firewall.ps1",
    ]
    script = next((p for p in candidates if p.is_file()), None)
    if script is None:
        raise RuntimeError("没有找到防火墙修复脚本，请重新解压完整安装包")
    creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
    subprocess.Popen(
        ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(script)],
        creationflags=creationflags,
    )


APP_NAME = "LumiShelf"
APP_VERSION = "3.7.23"
SESSION_TOKEN = secrets.token_urlsafe(32)
SESSION_COOKIE = "LumiShelfSession"
LAN_COOKIE = "LumiShelfLanSession"
LAN_SESSION_TOKEN = secrets.token_urlsafe(32)
LAN_SESSIONS: dict[str, dict[str, Any]] = {}
LAN_SESSIONS_LOCK = threading.Lock()
LAN_SESSION_MAX_AGE = 7 * 24 * 60 * 60
CONTROL_SESSIONS: dict[str, dict[str, Any]] = {}
CONTROL_SESSIONS_LOCK = threading.Lock()
CONTROL_SESSION_MAX_AGE = 10 * 60
CONTROL_NOTICES: list[dict[str, Any]] = []
CONTROL_NOTICE_SEQ = 0


def clear_control_sessions() -> None:
    with CONTROL_SESSIONS_LOCK:
        CONTROL_SESSIONS.clear()


def prune_control_sessions(now: float | None = None) -> None:
    moment = time.time() if now is None else now
    with CONTROL_SESSIONS_LOCK:
        expired = [
            token for token, entry in CONTROL_SESSIONS.items()
            if moment - float(entry.get("lastSeen") or 0) > CONTROL_SESSION_MAX_AGE
        ]
        for token in expired:
            CONTROL_SESSIONS.pop(token, None)


LIBRARY_ROOT: str | None = None
LIBRARY_VERSION = 0
LIBRARY_UPDATED_AT = 0.0
LIBRARY_SOURCE = ""
LIBRARY_LOCK = threading.RLock()
PAGE_LOADED_AT = 0.0
NATIVE_WINDOW_CONTROL: dict[str, Any] = {}
SYNC_FILE = DATA_ROOT / "sync.json"
SYNC_LOCK = threading.Lock()
SYNC_ENABLED = True
DESKTOP_SETTINGS_FILE = DATA_ROOT / "desktop-window.json"
DESKTOP_SETTINGS_LOCK = threading.Lock()
DESKTOP_BACKDROPS = {"acrylic", "frosted", "mica", "micaalt", "none"}
DESKTOP_SETTINGS: dict[str, Any] = {
    "backdrop": "acrylic",
    "opacity": 100,
    "blur": 0,
}
CONTROL_LOGIN_FAILURES: dict[str, list[float]] = {}
CONTROL_LOGIN_LOCK = threading.Lock()
LAN_KEY: str | None = None
LAN_SERVER = None
LAN_THREAD: threading.Thread | None = None
LAN_PORT: int | None = None
LAN_LOCK = threading.RLock()
LAN_AUTH_FILE = DATA_ROOT / "lan_auth.json"
LAN_AUTH_LOCK = threading.Lock()
LAN_LOGIN_FAILURES: dict[str, list[float]] = {}
LAN_LOGIN_LOCK = threading.Lock()
AUDIT_LOG = DATA_ROOT / "audit.log"
AUDIT_LOCK = threading.Lock()
MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024
CACHE_MAX_BYTES = 2 * 1024 * 1024 * 1024
CACHE_WRITE_COUNTER = 0
CACHE_PRUNE_LOCK = threading.Lock()
TLS_DIR = DATA_ROOT / "tls"
LAST_SCAN_ROOT: str | None = None
ALLOWED_ROOTS: set[str] = set()
ALLOWED_ROOTS_LOCK = threading.Lock()
SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": (
        "default-src 'self'; "
        "script-src 'self' 'wasm-unsafe-eval'; "
        "worker-src 'self' blob:; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob:; "
        "media-src 'self' blob:; "
        "font-src 'self' data:; "
        "connect-src 'self'; "
        "object-src 'none'; base-uri 'self'; form-action 'self'; "
        "frame-ancestors 'none'"
    ),
}

IMAGE_EXTS = {
    # Common web / camera formats
    "jpg", "jpeg", "jpe", "jfif", "png", "apng", "gif", "webp", "bmp", "dib",
    "tif", "tiff", "ico", "cur", "svg", "svgz", "avif", "heic", "heif", "jxl",
    # Design / HDR / camera raw (scan + best-effort preview)
    "psd", "psb", "tga", "pcx", "ppm", "pgm", "pbm", "pnm", "xbm", "xpm",
    "dds", "hdr", "exr", "qoi", "raw", "dng", "cr2", "cr3", "nef", "nrw",
    "arw", "srf", "sr2", "orf", "rw2", "raf", "pef", "srw", "3fr", "erf",
    "k25", "kdc", "mef", "mos", "mrw", "x3f",
}
VIDEO_EXTS = {
    # Containers / codecs commonly found on phones, cameras and desktops
    "mp4", "m4v", "mov", "qt", "mkv", "webm", "avi", "wmv", "asf", "flv", "f4v",
    "mpg", "mpeg", "mpe", "m2v", "m1v", "mpv", "m2p", "ts", "mts", "m2ts",
    "m2t", "vob", "ogv", "3gp", "3g2", "3gpp", "3gpp2", "rm", "rmvb",
    "divx", "xvid", "mxf", "dv", "dvr-ms", "nut", "wtv", "insv", "lrv",
    "h264", "h265", "hevc", "av1", "mjpg", "mjpeg", "m3u8", "mpd",
}
AUDIO_EXTS = {
    "mp3", "mp2", "mpga", "m4a", "m4b", "aac", "flac", "wav", "wave", "ogg", "oga",
    "opus", "wma", "aiff", "aif", "aifc", "ape", "alac", "amr", "mid", "midi",
    "ac3", "dts", "mka", "wv", "tta", "dsf", "dff", "caf", "au", "snd", "ra",
}
GIF_EXTS = {"gif", "apng"}
# Chromium can render these image formats directly. Other Pillow-readable
# formats (HEIC, TIFF, PSD, TGA…) are converted on demand by /api/preview.
BROWSER_IMAGE_EXTS = {
    "jpg", "jpeg", "jpe", "jfif", "png", "apng", "gif", "webp", "bmp", "dib",
    "ico", "cur", "svg", "svgz", "avif",
}
# Formats Chromium/Edge can generally play natively. Everything else gets an
# on-demand H.264/AAC conversion (with a client-side fallback for codecs too).
DIRECT_VIDEO_EXTS = {"mp4", "m4v", "webm"}
DIRECT_AUDIO_EXTS = {
    "mp3", "mp2", "mpga", "m4a", "m4b", "aac", "flac", "wav", "wave", "ogg", "oga",
    "opus", "wma", "caf", "au", "snd",
}
IGNORED_DIRS = {
    ".git", ".svn", ".hg", "node_modules", "__pycache__", "$recycle.bin",
    "system volume information", "windows", "winsxs", "@eadir", ".thumbnails",
}

MIME_OVERRIDES = {
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".jpe": "image/jpeg",
    ".jfif": "image/jpeg", ".png": "image/png", ".apng": "image/apng",
    ".gif": "image/gif", ".webp": "image/webp", ".bmp": "image/bmp",
    ".tif": "image/tiff", ".tiff": "image/tiff", ".ico": "image/x-icon",
    ".svg": "image/svg+xml", ".svgz": "image/svg+xml", ".avif": "image/avif",
    ".heic": "image/heic", ".heif": "image/heif", ".jxl": "image/jxl",
    ".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/quicktime",
    ".mkv": "video/x-matroska", ".webm": "video/webm", ".avi": "video/x-msvideo",
    ".wmv": "video/x-ms-wmv", ".asf": "video/x-ms-asf", ".flv": "video/x-flv",
    ".f4v": "video/x-f4v", ".mpg": "video/mpeg", ".mpeg": "video/mpeg",
    ".m2v": "video/mpeg", ".ts": "video/mp2t", ".mts": "video/mp2t",
    ".m2ts": "video/mp2t", ".vob": "video/dvd", ".ogv": "video/ogg",
    ".ogg": "audio/ogg", ".3gp": "video/3gpp", ".3g2": "video/3gpp2",
    ".rm": "application/vnd.rn-realmedia", ".rmvb": "application/vnd.rn-realmedia-vbr",
    ".qt": "video/quicktime", ".m2p": "video/mpeg", ".m2t": "video/mp2t",
    ".mpv": "video/mpeg", ".mpe": "video/mpeg", ".insv": "video/mp4",
    ".lrv": "video/mp4", ".dvr-ms": "video/x-ms-dvr", ".mjpg": "video/x-motion-jpeg",
    ".mjpeg": "video/x-motion-jpeg", ".m3u8": "application/vnd.apple.mpegurl",
    ".mpd": "application/dash+xml", ".mxf": "application/mxf", ".wtv": "video/x-ms-wtv",
    ".mjs": "text/javascript", ".wasm": "application/wasm",
    ".mp3": "audio/mpeg", ".mp2": "audio/mpeg", ".mpga": "audio/mpeg",
    ".m4a": "audio/mp4", ".m4b": "audio/mp4",
    ".aac": "audio/aac", ".flac": "audio/flac", ".wav": "audio/wav",
    ".wave": "audio/wav", ".oga": "audio/ogg", ".opus": "audio/ogg",
    ".wma": "audio/x-ms-wma", ".aiff": "audio/aiff", ".aif": "audio/aiff",
    ".aifc": "audio/aiff", ".ape": "audio/x-ape", ".alac": "audio/mp4",
    ".amr": "audio/amr", ".ac3": "audio/ac3", ".dts": "audio/vnd.dts",
    ".mka": "audio/x-matroska", ".wv": "audio/x-wavpack", ".tta": "audio/x-tta",
    ".dsf": "audio/dsf", ".dff": "audio/dff", ".caf": "audio/x-caf",
    ".au": "audio/basic", ".snd": "audio/basic", ".ra": "audio/x-realaudio",
    ".rm": "application/vnd.rn-realmedia", ".mid": "audio/midi", ".midi": "audio/midi",
}
for _ext, _mime in MIME_OVERRIDES.items():
    mimetypes.add_type(_mime, _ext)


# ---------------------------------------------------------------------------
# Small utilities
# ---------------------------------------------------------------------------

def find_ffmpeg() -> str | None:
    """Find an ffmpeg executable without requiring a system-wide install."""
    env_path = os.environ.get("LUMISHELF_FFMPEG") or os.environ.get("FFMPEG_PATH")
    if env_path and Path(env_path).is_file():
        return str(Path(env_path))
    executable_dir = Path(sys.executable).resolve().parent
    for candidate in (
        executable_dir / "ffmpeg.exe",
        executable_dir / "vendor" / "ffmpeg.exe",
        VENDOR_DIR / "ffmpeg.exe",
    ):
        if candidate.is_file():
            return str(candidate)
    if VENDOR_DIR.exists():
        for candidate in VENDOR_DIR.rglob("ffmpeg*.exe"):
            if candidate.is_file():
                return str(candidate)
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg  # type: ignore
        exe = imageio_ffmpeg.get_ffmpeg_exe()
        if exe and Path(exe).is_file():
            return exe
    except Exception:
        pass
    return None


FFMPEG = find_ffmpeg()


def classify(path: Path) -> tuple[str, str] | None:
    ext = path.suffix.lower().lstrip(".")
    if ext in IMAGE_EXTS:
        return "image", ext
    if ext in VIDEO_EXTS:
        return "video", ext
    if ext in AUDIO_EXTS:
        return "audio", ext
    return None


def probe_video_compat(path: Path) -> dict[str, Any]:
    """Return codec information and whether WebView2 can decode it directly.

    WebView2 has no HEVC/ProRes/AC3/DTS decoders by default even when Windows
    Media Player can play the file. Probing lets the UI switch to FFmpeg
    transcoding before the browser throws an opaque media error.
    """
    info: dict[str, Any] = {
        "videoCodec": "", "audioCodec": "", "pixFmt": "",
        "needsTranscode": True, "reason": "",
    }
    if not FFMPEG:
        info["reason"] = "ffmpeg 不可用"
        return info
    creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
    try:
        result = subprocess.run(
            [FFMPEG, "-hide_banner", "-i", str(path)],
            stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            timeout=15, creationflags=creationflags,
        )
        text = result.stderr.decode("utf-8", "replace")
    except Exception as exc:
        info["reason"] = f"探测失败：{exc}"
        return info
    for line in text.splitlines():
        if " Video: " in line and not info["videoCodec"]:
            part = line.split(" Video: ", 1)[1]
            info["videoCodec"] = part.split()[0].strip(",").lower()
            # Pixel format appears after the codec/profile parentheses.
            for token in part.replace("(", " ").replace(")", " ").split():
                if token.startswith(("yuv", "nv12", "p010", "p016", "rgb", "gbr")):
                    info["pixFmt"] = token.lower()
                    break
        elif " Audio: " in line and not info["audioCodec"]:
            part = line.split(" Audio: ", 1)[1]
            info["audioCodec"] = part.split()[0].strip(",").lower()
    # Try native WebView2 HEVC first (Edge can use the installed HEVC Video
    # Extensions on some systems). If the decoder is absent, video.onerror
    # still falls back to FFmpeg transcoding.
    safe_video = {"h264", "avc1", "vp8", "vp9", "av1", "hevc", "h265"}
    safe_audio = {"", "aac", "mp3", "opus", "vorbis", "flac"}
    video_ok = info["videoCodec"] in safe_video
    audio_ok = info["audioCodec"] in safe_audio
    pix_ok = not (info["pixFmt"].startswith(("yuv420p10", "yuv422p10", "yuv444p10", "p010", "p016")))
    info["needsTranscode"] = not (video_ok and audio_ok and pix_ok)
    if not video_ok:
        info["reason"] = f"浏览器不支持视频编码 {info['videoCodec'] or '未知'}"
    elif not pix_ok:
        info["reason"] = f"浏览器不支持高位深 {info['pixFmt']}"
    elif not audio_ok:
        info["reason"] = f"浏览器不支持音频编码 {info['audioCodec']}"
    return info


def path_key(path: str | Path, mtime_ns: int, size: int) -> str:
    raw = f"{os.path.normcase(str(path))}|{mtime_ns}|{size}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()


def human_size(size: int) -> str:
    if size < 1024:
        return f"{size} B"
    for unit in ("KB", "MB", "GB", "TB"):
        size /= 1024.0
        if size < 1024 or unit == "TB":
            return f"{size:.1f} {unit}"
    return f"{size:.1f} TB"


def safe_int(value: Any, default: int = 0, minimum: int = 0, maximum: int = 10000) -> int:
    try:
        return max(minimum, min(maximum, int(value)))
    except (TypeError, ValueError):
        return default


def json_bytes(data: Any) -> bytes:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


# ---------------------------------------------------------------------------
# Scanning
# ---------------------------------------------------------------------------

@dataclass
class ScanJob:
    scan_id: str
    root: str
    recursive: bool
    status: str = "scanning"
    items: list[dict[str, Any]] = field(default_factory=list)
    scanned: int = 0
    images: int = 0
    videos: int = 0
    audios: int = 0
    errors: list[str] = field(default_factory=list)
    started_at: float = field(default_factory=time.time)
    finished_at: float | None = None
    cancel: threading.Event = field(default_factory=threading.Event)
    lock: threading.Lock = field(default_factory=threading.Lock)
    seen: dict[str, int] = field(default_factory=dict)
    fresh_paths: set[str] = field(default_factory=set)
    visited_dirs: set[str] = field(default_factory=set)
    cached: bool = False

    def add(self, item: dict[str, Any]) -> None:
        with self.lock:
            path = item["path"]
            index = self.seen.get(path)
            self.fresh_paths.add(path)
            if index is not None:
                self.items[index] = item
                return
            self.seen[path] = len(self.items)
            self.items.append(item)
            if item["type"] == "image":
                self.images += 1
            elif item["type"] == "audio":
                self.audios += 1
            else:
                self.videos += 1

    def snapshot(self, since: int) -> dict[str, Any]:
        with self.lock:
            total = len(self.items)
            chunk = self.items[since: since + 2000]
            payload = {
                "scanId": self.scan_id,
                "status": self.status,
                "root": self.root,
                "recursive": self.recursive,
                "scanned": self.scanned,
                "total": total,
                "images": self.images,
                "videos": self.videos,
                "audios": self.audios,
                "since": since,
                "next": since + len(chunk),
                "items": chunk,
                "cached": self.cached,
                "errors": self.errors[:8],
                "elapsed": round((self.finished_at or time.time()) - self.started_at, 2),
            }
        return payload


class ScanManager:
    def __init__(self) -> None:
        self.jobs: dict[str, ScanJob] = {}
        self.lock = threading.Lock()

    @staticmethod
    def _index_path(root: Path, recursive: bool) -> Path:
        key = hashlib.sha1(f"{root}|{recursive}".encode("utf-8")).hexdigest()
        return INDEX_DIR / key[:2] / f"{key}.json.gz"

    def _load_index(self, root: Path, recursive: bool) -> list[dict[str, Any]]:
        target = self._index_path(root, recursive)
        try:
            with gzip.open(target, "rt", encoding="utf-8") as handle:
                payload = json.load(handle)
            if payload.get("version") != 1 or not isinstance(payload.get("items"), list):
                return []
            return [item for item in payload["items"] if isinstance(item, dict) and item.get("path")]
        except (OSError, ValueError, EOFError, KeyError):
            return []

    @staticmethod
    def _save_index(root: Path, recursive: bool, items: list[dict[str, Any]]) -> None:
        target = ScanManager._index_path(root, recursive)
        target.parent.mkdir(parents=True, exist_ok=True)
        temp = target.with_suffix(target.suffix + ".part")
        try:
            with gzip.open(temp, "wt", encoding="utf-8") as handle:
                json.dump({"version": 1, "root": str(root), "recursive": recursive, "items": items}, handle, ensure_ascii=False)
            os.replace(temp, target)
        except OSError:
            try:
                temp.unlink(missing_ok=True)
            except OSError:
                pass

    def start(self, root: Path, recursive: bool) -> ScanJob:
        scan_id = uuid.uuid4().hex[:12]
        job = ScanJob(scan_id=scan_id, root=str(root), recursive=recursive)
        cached = self._load_index(root, recursive)
        if cached:
            job.cached = True
            # Only replay a small preview from disk. A huge stale index used
            # to be pushed into the DOM on the second launch, which made large
            # libraries feel frozen before the fresh scan arrived.
            preview = cached[:300]
            job.items = preview
            job.seen = {item["path"]: index for index, item in enumerate(preview)}
            job.images = sum(1 for item in preview if item.get("type") == "image")
            job.audios = sum(1 for item in preview if item.get("type") == "audio")
            job.videos = sum(1 for item in preview if item.get("type") == "video")
        with self.lock:
            # Keep only a small number of completed snapshots so large scans
            # do not pin hundreds of thousands of item dicts.
            if len(self.jobs) > 4:
                finished = sorted(
                    (j for j in self.jobs.values() if j.status != "scanning"),
                    key=lambda j: j.started_at,
                )
                for old in finished[: max(0, len(finished) - 2)]:
                    self.jobs.pop(old.scan_id, None)
            self.jobs[scan_id] = job
        threading.Thread(
            target=self._run, args=(job,), name=f"scan-{scan_id}", daemon=True
        ).start()
        return job

    def get(self, scan_id: str) -> ScanJob | None:
        with self.lock:
            return self.jobs.get(scan_id)

    def _run(self, job: ScanJob) -> None:
        root = Path(job.root)
        stack: list[Path] = [root]
        batch: list[dict[str, Any]] = []
        try:
            while stack:
                if job.cancel.is_set():
                    break
                current = stack.pop()
                try:
                    real_dir = os.path.normcase(os.path.realpath(os.fspath(current)))
                except OSError:
                    continue
                if real_dir in job.visited_dirs:
                    continue
                job.visited_dirs.add(real_dir)
                try:
                    with os.scandir(current) as iterator:
                        entries = list(iterator)
                except OSError as exc:
                    with job.lock:
                        if len(job.errors) < 8:
                            job.errors.append(f"{current}: {exc.strerror or exc}")
                    continue

                for entry in entries:
                    if job.cancel.is_set():
                        break
                    name = entry.name
                    if name.startswith(".") or name.startswith("~$"):
                        continue
                    try:
                        if entry.is_dir(follow_symlinks=False):
                            if job.recursive and name.lower() not in IGNORED_DIRS:
                                stack.append(Path(entry.path))
                            continue
                        if not entry.is_file(follow_symlinks=False):
                            continue
                        kind_info = classify(Path(name))
                        if not kind_info:
                            continue
                        st = entry.stat(follow_symlinks=False)
                        kind, ext = kind_info
                        path = Path(entry.path)
                        try:
                            rel_parent = str(path.parent.relative_to(root))
                            if rel_parent == ".":
                                rel_parent = ""
                        except ValueError:
                            rel_parent = str(path.parent)
                        item = {
                            "id": hashlib.sha1(str(path).encode("utf-8")).hexdigest()[:16],
                            "path": str(path),
                            "name": name,
                            "ext": ext,
                            "type": kind,
                            "animated": ext in GIF_EXTS,
                            "direct": kind == "image" or ext in DIRECT_VIDEO_EXTS or ext in DIRECT_AUDIO_EXTS,
                            "browserImage": ext in BROWSER_IMAGE_EXTS,
                            "size": st.st_size,
                            "modified": int(st.st_mtime),
                            "mtimeNs": st.st_mtime_ns,
                            "folder": rel_parent,
                        }
                        batch.append(item)
                        if len(batch) >= 24:
                            for pending in batch:
                                job.add(pending)
                            with job.lock:
                                job.scanned += len(batch)
                            batch.clear()
                    except OSError:
                        continue

                with job.lock:
                    job.scanned += 1

            for pending in batch:
                job.add(pending)
            with job.lock:
                job.status = "cancelled" if job.cancel.is_set() else "done"
                job.finished_at = time.time()
                fresh_items = [item for item in job.items if item["path"] in job.fresh_paths]
            if job.status == "done" and fresh_items:
                self._save_index(root, job.recursive, fresh_items)
        except Exception as exc:  # keep the UI informed instead of dying silently
            with job.lock:
                job.status = "error"
                job.errors.append(str(exc))
                job.finished_at = time.time()


SCANS = ScanManager()


# ---------------------------------------------------------------------------
# Thumbnails
# ---------------------------------------------------------------------------

class Thumbnailer:
    def __init__(self) -> None:
        workers = min(8, max(4, (os.cpu_count() or 4)))
        self.semaphore = threading.BoundedSemaphore(workers)
        self.locks: dict[str, threading.Lock] = {}
        self.guard = threading.Lock()

    def _lock_for(self, key: str) -> threading.Lock:
        with self.guard:
            lock = self.locks.get(key)
            if lock is None:
                lock = threading.Lock()
                self.locks[key] = lock
            return lock

    @staticmethod
    def _read_cached(target: Path, mime: str) -> bytes | None:
        """Read a cached file only if it is complete and has a sane header.

        A crash or a full disk can leave a zero/truncated cache file behind;
        returning that to WebView2 produces a stuck shimmer and a second failed
        request on every reopen. Validate cheaply and regenerate on mismatch.
        """
        try:
            data = target.read_bytes()
        except OSError:
            return None
        if not data:
            return None
        # A valid 1×1 JPEG/WebP still needs well over 64 bytes; tiny "valid
        # header" files are truncated leftovers from a crashed write.
        if len(data) < 64:
            return None
        if mime == "image/jpeg" and not data.startswith(b"\xff\xd8"):
            return None
        if mime == "image/webp" and not (data[:4] == b"RIFF" and data[8:12] == b"WEBP"):
            return None
        return data

    def get(self, path: Path, mtime_ns: int, size: int, width: int, height: int) -> tuple[bytes, str]:
        key = path_key(path, mtime_ns, size)
        target = THUMB_DIR / key[:2] / f"{key}_{width}x{height}.jpg"
        lock = self._lock_for(str(target))
        with lock:
            if target.is_file() and target.stat().st_size > 0:
                cached = self._read_cached(target, "image/jpeg")
                if cached is not None:
                    return cached, "image/jpeg"
                try:
                    target.unlink(missing_ok=True)
                except OSError:
                    pass
            target.parent.mkdir(parents=True, exist_ok=True)
            with self.semaphore:
                data, mime = self._render(path, width, height)
            temp = target.with_suffix(target.suffix + ".part")
            temp.write_bytes(data)
            try:
                os.replace(temp, target)
            except OSError:
                target.write_bytes(data)
                try:
                    temp.unlink(missing_ok=True)
                except OSError:
                    pass
            return data, mime

    def get_preview(self, path: Path, mtime_ns: int, size: int, max_dim: int = 4096) -> tuple[bytes, str]:
        """Render a browser-friendly preview for HEIC/TIFF/PSD and similar images."""
        key = path_key(path, mtime_ns, size)
        target = PREVIEW_DIR / key[:2] / f"{key}_{max_dim}.webp"
        lock = self._lock_for(str(target))
        with lock:
            if target.is_file() and target.stat().st_size > 0:
                cached = self._read_cached(target, "image/webp")
                if cached is not None:
                    return cached, "image/webp"
                try:
                    target.unlink(missing_ok=True)
                except OSError:
                    pass
            target.parent.mkdir(parents=True, exist_ok=True)
            with self.semaphore:
                data, mime = self._image_webp(path, max_dim, max_dim)
            temp = target.with_suffix(target.suffix + ".part")
            temp.write_bytes(data)
            try:
                os.replace(temp, target)
            except OSError:
                target.write_bytes(data)
                try:
                    temp.unlink(missing_ok=True)
                except OSError:
                    pass
            return data, mime

    def get_animated(self, path: Path, mtime_ns: int, size: int, width: int, height: int) -> tuple[bytes, str]:
        """Small animated WebP thumbnail for GIF/APNG previews."""
        key = path_key(path, mtime_ns, size)
        target = THUMB_DIR / key[:2] / f"{key}_{width}x{height}_anim.webp"
        lock = self._lock_for(str(target))
        with lock:
            if target.is_file() and target.stat().st_size > 0:
                cached = self._read_cached(target, "image/webp")
                if cached is not None:
                    return cached, "image/webp"
                try:
                    target.unlink(missing_ok=True)
                except OSError:
                    pass
            target.parent.mkdir(parents=True, exist_ok=True)
            with self.semaphore:
                try:
                    data, mime = self._animated(path, width, height)
                except Exception:
                    data, mime = self._image(path, width, height)
            temp = target.with_suffix(target.suffix + ".part")
            temp.write_bytes(data)
            try:
                os.replace(temp, target)
            except OSError:
                target.write_bytes(data)
                try:
                    temp.unlink(missing_ok=True)
                except OSError:
                    pass
            return data, mime

    def _animated(self, path: Path, width: int, height: int) -> tuple[bytes, str]:
        if Image is None:
            raise RuntimeError("缺少 Pillow，请运行 pip install Pillow")
        with Image.open(path) as source:
            total = int(getattr(source, "n_frames", 1) or 1)
            if total <= 1:
                return self._image(path, width, height)
            step = max(1, (total + 47) // 48)
            frames = []
            durations = []
            for frame_index in range(0, total, step):
                source.seek(frame_index)
                try:
                    frame = ImageOps.exif_transpose(source)
                except Exception:
                    frame = source.copy()
                if frame.mode in ("RGBA", "LA") or (frame.mode == "P" and "transparency" in frame.info):
                    frame = frame.convert("RGBA")
                else:
                    frame = frame.convert("RGB")
                frame.thumbnail((width, height), Image.Resampling.LANCZOS, reducing_gap=2.0)
                frames.append(frame.copy())
                durations.append(max(20, min(500, int(source.info.get("duration", 80) or 80) * step)))
        if not frames:
            raise RuntimeError("动图没有可读取的帧")
        output = io.BytesIO()
        frames[0].save(
            output,
            "WEBP",
            save_all=True,
            append_images=frames[1:],
            duration=durations,
            loop=0,
            quality=72,
            method=3,
        )
        return output.getvalue(), "image/webp"

    def _render(self, path: Path, width: int, height: int) -> tuple[bytes, str]:
        ext = path.suffix.lower().lstrip(".")
        if ext in VIDEO_EXTS:
            return self._video(path, width, height)
        return self._image(path, width, height)

    def _open_flattened(self, path: Path, width: int, height: int, draft: bool = False) -> Image.Image:
        if Image is None:
            raise RuntimeError("缺少 Pillow，请运行 pip install Pillow")
        ext = path.suffix.lower().lstrip(".")
        with Image.open(path) as source:
            try:
                source.seek(0)
            except EOFError:
                pass
            if draft and ext in ("jpg", "jpeg", "jpe", "jfif"):
                try:
                    source.draft("RGB", (width * 2, height * 2))
                except Exception:
                    pass
            image = ImageOps.exif_transpose(source)
            if getattr(image, "is_animated", False):
                image.seek(0)
            if image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info):
                image = image.convert("RGBA")
                background = Image.new("RGB", image.size, (27, 32, 40))
                image = Image.alpha_composite(background.convert("RGBA"), image).convert("RGB")
            else:
                image = image.convert("RGB")
            image.thumbnail((width, height), Image.Resampling.LANCZOS, reducing_gap=2.0)
            return image.copy()

    def _image(self, path: Path, width: int, height: int) -> tuple[bytes, str]:
        image = self._open_flattened(path, width, height, draft=True)
        output = io.BytesIO()
        image.save(output, "JPEG", quality=82, optimize=False, progressive=False)
        return output.getvalue(), "image/jpeg"

    def _image_webp(self, path: Path, width: int, height: int) -> tuple[bytes, str]:
        image = self._open_flattened(path, width, height, draft=False)
        output = io.BytesIO()
        image.save(output, "WEBP", quality=88, method=4)
        return output.getvalue(), "image/webp"

    def _video(self, path: Path, width: int, height: int) -> tuple[bytes, str]:
        if cv2 is None:
            raise RuntimeError("缺少 OpenCV，请运行 pip install opencv-python")
        capture = None
        try:
            capture = cv2.VideoCapture(str(path))
            if not capture.isOpened():
                raise RuntimeError("OpenCV 无法读取视频画面")
            fps = float(capture.get(cv2.CAP_PROP_FPS) or 0)
            frame_count = float(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
            duration_ms = (frame_count / fps * 1000.0) if fps > 0 and frame_count > 0 else 0.0
            target = min(duration_ms * 0.18, 3000.0) if duration_ms > 0 else 500.0
            try:
                capture.set(cv2.CAP_PROP_POS_MSEC, max(0.0, target))
            except Exception:
                pass
            ok, frame = capture.read()
            if not ok or frame is None:
                capture.set(cv2.CAP_PROP_POS_FRAMES, 0)
                ok, frame = capture.read()
            if not ok or frame is None:
                raise RuntimeError("视频中没有可提取的画面")
            h, w = frame.shape[:2]
            scale = min(width / max(w, 1), height / max(h, 1), 1.0)
            if scale < 1.0:
                frame = cv2.resize(
                    frame,
                    (max(1, int(w * scale)), max(1, int(h * scale))),
                    interpolation=cv2.INTER_AREA,
                )
            ok, encoded = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 82])
            if not ok:
                raise RuntimeError("缩略图编码失败")
            return encoded.tobytes(), "image/jpeg"
        except Exception as opencv_error:
            # OpenCV often lacks support for AV1/HEVC/ProRes/HDR containers.
            # Fall back to the bundled ffmpeg frame extractor.
            try:
                return self._video_thumb_ffmpeg(path, width, height)
            except Exception as ffmpeg_error:
                raise RuntimeError(
                    f"无法读取视频画面：{opencv_error}; ffmpeg: {ffmpeg_error}"
                ) from ffmpeg_error
        finally:
            if capture is not None:
                capture.release()

    def _video_thumb_ffmpeg(self, path: Path, width: int, height: int) -> tuple[bytes, str]:
        if not FFMPEG:
            raise RuntimeError("未找到 ffmpeg")
        command = [
            FFMPEG, "-hide_banner", "-loglevel", "error",
            "-analyzeduration", "100M", "-probesize", "100M",
            "-ss", "1", "-i", str(path), "-map", "0:V:0?", "-frames:v", "1",
            "-vf", f"scale={max(16, width)}:{max(16, height)}:force_original_aspect_ratio=decrease",
            "-f", "image2pipe", "-vcodec", "mjpeg", "-q:v", "3", "pipe:1",
        ]
        creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        result = subprocess.run(
            command, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            timeout=25, creationflags=creationflags,
        )
        if result.returncode != 0 or not result.stdout:
            raise RuntimeError(
                (result.stderr.decode("utf-8", "replace").strip().splitlines() or ["ffmpeg 无输出"])[-1]
            )
        return result.stdout, "image/jpeg"

    def clear(self) -> int:
        removed = 0
        for root in (THUMB_DIR, PREVIEW_DIR, TRANSCODE_DIR, INDEX_DIR):
            for file in root.rglob("*"):
                if file.is_file():
                    try:
                        file.unlink()
                        removed += 1
                    except OSError:
                        pass
        return removed


THUMBS = Thumbnailer()


# ---------------------------------------------------------------------------
# Video transcoding (on demand, for formats the browser can't decode)
# ---------------------------------------------------------------------------

@dataclass
class TranscodeJob:
    job_id: str
    source: str
    output: Path
    status: str = "queued"
    progress: float = 0.0
    error: str = ""
    created_at: float = field(default_factory=time.time)
    process: subprocess.Popen | None = None
    cancel: threading.Event = field(default_factory=threading.Event)
    lock: threading.Lock = field(default_factory=threading.Lock)

    def payload(self) -> dict[str, Any]:
        with self.lock:
            return {
                "id": self.job_id,
                "status": self.status,
                "progress": round(self.progress, 4),
                "error": self.error,
                "url": f"/api/transcoded/{self.job_id}" if self.status == "ready" else None,
                "cached": self.status == "ready" and self.progress >= 1,
            }


class TranscodeManager:
    def __init__(self) -> None:
        self.jobs: dict[str, TranscodeJob] = {}
        self.lock = threading.Lock()
        self.slots = threading.BoundedSemaphore(2)

    def start(self, path: Path) -> TranscodeJob:
        stat = path.stat()
        digest = hashlib.sha1(
            f"{os.path.normcase(str(path))}|{stat.st_mtime_ns}|{stat.st_size}".encode("utf-8")
        ).hexdigest()[:20]
        output = TRANSCODE_DIR / f"{digest}.mp4"
        with self.lock:
            existing = self.jobs.get(digest)
            if existing:
                return existing
            job = TranscodeJob(job_id=digest, source=str(path), output=output)
            if output.is_file() and output.stat().st_size > 0:
                job.status = "ready"
                job.progress = 1.0
            else:
                self.jobs[digest] = job
        if job.status != "ready":
            if not FFMPEG:
                job.status = "error"
                job.error = "未找到 ffmpeg，无法转换该视频。可安装 ffmpeg 或使用浏览器原生格式。"
                return job
            threading.Thread(target=self._run, args=(job,), name=f"transcode-{digest[:6]}", daemon=True).start()
        return job

    def get(self, job_id: str) -> TranscodeJob | None:
        with self.lock:
            return self.jobs.get(job_id)

    def _run(self, job: TranscodeJob) -> None:
        with self.slots:
            self._run_job(job)

    def _run_job(self, job: TranscodeJob) -> None:
        tmp = job.output.with_suffix(".part.mp4")
        cmd = [
            FFMPEG or "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            "-analyzeduration", "100M", "-probesize", "100M",
            "-fflags", "+genpts", "-err_detect", "ignore_err", "-ignore_unknown",
            "-i", job.source,
            "-map", "0:V:0?", "-map", "0:a:0?",
            "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
            "-profile:v", "high", "-tag:v", "avc1",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-ac", "2",
            "-avoid_negative_ts", "make_zero",
            "-max_muxing_queue_size", "1024", "-movflags", "+faststart",
            "-progress", "pipe:1", "-nostats",
            str(tmp),
        ]
        with job.lock:
            job.status = "converting"
        duration = self._probe_duration(job.source)
        creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        started = time.monotonic()
        try:
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                encoding="utf-8",
                errors="replace",
                bufsize=1,
                creationflags=creationflags,
            )
            with job.lock:
                job.process = process
            watchdog = threading.Timer(1800, lambda: process.kill() if process.poll() is None else None)
            watchdog.daemon = True
            watchdog.start()
            assert process.stdout is not None
            tail: list[str] = []
            for line in process.stdout:
                line = line.strip()
                if time.monotonic() - started > 1800:
                    process.kill()
                    with job.lock:
                        job.status = "error"
                        job.error = "视频转换超时（30 分钟）"
                    break
                if job.cancel.is_set():
                    process.kill()
                    break
                if line:
                    tail.append(line)
                    del tail[:-16]
                match = re.match(r"out_time=(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)", line)
                if match and duration > 0:
                    hours = int(match.group(1) or 0)
                    minutes = int(match.group(2))
                    seconds = float(match.group(3))
                    elapsed = hours * 3600 + minutes * 60 + seconds
                    with job.lock:
                        job.progress = max(job.progress, min(0.985, elapsed / duration))
                elif line.startswith("out_time_us=") and duration > 0:
                    try:
                        elapsed = int(line.split("=", 1)[1]) / 1_000_000
                        with job.lock:
                            job.progress = max(job.progress, min(0.985, elapsed / duration))
                    except ValueError:
                        pass
            code = process.wait()
            if job.cancel.is_set():
                with job.lock:
                    job.status = "cancelled"
                    job.error = "转换已取消"
                return
            if code != 0:
                with job.lock:
                    job.status = "error"
                    job.error = "视频转换失败：" + (" | ".join(tail[-4:]) or f"ffmpeg 退出码 {code}")
                return
            if not tmp.is_file() or tmp.stat().st_size == 0:
                with job.lock:
                    job.status = "error"
                    job.error = "视频转换完成但没有生成文件"
                return
            try:
                os.replace(tmp, job.output)
            except OSError:
                shutil.move(str(tmp), str(job.output))
            with job.lock:
                job.status = "ready"
                job.progress = 1.0
        except Exception as exc:
            with job.lock:
                job.status = "error"
                job.error = f"视频转换失败：{exc}"
        finally:
            try:
                if tmp.exists():
                    tmp.unlink()
            except OSError:
                pass
            try:
                watchdog.cancel()
            except (NameError, AttributeError):
                pass

    @staticmethod
    def _probe_duration(path: str) -> float:
        if cv2 is None:
            return 0.0
        capture = cv2.VideoCapture(str(path))
        if not capture.isOpened():
            capture.release()
            return 0.0
        fps = float(capture.get(cv2.CAP_PROP_FPS) or 0)
        frames = float(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        capture.release()
        if fps > 0 and frames > 0:
            return frames / fps
        return 0.0


TRANSCODES = TranscodeManager()


def hevc_fragmented_mp4(path: Path) -> Path:
    """Remux HEVC to fragmented MP4 without re-encoding (fast, lossless).

    The browser then decodes HEVC with the bundled @hevcjs/core WASM decoder.
    """
    if not FFMPEG:
        raise RuntimeError("未找到 ffmpeg，无法封装 HEVC")
    stat = path.stat()
    digest = hashlib.sha1(
        f"{os.path.normcase(str(path))}|{stat.st_mtime_ns}|{stat.st_size}".encode("utf-8")
    ).hexdigest()[:20]
    output = TRANSCODE_DIR / f"hevc-{digest}.frag.mp4"
    if output.is_file() and output.stat().st_size > 0:
        return output
    tmp = output.with_suffix(".part.mp4")
    cmd = [
        FFMPEG, "-hide_banner", "-loglevel", "error", "-y",
        "-analyzeduration", "100M", "-probesize", "100M",
        "-i", str(path),
        "-map", "0:V:0?", "-map", "0:a:0?",
        "-c", "copy", "-movflags", "frag_keyframe+empty_moov+default_base_moof",
        "-f", "mp4", str(tmp),
    ]
    creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
    result = subprocess.run(
        cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        timeout=300, creationflags=creationflags,
    )
    if result.returncode != 0 or not tmp.is_file() or tmp.stat().st_size == 0:
        try:
            tmp.unlink(missing_ok=True)
        except OSError:
            pass
        error = result.stderr.decode("utf-8", "replace").strip().splitlines()
        raise RuntimeError((error or ["ffmpeg remux 无输出"])[-1])
    os.replace(tmp, output)
    return output


# ---------------------------------------------------------------------------
# HTTP server
# ---------------------------------------------------------------------------

class MediaHandler(BaseHTTPRequestHandler):
    server_version = APP_NAME
    sys_version = ""
    protocol_version = "HTTP/1.1"
    timeout = 20

    # ----- security ---------------------------------------------------------
    @staticmethod
    def _hostname_allowed(hostname: str | None) -> bool:
        if not hostname:
            return False
        name = hostname.strip("[]").lower()
        if name == "localhost":
            return True
        try:
            address = ipaddress.ip_address(name)
        except ValueError:
            return False
        return address.is_loopback or address.is_private or address.is_link_local

    def _host_ok(self) -> bool:
        raw = self.headers.get("Host", "")
        try:
            hostname = urllib.parse.urlsplit("//" + raw).hostname
        except ValueError:
            return False
        return self._hostname_allowed(hostname)

    def _origin_ok(self) -> bool:
        origin = self.headers.get("Origin")
        if not origin:
            return True
        try:
            parsed = urllib.parse.urlsplit(origin)
        except ValueError:
            return False
        if parsed.scheme not in ("http", "https"):
            return False
        if not self._hostname_allowed(parsed.hostname):
            return False
        try:
            server_port = int(self.server.server_address[1])
        except (TypeError, IndexError, ValueError):
            return True
        return parsed.port in (None, server_port)

    def _authorized(self) -> bool:
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie", ""))
        except Exception:
            return False
        is_lan = bool(getattr(self.server, "is_lan", False))
        cookie_name = LAN_COOKIE if is_lan else SESSION_COOKIE
        morsel = cookie.get(cookie_name)
        if not morsel:
            return False
        if is_lan:
            now = time.time()
            with LAN_SESSIONS_LOCK:
                session = LAN_SESSIONS.get(morsel.value)
                if not session:
                    return False
                if now - float(session.get("createdAt") or 0) > LAN_SESSION_MAX_AGE:
                    LAN_SESSIONS.pop(morsel.value, None)
                    return False
                session["lastSeenAt"] = now
                return True
        return bool(secrets.compare_digest(morsel.value, SESSION_TOKEN))

    def _guard(self, route: str) -> bool:
        if not self._host_ok():
            self._error(HTTPStatus.FORBIDDEN, "Host 不在允许范围")
            return False
        if not self._origin_ok():
            self._error(HTTPStatus.FORBIDDEN, "Origin 不在允许范围")
            return False
        is_lan = bool(getattr(self.server, "is_lan", False))
        if is_lan and route == "/api/lan/ca.crt":
            return True
        if is_lan and route in (
            "/api/open", "/api/reveal", "/api/cache/clear",
            "/api/lan/start", "/api/lan/stop", "/api/lan/hotspot", "/api/lan/firewall",
            "/api/lan/status", "/api/lan/password", "/api/lan/control-password",
            "/api/lan/sessions/revoke", "/api/control/notice",
            "/api/window/appearance", "/api/window/move"
        ):
            self._error(HTTPStatus.FORBIDDEN, "局域网客户端为只读模式")
            return False
        if route.startswith("/api/") and route != "/api/health":
            if is_lan and route == "/api/lan/login":
                return True
            if not self._authorized():
                self._error(HTTPStatus.UNAUTHORIZED, "会话已失效，请重新登录")
                return False
        return True

    # ----- response helpers -------------------------------------------------
    def _send(self, status: int, body: bytes = b"", content_type: str = "text/plain; charset=utf-8",
              extra_headers: dict[str, str] | None = None) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        for key, value in SECURITY_HEADERS.items():
            self.send_header(key, value)
        if extra_headers:
            for key, value in extra_headers.items():
                self.send_header(key, value)
        self.end_headers()
        if self.command != "HEAD" and body:
            self.wfile.write(body)

    def _serve_lan_login(self) -> None:
        candidate = STATIC_DIR / "lan-login.html"
        if not candidate.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "登录页面不存在")
        self._send(
            HTTPStatus.OK,
            candidate.read_bytes(),
            "text/html; charset=utf-8",
            {"Cache-Control": "no-store"},
        )

    def _serve_index(self, query: dict[str, list[str]] | None = None) -> None:
        if getattr(self.server, "is_lan", False) and not self._authorized():
            return self._serve_lan_login()
        if getattr(self.server, "require_lan_key", False) and not self._authorized():
            supplied = ((query or {}).get("key") or [""])[0]
            if not supplied or not LAN_KEY or not secrets.compare_digest(supplied, LAN_KEY):
                return self._error(
                    HTTPStatus.UNAUTHORIZED,
                    "局域网访问需要在 URL 后附加启动时显示的访问密钥（?key=...）",
                )
        candidate = STATIC_DIR / "index.html"
        if not candidate.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "页面不存在")
        data = candidate.read_bytes()
        if getattr(self.server, "is_lan", False):
            self._send(HTTPStatus.OK, data, "text/html; charset=utf-8", {
                "Cache-Control": "no-cache",
            })
            return
        cookie = f"{SESSION_COOKIE}={SESSION_TOKEN}; Path=/; HttpOnly; SameSite=Strict"
        self._send(HTTPStatus.OK, data, "text/html; charset=utf-8", {
            "Cache-Control": "no-cache",
            "Set-Cookie": cookie,
        })

    def _json(self, data: Any, status: int = 200, extra_headers: dict[str, str] | None = None) -> None:
        self._send(status, json_bytes(data), "application/json; charset=utf-8", extra_headers)

    def _control_authorized(self) -> bool:
        if not getattr(self.server, "is_lan", False):
            return True
        supplied = self.headers.get("X-LumiShelf-Control", "")
        if not supplied:
            return False
        now = time.time()
        client_ip = self.client_address[0] if self.client_address else "?"
        with CONTROL_SESSIONS_LOCK:
            entry = CONTROL_SESSIONS.get(supplied)
            if not entry:
                return False
            # A token is valid only for the address that created it. Moving to
            # another device/IP requires the control password again.
            if entry.get("ip") != client_ip:
                CONTROL_SESSIONS.pop(supplied, None)
                return False
            if now - float(entry.get("lastSeen") or 0) > CONTROL_SESSION_MAX_AGE:
                CONTROL_SESSIONS.pop(supplied, None)
                return False
            entry["lastSeen"] = now
            return True

    def _lan_control_login(self) -> None:
        if not getattr(self.server, "is_lan", False):
            return self._error(HTTPStatus.FORBIDDEN, "只允许局域网客户端进入控制模式")
        client_ip = self.client_address[0] if self.client_address else "?"
        now = time.time()
        with CONTROL_LOGIN_LOCK:
            attempts = [t for t in CONTROL_LOGIN_FAILURES.get(client_ip, []) if now - t < 300]
            if len(attempts) >= 5:
                return self._error(HTTPStatus.TOO_MANY_REQUESTS, "控制密码尝试次数过多，请 5 分钟后再试")
            CONTROL_LOGIN_FAILURES[client_ip] = attempts
        if not lan_control_password_is_set():
            return self._error(HTTPStatus.CONFLICT, "电脑端还没有设置控制密码")
        body = self._read_json()
        password = str(body.get("password") or "")
        if not password or not verify_lan_control_password(password):
            with CONTROL_LOGIN_LOCK:
                CONTROL_LOGIN_FAILURES.setdefault(client_ip, []).append(now)
            audit_event("control_login_failed", ip=client_ip)
            return self._error(HTTPStatus.UNAUTHORIZED, "控制密码错误")
        with CONTROL_LOGIN_LOCK:
            CONTROL_LOGIN_FAILURES.pop(client_ip, None)
        audit_event("control_login_ok", ip=client_ip)
        push_control_notice(
            "enter",
            ip=client_ip,
            user_agent=self.headers.get("User-Agent", ""),
        )
        user_agent = self.headers.get("User-Agent", "")
        now = time.time()
        prune_control_sessions(now)
        with CONTROL_SESSIONS_LOCK:
            token = None
            # Reuse a still-valid session for the same device and UA, but keep
            # tokens from other tabs/devices alive instead of invalidating them.
            for existing, entry in CONTROL_SESSIONS.items():
                if entry.get("ip") == client_ip and entry.get("userAgent") == user_agent:
                    token = existing
                    entry["lastSeen"] = now
                    break
            if token is None:
                token = secrets.token_urlsafe(32)
                CONTROL_SESSIONS[token] = {
                    "ip": client_ip,
                    "userAgent": user_agent,
                    "createdAt": now,
                    "lastSeen": now,
                }
        self._json(
            {"ok": True, "token": token},
            extra_headers={"Cache-Control": "no-store"},
        )

    def _lan_control_logout(self) -> None:
        supplied = self.headers.get("X-LumiShelf-Control", "")
        if supplied:
            with CONTROL_SESSIONS_LOCK:
                CONTROL_SESSIONS.pop(supplied, None)
        push_control_notice(
            "exit",
            ip=self.client_address[0] if self.client_address else "",
            user_agent=self.headers.get("User-Agent", ""),
        )
        self._json({"ok": True})

    def _lan_login(self) -> None:
        if not getattr(self.server, "is_lan", False):
            return self._error(HTTPStatus.FORBIDDEN, "只允许局域网客户端登录")
        client_ip = self.client_address[0] if self.client_address else "?"
        now = time.time()
        with LAN_LOGIN_LOCK:
            attempts = [t for t in LAN_LOGIN_FAILURES.get(client_ip, []) if now - t < 300]
            if len(attempts) >= 8:
                return self._error(HTTPStatus.TOO_MANY_REQUESTS, "尝试次数过多，请 5 分钟后再试")
            LAN_LOGIN_FAILURES[client_ip] = attempts
        if not lan_password_is_set():
            return self._error(HTTPStatus.CONFLICT, "电脑端还没有设置局域网访问密码")
        body = self._read_json()
        password = str(body.get("password") or "")
        if not password or not verify_lan_password(password):
            with LAN_LOGIN_LOCK:
                LAN_LOGIN_FAILURES.setdefault(client_ip, []).append(now)
            audit_event("lan_login_failed", ip=client_ip)
            return self._error(HTTPStatus.UNAUTHORIZED, "访问密码错误")
        with LAN_LOGIN_LOCK:
            LAN_LOGIN_FAILURES.pop(client_ip, None)
        audit_event("lan_login_ok", ip=client_ip)
        token = secrets.token_urlsafe(32)
        now = time.time()
        with LAN_SESSIONS_LOCK:
            # Keep the session table bounded and drop stale cookies.
            for key, value in list(LAN_SESSIONS.items()):
                if now - float(value.get("createdAt") or 0) > LAN_SESSION_MAX_AGE:
                    LAN_SESSIONS.pop(key, None)
            LAN_SESSIONS[token] = {
                "ip": client_ip,
                "userAgent": self.headers.get("User-Agent", "")[:240],
                "createdAt": now,
                "lastSeenAt": now,
            }
        cookie = (
            f"{LAN_COOKIE}={token}; Path=/; HttpOnly; SameSite=Strict; Secure; "
            f"Max-Age={LAN_SESSION_MAX_AGE}"
        )
        self._json({"ok": True}, extra_headers={"Set-Cookie": cookie, "Cache-Control": "no-store"})

    def _error(self, status: int, message: str) -> None:
        self._json({"error": message}, status)

    def _read_json(self) -> dict[str, Any]:
        try:
            content_type = self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
            if self.command == "POST" and content_type and content_type != "application/json":
                return {}
            length = min(safe_int(self.headers.get("Content-Length", "0"), 0, 0), 2_000_000)
            raw = self.rfile.read(length) if length else b"{}"
            data = json.loads(raw.decode("utf-8")) if raw else {}
            return data if isinstance(data, dict) else {}
        except (ValueError, UnicodeDecodeError):
            return {}

    def log_message(self, fmt: str, *args: Any) -> None:
        # Keep the console quiet for thumbnails; show useful API calls only.
        stream = sys.stdout
        if stream is None or getattr(stream, "closed", False):
            return
        try:
            message = fmt % args
        except Exception:
            message = fmt
        if "/api/thumb" in message or "GET /static" in message:
            return
        try:
            stream.write(f"[{time.strftime('%H:%M:%S')}] {message}\n")
            stream.flush()
        except Exception:
            pass

    # ----- routing ----------------------------------------------------------
    def do_HEAD(self) -> None:
        self.do_GET()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        route = parsed.path
        query = urllib.parse.parse_qs(parsed.query)
        if route in ("/", "/index.html", "/api/initial"):
            global PAGE_LOADED_AT
            PAGE_LOADED_AT = time.time()
        if not self._guard(route):
            return
        try:
            if route in ("/", "/index.html"):
                return self._serve_index(query)
            if route.startswith("/static/"):
                rel = route.removeprefix("/static/")
                return self._static_file(rel)
            if route.startswith("/samples/"):
                return self._serve_sample(route)
            if route == "/api/backgrounds":
                return self._backgrounds()
            if route == "/api/window/appearance":
                settings = get_desktop_settings()
                return self._json({
                    "native": bool(NATIVE_WINDOW_CONTROL),
                    "backdrop": settings["backdrop"],
                    "opacity": settings["opacity"],
                    "blur": settings["blur"],
                })
            if route == "/favicon.ico":
                return self._static_file("favicon.svg", content_type="image/svg+xml")
            if route == "/api/health":
                return self._health()
            if route == "/api/shortcuts":
                return self._shortcuts()
            if route == "/api/browse":
                return self._browse(query)
            if route == "/api/thumb":
                return self._thumbnail(query)
            if route == "/api/animthumb":
                return self._animated_thumbnail(query)
            if route == "/api/audioinfo":
                return self._audio_info(query)
            if route == "/api/preview":
                return self._image_preview(query)
            if route == "/api/videoinfo":
                return self._video_info(query)
            if route == "/api/hevcstream":
                return self._hevc_stream(query)
            if route == "/api/media":
                return self._media(query)
            if route == "/api/download":
                return self._download(query)
            if route == "/api/initial":
                return self._initial()
            if route == "/api/lan/status":
                return self._json(lan_status_payload())
            if route == "/api/lan/password":
                return self._json({"set": lan_password_is_set(), "minLength": 8})
            if route == "/api/cache/stats":
                return self._json(cache_stats())
            if route == "/api/library/state":
                return self._json(library_state())
            if route == "/api/sync":
                return self._json({"enabled": sync_enabled()})
            if route == "/api/control/notice":
                return self._json(latest_control_notice())
            if route == "/api/lan/ca.crt":
                return self._serve_lan_ca()
            if route == "/api/lan/qr":
                status = lan_status_payload()
                urls = status.get("urls") or []
                if not status.get("running") or not urls:
                    return self._error(HTTPStatus.NOT_FOUND, "局域网共享未开启")
                if segno is None:
                    return self._error(HTTPStatus.NOT_IMPLEMENTED, "当前版本未安装二维码组件")
                requested = (query.get("url") or [urls[0]])[0]
                if requested not in urls:
                    return self._error(HTTPStatus.BAD_REQUEST, "二维码地址不在当前共享地址中")
                output = io.BytesIO()
                segno.make(requested, error="m").save(
                    output,
                    kind="png",
                    scale=8,
                    border=2,
                    dark="#121820",
                    light="#ffffff",
                )
                return self._send(
                    HTTPStatus.OK,
                    output.getvalue(),
                    "image/png",
                    {"Cache-Control": "no-store"},
                )
            if route.startswith("/api/scan/"):
                return self._scan_get(route, query)
            if route == "/api/transcode":
                return self._json({"error": "请使用 POST"}, HTTPStatus.METHOD_NOT_ALLOWED)
            if route == "/api/transcode-stream":
                return self._transcode_stream(query)
            if route.startswith("/api/transcode/"):
                job_id = route.removeprefix("/api/transcode/").split("/")[0]
                job = TRANSCODES.get(job_id)
                if not job:
                    return self._error(HTTPStatus.NOT_FOUND, "转换任务不存在")
                return self._json(job.payload())
            if route.startswith("/api/transcoded/"):
                return self._transcoded(route)
            return self._error(HTTPStatus.NOT_FOUND, "页面不存在")
        except BrokenPipeError:
            return
        except Exception as exc:
            self.log_error("GET %s failed: %s", self.path, exc)
            try:
                self._error(HTTPStatus.INTERNAL_SERVER_ERROR, f"服务器错误：{exc}")
            except Exception:
                pass

    def do_POST(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        route = parsed.path
        query = urllib.parse.parse_qs(parsed.query)
        if not self._guard(route):
            return
        try:
            if route in ("/api/cache/clear", "/api/preferences", "/api/lan/start", "/api/lan/stop", "/api/lan/hotspot", "/api/lan/firewall", "/api/lan/control/logout"):
                self._read_json()
            if route == "/api/scan":
                return self._scan_start()
            if route.startswith("/api/scan/") and route.endswith("/cancel"):
                scan_id = route.removeprefix("/api/scan/").removesuffix("/cancel").strip("/")
                job = SCANS.get(scan_id)
                if not job:
                    return self._error(HTTPStatus.NOT_FOUND, "扫描任务不存在")
                job.cancel.set()
                return self._json({"ok": True})
            if route == "/api/transcode":
                return self._transcode_start()
            if route.startswith("/api/transcode/") and route.endswith("/cancel"):
                job_id = route.removeprefix("/api/transcode/").removesuffix("/cancel").strip("/")
                job = TRANSCODES.get(job_id)
                if not job:
                    return self._error(HTTPStatus.NOT_FOUND, "转换任务不存在")
                job.cancel.set()
                process = job.process
                if process and process.poll() is None:
                    process.kill()
                return self._json({"ok": True})
            if route == "/api/reveal":
                return self._reveal()
            if route == "/api/open":
                return self._open_external()
            if route == "/api/cache/clear":
                removed = THUMBS.clear()
                audit_event("cache_clear", removed=removed)
                return self._json({"ok": True, "removed": removed, **cache_stats()})
            if route == "/api/preferences":
                return self._json({"ok": True})
            if route == "/api/lan/start":
                try:
                    return self._json(start_lan_server())
                except Exception as exc:
                    return self._error(HTTPStatus.INTERNAL_SERVER_ERROR, f"无法启动局域网访问：{exc}")
            if route == "/api/lan/login":
                return self._lan_login()
            if route == "/api/lan/control/login":
                return self._lan_control_login()
            if route == "/api/lan/control/logout":
                return self._lan_control_logout()
            if route == "/api/lan/control-password":
                body = self._read_json()
                try:
                    set_lan_control_password(str(body.get("password") or ""))
                except ValueError as exc:
                    return self._error(HTTPStatus.BAD_REQUEST, str(exc))
                return self._json({"ok": True, "set": True})
            if route == "/api/sync":
                body = self._read_json()
                enabled = set_sync_enabled(body.get("enabled", True) is not False)
                return self._json({"ok": True, "enabled": enabled})
            if route == "/api/window/appearance":
                if getattr(self.server, "is_lan", False):
                    return self._error(HTTPStatus.FORBIDDEN, "只允许本机桌面窗口调整")
                body = self._read_json()
                backdrop = str(body.get("backdrop") or "acrylic").lower()
                try:
                    opacity = max(0.5, min(1.0, float(body.get("opacity") or 100) / 100.0))
                except (TypeError, ValueError):
                    opacity = 1.0
                try:
                    blur = max(0, min(60, int(float(body.get("blur") or 0))))
                except (TypeError, ValueError):
                    blur = 0
                update_desktop_settings(
                    {"backdrop": backdrop, "opacity": int(round(opacity * 100)), "blur": blur}
                )
                callback = NATIVE_WINDOW_CONTROL.get("apply_appearance")
                if not callback:
                    return self._json({
                        "ok": True,
                        "native": False,
                        "backdrop": backdrop,
                        "opacity": int(round(opacity * 100)),
                    })
                try:
                    result = callback(backdrop, opacity, blur)
                    return self._json(result or {"ok": True})
                except Exception as exc:
                    return self._error(HTTPStatus.INTERNAL_SERVER_ERROR, str(exc))
            if route == "/api/window/move":
                if getattr(self.server, "is_lan", False):
                    return self._error(HTTPStatus.FORBIDDEN, "只允许本机桌面窗口调整")
                body = self._read_json()
                callback = NATIVE_WINDOW_CONTROL.get("move_window")
                if not callback:
                    return self._json({"ok": True, "native": False})
                try:
                    x = int(body.get("x"))
                    y = int(body.get("y"))
                except (TypeError, ValueError):
                    return self._error(HTTPStatus.BAD_REQUEST, "窗口坐标无效")
                try:
                    callback(x, y)
                    return self._json({"ok": True, "x": x, "y": y})
                except Exception as exc:
                    return self._error(HTTPStatus.INTERNAL_SERVER_ERROR, str(exc))
            if route == "/api/lan/sessions/revoke":
                self._read_json()
                with LAN_SESSIONS_LOCK:
                    count = len(LAN_SESSIONS)
                    LAN_SESSIONS.clear()
                audit_event("lan_sessions_revoked", count=count)
                return self._json({"ok": True, "revoked": count, "sessions": 0})
            if route == "/api/delete":
                return self._delete_media()
            if route == "/api/move":
                return self._move_media()
            if route == "/api/upload":
                return self._upload(query)
            if route == "/api/lan/password":
                body = self._read_json()
                try:
                    set_lan_password(str(body.get("password") or ""))
                except ValueError as exc:
                    return self._error(HTTPStatus.BAD_REQUEST, str(exc))
                return self._json({"ok": True, "set": True})
            if route == "/api/lan/stop":
                return self._json(stop_lan_server())
            if route == "/api/lan/hotspot":
                try:
                    open_hotspot_settings()
                    return self._json({"ok": True})
                except Exception as exc:
                    return self._error(HTTPStatus.INTERNAL_SERVER_ERROR, str(exc))
            if route == "/api/lan/firewall":
                try:
                    open_firewall_helper()
                    return self._json({"ok": True})
                except Exception as exc:
                    return self._error(HTTPStatus.INTERNAL_SERVER_ERROR, str(exc))
            return self._error(HTTPStatus.NOT_FOUND, "接口不存在")
        except BrokenPipeError:
            return
        except Exception as exc:
            self.log_error("POST %s failed: %s", self.path, exc)
            try:
                self._error(HTTPStatus.INTERNAL_SERVER_ERROR, f"服务器错误：{exc}")
            except Exception:
                pass

    # ----- static & shared files -------------------------------------------
    def _static_file(self, rel: str, content_type: str | None = None) -> None:
        rel = urllib.parse.unquote(rel)
        candidate = (STATIC_DIR / rel).resolve()
        try:
            candidate.relative_to(STATIC_DIR.resolve())
        except ValueError:
            return self._error(HTTPStatus.FORBIDDEN, "路径不合法")
        if not candidate.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "静态文件不存在")
        data = candidate.read_bytes()
        mime = content_type or mimetypes.guess_type(str(candidate))[0] or "application/octet-stream"
        cache = "no-cache" if candidate.suffix.lower() in (".html", ".js", ".css") else "public, max-age=86400"
        self._send(HTTPStatus.OK, data, mime, {"Cache-Control": cache})

    def _serve_file(self, path: Path, content_type: str | None = None, cache: str = "private, max-age=0, must-revalidate", download_name: str | None = None) -> None:
        if not path.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "文件不存在")
        file_size = path.stat().st_size
        mime = content_type or mimetypes.guess_type(str(path))[0] or "application/octet-stream"
        start = 0
        end = file_size - 1
        status = HTTPStatus.OK
        range_header = self.headers.get("Range")
        if range_header:
            match = re.match(r"bytes=(\d*)-(\d*)$", range_header.strip())
            if not match:
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            start_text, end_text = match.groups()
            if start_text == "":
                try:
                    suffix_length = max(0, int(end_text or "0"))
                except ValueError:
                    suffix_length = 0
                start = max(0, file_size - suffix_length)
                end = file_size - 1
            else:
                try:
                    start = max(0, int(start_text))
                    requested_end = int(end_text) if end_text else file_size - 1
                    if requested_end < start:
                        self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                        self.send_header("Content-Range", f"bytes */{file_size}")
                        self.send_header("Content-Length", "0")
                        self.end_headers()
                        return
                    end = min(requested_end, file_size - 1)
                except ValueError:
                    start, end = 0, file_size - 1
            if start >= file_size or start > end:
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            end = min(end, file_size - 1)
            status = HTTPStatus.PARTIAL_CONTENT
        length = end - start + 1
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(length))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", cache)
        for key, value in SECURITY_HEADERS.items():
            self.send_header(key, value)
        if download_name:
            quoted = urllib.parse.quote(download_name)
            self.send_header(
                "Content-Disposition",
                f"attachment; filename*=UTF-8''{quoted}",
            )
        self.send_header("Last-Modified", self.date_time_string(path.stat().st_mtime))
        if status == HTTPStatus.PARTIAL_CONTENT:
            self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
        self.end_headers()
        if self.command == "HEAD":
            return
        try:
            with path.open("rb") as handle:
                handle.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = handle.read(min(1024 * 1024, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            return

    # ----- APIs -------------------------------------------------------------
    def _health(self) -> None:
        self._json({
            "ok": True,
            "name": APP_NAME,
            "version": APP_VERSION,
            "ffmpeg": bool(FFMPEG),
            "pillow": Image is not None,
            "opencv": cv2 is not None,
            "heif": HEIF_SUPPORT,
            "imageFormats": sorted(IMAGE_EXTS),
            "videoFormats": sorted(VIDEO_EXTS),
            "desktopReady": bool(getattr(sys, "frozen", False)),
        })

    def _shortcuts(self) -> None:
        home = Path.home()
        candidates = [
            ("图片", home / "Pictures"),
            ("视频", home / "Videos"),
            ("下载", home / "Downloads"),
            ("桌面", home / "Desktop"),
        ]
        items = []
        seen = set()
        for label, path in candidates:
            key = os.path.normcase(str(path))
            if key in seen or not path.is_dir():
                continue
            seen.add(key)
            items.append({"label": label, "path": str(path)})
        self._json({"shortcuts": items, "ffmpeg": bool(FFMPEG)})

    def _browse(self, query: dict[str, list[str]]) -> None:
        """A self-contained folder browser so no native dialog is required."""
        if getattr(self.server, "is_lan", False) and not self._control_authorized():
            return self._error(HTTPStatus.FORBIDDEN, "需要先进入远程控制模式才能浏览电脑目录")
        home = Path.home()
        quick = []
        for label, candidate in [
            ("主目录", home), ("图片", home / "Pictures"), ("视频", home / "Videos"),
            ("下载", home / "Downloads"), ("桌面", home / "Desktop"),
        ]:
            if candidate.is_dir():
                quick.append({"name": label, "label": label, "path": str(candidate), "kind": "quick"})
        raw = (query.get("path") or [""])[0].strip().strip('"')
        if not raw:
            entries = []
            if os.name == "nt":
                for letter in "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
                    drive = Path(f"{letter}:\\")
                    try:
                        if drive.exists():
                            entries.append({"name": f"{letter}:", "path": str(drive), "kind": "drive"})
                    except OSError:
                        continue
            seen = {os.path.normcase(e["path"]) for e in entries}
            for item in quick:
                if os.path.normcase(item["path"]) not in seen:
                    entries.append(item)
            return self._json({
                "path": None, "parent": None, "entries": entries,
                "shortcuts": quick, "isRoot": True,
            })
        path = Path(os.path.expandvars(os.path.expanduser(raw)))
        if path.is_file():
            path = path.parent
        if not path.is_dir():
            return self._error(HTTPStatus.NOT_FOUND, "目录不存在或无法访问")
        entries = []
        error = ""
        try:
            with os.scandir(path) as iterator:
                for entry in iterator:
                    try:
                        if not entry.is_dir(follow_symlinks=False):
                            continue
                        name = entry.name
                        if name.startswith(".") or name.lower() in IGNORED_DIRS:
                            continue
                        entries.append({"name": name, "path": entry.path, "kind": "folder"})
                    except OSError:
                        continue
        except OSError as exc:
            error = exc.strerror or str(exc)
        entries.sort(key=lambda item: item["name"].casefold())
        parent = path.parent if path.parent != path else None
        self._json({
            "path": str(path),
            "parent": str(parent) if parent else None,
            "entries": entries,
            "shortcuts": quick,
            "isRoot": False,
            "error": error,
        })

    def _initial(self) -> None:
        home = Path.home()
        quick = [p for p in (home / "Pictures", home / "Videos", home / "Downloads") if p.is_dir()]
        sample_count = len([p for p in SAMPLES_DIR.iterdir() if p.is_file()]) if SAMPLES_DIR.exists() else 0
        is_lan = bool(getattr(self.server, "is_lan", False))
        self._json({
            "name": APP_NAME,
            "version": APP_VERSION,
            "home": str(home),
            "suggestedRoot": str(quick[0]) if quick else str(home),
            "samples": str(SAMPLES_DIR) if sample_count else None,
            "sampleCount": sample_count,
            "ffmpeg": bool(FFMPEG),
            "lan": is_lan,
            "lastRoot": LAST_SCAN_ROOT,
            "library": library_state(),
            "readOnly": is_lan,
        })

    def _scan_start(self) -> None:
        body = self._read_json()
        raw = str(body.get("path") or "").strip().strip('"')
        if not raw:
            return self._error(HTTPStatus.BAD_REQUEST, "请提供要扫描的文件夹路径")
        path = Path(os.path.expandvars(os.path.expanduser(raw)))
        if not path.exists():
            return self._error(HTTPStatus.NOT_FOUND, "文件夹不存在")
        if path.is_file():
            path = path.parent
        if path.is_dir():
            if (
                getattr(self.server, "is_lan", False)
                and not path_is_allowed(path)
                and not self._control_authorized()
            ):
                return self._error(HTTPStatus.FORBIDDEN, "需要先进入远程控制模式才能切换目录")
        if not path.is_dir():
            return self._error(HTTPStatus.BAD_REQUEST, "该路径不是文件夹")
        recursive = body.get("recursive", True) is not False
        global LAST_SCAN_ROOT
        LAST_SCAN_ROOT = str(path)
        allow_root(path)
        source = "remote" if getattr(self.server, "is_lan", False) else "pc"
        version = publish_library_root(str(path), source)
        audit_event("scan", source=source, root=str(path))
        job = SCANS.start(path, recursive)
        self._json({
            "scanId": job.scan_id,
            "root": job.root,
            "recursive": job.recursive,
            "libraryVersion": version,
            "source": source,
        })

    def _scan_get(self, route: str, query: dict[str, list[str]]) -> None:
        scan_id = route.removeprefix("/api/scan/").split("/")[0]
        job = SCANS.get(scan_id)
        if not job:
            return self._error(HTTPStatus.NOT_FOUND, "扫描任务不存在或已过期")
        since = safe_int((query.get("since") or ["0"])[0], 0, 0, 1_000_000)
        self._json(job.snapshot(since))

    def _serve_lan_ca(self) -> None:
        path = TLS_DIR / "lan-ca-cert.pem"
        if not path.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "根证书还没有生成，请先开启局域网共享")
        self._send(
            HTTPStatus.OK,
            path.read_bytes(),
            "application/x-x509-ca-cert",
            {
                "Cache-Control": "no-store",
                "Content-Disposition": "attachment; filename=LumiShelf-Root-CA.crt",
            },
        )

    def _serve_sample(self, route: str) -> None:
        rel = urllib.parse.unquote(route.removeprefix("/samples/"))
        if not rel or ".." in Path(rel).parts:
            return self._error(HTTPStatus.NOT_FOUND, "图片不存在")
        candidate = (SAMPLES_DIR / rel).resolve()
        try:
            if os.path.commonpath((str(candidate), str(SAMPLES_DIR.resolve()))) != str(SAMPLES_DIR.resolve()):
                return self._error(HTTPStatus.FORBIDDEN, "非法路径")
        except (ValueError, OSError):
            return self._error(HTTPStatus.FORBIDDEN, "非法路径")
        info = classify(candidate)
        if not candidate.is_file() or not info or info[0] != "image":
            return self._error(HTTPStatus.NOT_FOUND, "图片不存在")
        self._serve_file(candidate, MIME_OVERRIDES.get(candidate.suffix.lower()), "public, max-age=86400")

    def _backgrounds(self) -> None:
        items = []
        if SAMPLES_DIR.is_dir():
            for candidate in sorted(SAMPLES_DIR.rglob("*")):
                if not candidate.is_file() or candidate.suffix.lower().lstrip(".") not in BROWSER_IMAGE_EXTS:
                    continue
                rel = candidate.relative_to(SAMPLES_DIR).as_posix()
                items.append({
                    "name": candidate.name,
                    "label": candidate.stem,
                    "url": "/samples/" + urllib.parse.quote(rel, safe="/"),
                })
                if len(items) >= 40:
                    break
        self._json({"items": items})

    def _audio_info(self, query: dict[str, list[str]]) -> None:
        raw = (query.get("path") or [""])[0]
        if not raw:
            return self._error(HTTPStatus.BAD_REQUEST, "缺少 path 参数")
        path = Path(raw)
        if not path.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "文件不存在")
        if not path_is_allowed(path):
            return self._error(HTTPStatus.FORBIDDEN, "该文件不在当前已打开的媒体目录内")
        if not classify(path) or classify(path)[0] != "audio":  # type: ignore[index]
            return self._error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "不是音频文件")
        result: dict[str, Any] = {"title": path.stem, "artist": "", "album": "", "duration": 0, "cover": None}
        if mutagen is None:
            return self._json(result)
        try:
            raw_audio = mutagen.File(str(path))
            audio = mutagen.File(str(path), easy=True) or raw_audio
            if audio is None:
                return self._json(result)
            info = getattr(audio, "info", None) or getattr(raw_audio, "info", None)
            if info is not None and getattr(info, "length", None):
                result["duration"] = round(float(info.length), 3)
            tags = getattr(audio, "tags", None) or {}
            for key in ("title", "artist", "album"):
                try:
                    value = tags.get(key)
                    if isinstance(value, list):
                        value = value[0] if value else ""
                    if value:
                        result[key] = str(value)
                except Exception:
                    pass
            cover = None
            mime = "image/jpeg"
            cover_audio = raw_audio or audio
            pictures = getattr(cover_audio, "pictures", None)
            if pictures:
                cover = pictures[0].data
                mime = pictures[0].mime or mime
            raw_tags = getattr(cover_audio, "tags", None)
            if cover is None and raw_tags is not None:
                apic = []
                try:
                    apic = raw_tags.getall("APIC") if hasattr(raw_tags, "getall") else []
                except Exception:
                    apic = []
                if apic:
                    cover = apic[0].data
                    mime = apic[0].mime or mime
                else:
                    try:
                        covr = raw_tags.get("covr")
                        if covr:
                            cover = bytes(covr[0])
                    except Exception:
                        cover = None
            if cover and len(cover) <= 1_500_000:
                result["cover"] = f"data:{mime};base64," + base64.b64encode(cover).decode("ascii")
        except Exception:
            pass
        self._json(result)

    def _thumbnail(self, query: dict[str, list[str]]) -> None:
        raw = (query.get("path") or [""])[0]
        if not raw:
            return self._error(HTTPStatus.BAD_REQUEST, "缺少 path 参数")
        path = Path(raw)
        if not path.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "文件不存在")
        if not path_is_allowed(path):
            return self._error(HTTPStatus.FORBIDDEN, "该文件不在当前已打开的媒体目录内")
        kind_info = classify(path)
        if not kind_info:
            return self._error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "不支持的媒体类型")
        width = safe_int((query.get("w") or ["560"])[0], 560, 96, 1280)
        height = safe_int((query.get("h") or ["420"])[0], 420, 72, 960)
        stat = path.stat()
        ext = path.suffix.lower().lstrip(".")
        if ext in ("svg", "svgz"):
            data = path.read_bytes()
            return self._send(HTTPStatus.OK, data, MIME_OVERRIDES.get("." + ext, "image/svg+xml"),
                              {"Cache-Control": "private, max-age=3600"})
        etag = f'"{path_key(path, stat.st_mtime_ns, stat.st_size)[:20]}-{width}x{height}"'
        if self.headers.get("If-None-Match") == etag:
            self.send_response(HTTPStatus.NOT_MODIFIED)
            self.send_header("ETag", etag)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        try:
            data, mime = THUMBS.get(path, stat.st_mtime_ns, stat.st_size, width, height)
        except Exception as exc:
            return self._error(HTTPStatus.UNPROCESSABLE_ENTITY, f"无法生成缩略图：{exc}")
        maybe_prune_cache()
        self._send(HTTPStatus.OK, data, mime, {
            "Cache-Control": "public, max-age=31536000, immutable",
            "ETag": etag,
        })

    def _animated_thumbnail(self, query: dict[str, list[str]]) -> None:
        raw = (query.get("path") or [""])[0]
        if not raw:
            return self._error(HTTPStatus.BAD_REQUEST, "缺少 path 参数")
        path = Path(raw)
        if not path.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "文件不存在")
        if not path_is_allowed(path):
            return self._error(HTTPStatus.FORBIDDEN, "该文件不在当前已打开的媒体目录内")
        kind_info = classify(path)
        if not kind_info or kind_info[0] != "image":
            return self._error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "不是图片文件")
        width = safe_int((query.get("w") or ["480"])[0], 480, 96, 960)
        height = safe_int((query.get("h") or ["360"])[0], 360, 72, 720)
        stat = path.stat()
        etag = f'"anim-{path_key(path, stat.st_mtime_ns, stat.st_size)[:20]}-{width}x{height}"'
        if self.headers.get("If-None-Match") == etag:
            self.send_response(HTTPStatus.NOT_MODIFIED)
            self.send_header("ETag", etag)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        try:
            data, mime = THUMBS.get_animated(path, stat.st_mtime_ns, stat.st_size, width, height)
        except Exception as exc:
            return self._error(HTTPStatus.UNPROCESSABLE_ENTITY, f"无法生成动图缩略图：{exc}")
        maybe_prune_cache()
        self._send(HTTPStatus.OK, data, mime, {
            "Cache-Control": "public, max-age=31536000, immutable",
            "ETag": etag,
        })

    def _image_preview(self, query: dict[str, list[str]]) -> None:
        raw = (query.get("path") or [""])[0]
        if not raw:
            return self._error(HTTPStatus.BAD_REQUEST, "缺少 path 参数")
        path = Path(raw)
        if not path.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "文件不存在")
        if not path_is_allowed(path):
            return self._error(HTTPStatus.FORBIDDEN, "该文件不在当前已打开的媒体目录内")
        kind_info = classify(path)
        if not kind_info or kind_info[0] != "image":
            return self._error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "不是图片文件")
        stat = path.stat()
        max_dim = safe_int((query.get("max") or ["4096"])[0], 4096, 512, 8192)
        etag = f'"preview-{path_key(path, stat.st_mtime_ns, stat.st_size)[:20]}-{max_dim}"'
        if self.headers.get("If-None-Match") == etag:
            self.send_response(HTTPStatus.NOT_MODIFIED)
            self.send_header("ETag", etag)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        try:
            data, mime = THUMBS.get_preview(path, stat.st_mtime_ns, stat.st_size, max_dim)
        except Exception as exc:
            return self._error(HTTPStatus.UNPROCESSABLE_ENTITY, f"无法生成图片预览：{exc}")
        maybe_prune_cache()
        self._send(HTTPStatus.OK, data, mime, {
            "Cache-Control": "public, max-age=31536000, immutable",
            "ETag": etag,
        })

    def _hevc_stream(self, query: dict[str, list[str]]) -> None:
        raw = (query.get("path") or [""])[0]
        if not raw:
            return self._error(HTTPStatus.BAD_REQUEST, "缺少 path 参数")
        path = Path(raw)
        if not path.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "文件不存在")
        if not path_is_allowed(path):
            return self._error(HTTPStatus.FORBIDDEN, "该文件不在当前已打开的媒体目录内")
        info = probe_video_compat(path)
        if info.get("videoCodec") not in ("hevc", "h265"):
            return self._error(HTTPStatus.BAD_REQUEST, "只有 HEVC 视频需要浏览器解码")
        try:
            output = hevc_fragmented_mp4(path)
        except Exception as exc:
            return self._error(HTTPStatus.INTERNAL_SERVER_ERROR, str(exc))
        self._serve_file(output, "video/mp4", cache="private, max-age=3600")

    def _video_info(self, query: dict[str, list[str]]) -> None:
        raw = (query.get("path") or [""])[0]
        if not raw:
            return self._error(HTTPStatus.BAD_REQUEST, "缺少 path 参数")
        path = Path(raw)
        if not path.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "文件不存在")
        info = classify(path)
        if not info or info[0] != "video":
            return self._error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "不是视频文件")
        if not path_is_allowed(path):
            return self._error(HTTPStatus.FORBIDDEN, "该文件不在当前已打开的媒体目录内")
        payload = probe_video_compat(path)
        payload["ok"] = True
        return self._json(payload)

    def _media(self, query: dict[str, list[str]]) -> None:
        raw = (query.get("path") or [""])[0]
        if not raw:
            return self._error(HTTPStatus.BAD_REQUEST, "缺少 path 参数")
        path = Path(raw)
        if not path.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "文件不存在")
        if not path_is_allowed(path):
            return self._error(HTTPStatus.FORBIDDEN, "该文件不在当前已打开的媒体目录内")
        if not classify(path):
            return self._error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "不支持的媒体类型")
        self._serve_file(
            path,
            MIME_OVERRIDES.get(path.suffix.lower()),
            cache="private, max-age=0, must-revalidate",
        )

    def _download(self, query: dict[str, list[str]]) -> None:
        raw = (query.get("path") or [""])[0]
        if not raw:
            return self._error(HTTPStatus.BAD_REQUEST, "缺少 path 参数")
        path = Path(raw)
        if not path.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "文件不存在")
        if not path_is_allowed(path):
            return self._error(HTTPStatus.FORBIDDEN, "该文件不在当前已打开的媒体目录内")
        if not classify(path):
            return self._error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "不支持的媒体类型")
        self._serve_file(
            path,
            MIME_OVERRIDES.get(path.suffix.lower()),
            cache="private, max-age=0, must-revalidate",
            download_name=path.name,
        )

    def _upload(self, query: dict[str, list[str]]) -> None:
        if getattr(self.server, "is_lan", False) and not self._control_authorized():
            return self._error(HTTPStatus.FORBIDDEN, "需要先进入远程控制模式")
        if not LAST_SCAN_ROOT:
            return self._error(HTTPStatus.BAD_REQUEST, "电脑端还没有打开媒体目录")
        root = Path(LAST_SCAN_ROOT)
        if not root.is_dir() or not path_is_allowed(root):
            return self._error(HTTPStatus.FORBIDDEN, "当前媒体目录不可写")
        raw_name = urllib.parse.unquote((query.get("name") or [""])[0])
        name = Path(raw_name.replace("\\", "/")).name.strip()
        name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name)
        if not name or name in (".", ".."):
            return self._error(HTTPStatus.BAD_REQUEST, "文件名无效")
        if not classify(Path(name)):
            return self._error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "只允许上传图片、视频或音频")
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0:
            return self._error(HTTPStatus.LENGTH_REQUIRED, "缺少上传长度")
        if length > MAX_UPLOAD_BYTES:
            return self._error(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "单个文件不能超过 2 GB")
        inbox = root / "LumiShelf 收件箱"
        try:
            inbox.mkdir(parents=True, exist_ok=True)
            free = shutil.disk_usage(inbox).free
        except OSError as exc:
            return self._error(HTTPStatus.CONFLICT, f"收件箱不可用：{exc}")
        if free < length + 64 * 1024 * 1024:
            return self._error(HTTPStatus.INSUFFICIENT_STORAGE, "电脑磁盘空间不足")
        stem, suffix = Path(name).stem, Path(name).suffix
        target = inbox / name
        counter = 1
        while target.exists():
            target = inbox / f"{stem} ({counter}){suffix}"
            counter += 1
        temp = target.with_suffix(target.suffix + ".part")
        remaining = length
        try:
            self.connection.settimeout(300)
            with temp.open("wb") as handle:
                while remaining > 0:
                    chunk = self.rfile.read(min(1024 * 1024, remaining))
                    if not chunk:
                        raise OSError("上传连接提前断开")
                    handle.write(chunk)
                    remaining -= len(chunk)
            os.replace(temp, target)
            try:
                os.chmod(target, 0o644)
            except OSError:
                pass
        except Exception as exc:
            try:
                if temp.exists():
                    temp.unlink()
            except OSError:
                pass
            return self._error(HTTPStatus.CONFLICT, f"上传失败：{exc}")
        audit_event(
            "upload",
            ip=self.client_address[0] if self.client_address else None,
            name=target.name,
            size=length,
        )
        return self._json({"ok": True, "name": target.name, "size": length, "path": str(target)})

    def _move_media(self) -> None:
        if getattr(self.server, "is_lan", False) and not self._control_authorized():
            return self._error(HTTPStatus.FORBIDDEN, "需要先进入远程控制模式")
        body = self._read_json()
        paths = body.get("paths")
        if not isinstance(paths, list):
            paths = [body.get("path")]
        paths = [Path(str(value)) for value in paths if str(value or "").strip()]
        destination_raw = str(body.get("destination") or "").strip().strip('"')
        if not paths or not destination_raw:
            return self._error(HTTPStatus.BAD_REQUEST, "缺少文件或目标文件夹")
        destination = Path(os.path.expandvars(os.path.expanduser(destination_raw)))
        try:
            destination.mkdir(parents=True, exist_ok=True)
        except OSError as exc:
            return self._error(HTTPStatus.BAD_REQUEST, f"无法创建目标文件夹：{exc}")
        if not destination.is_dir():
            return self._error(HTTPStatus.BAD_REQUEST, "目标不是文件夹")
        moved: list[dict[str, str]] = []
        errors: list[str] = []
        for source in paths:
            if not source.is_file() or not path_is_allowed(source) or not classify(source):
                errors.append(f"{source.name}: 文件不存在或不在已打开目录内")
                continue
            if os.path.normcase(str(source.parent)) == os.path.normcase(str(destination)):
                errors.append(f"{source.name}: 已在目标文件夹中")
                continue
            target = _unique_destination(destination, source.name)
            try:
                shutil.move(str(source), str(target))
                moved.append({"from": str(source), "to": str(target), "name": target.name})
            except OSError as exc:
                errors.append(f"{source.name}: {exc}")
        if moved:
            allow_root(destination)
            audit_event("move", count=len(moved), destination=str(destination))
        self._json({"ok": bool(moved), "moved": moved, "errors": errors, "destination": str(destination)})

    def _delete_media(self) -> None:
        if getattr(self.server, "is_lan", False) and not self._control_authorized():
            return self._error(HTTPStatus.FORBIDDEN, "需要先进入远程控制模式")
        body = self._read_json()
        path = Path(str(body.get("path") or ""))
        if not path.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "文件不存在")
        if not path_is_allowed(path):
            return self._error(HTTPStatus.FORBIDDEN, "该文件不在当前已打开的媒体目录内")
        if not classify(path):
            return self._error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "不支持删除该文件类型")
        if send2trash is None:
            return self._error(HTTPStatus.NOT_IMPLEMENTED, "当前版本缺少回收站组件，无法安全删除")
        try:
            send2trash(str(path))
        except Exception as exc:
            if _is_permission_error(exc):
                return self._error(
                    HTTPStatus.FORBIDDEN,
                    "删除失败：当前程序没有该文件的删除权限；请以管理员身份启动，或检查文件是否被占用。",
                )
            return self._error(HTTPStatus.CONFLICT, f"删除失败：{exc}")
        audit_event(
            "delete",
            ip=self.client_address[0] if self.client_address else None,
            path=str(path),
        )
        return self._json({"ok": True, "path": str(path), "name": path.name})

    def _transcode_stream(self, query: dict[str, list[str]]) -> None:
        raw = (query.get("path") or [""])[0]
        if not raw:
            return self._error(HTTPStatus.BAD_REQUEST, "缺少 path 参数")
        path = Path(raw)
        if not path.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "文件不存在")
        if not path_is_allowed(path):
            return self._error(HTTPStatus.FORBIDDEN, "该文件不在当前已打开的媒体目录内")
        if not FFMPEG:
            return self._error(HTTPStatus.SERVICE_UNAVAILABLE, "未找到 ffmpeg")
        cmd = [
            FFMPEG, "-hide_banner", "-loglevel", "error",
            "-analyzeduration", "100M", "-probesize", "100M",
            "-fflags", "+genpts", "-err_detect", "ignore_err", "-ignore_unknown",
            "-i", str(path),
            "-map", "0:V:0?", "-map", "0:a:0?",
            "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
            "-profile:v", "baseline", "-level", "4.0", "-tag:v", "avc1",
            "-x264-params", "keyint=48:min-keyint=48:scenecut=0",
            "-g", "48", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-ac", "2",
            "-avoid_negative_ts", "make_zero",
            "-max_muxing_queue_size", "1024",
            "-movflags", "frag_keyframe+empty_moov+default_base_moof",
            "-flush_packets", "1", "-f", "mp4", "pipe:1",
        ]
        creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        process = None
        try:
            process = subprocess.Popen(
                cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                creationflags=creationflags,
            )
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "video/mp4")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Transfer-Encoding", "chunked")
            for key, value in SECURITY_HEADERS.items():
                self.send_header(key, value)
            self.end_headers()
            self.close_connection = True
            assert process.stdout is not None
            while True:
                chunk = process.stdout.read(65536)
                if not chunk:
                    break
                self.wfile.write(f"{len(chunk):X}\r\n".encode("ascii"))
                self.wfile.write(chunk)
                self.wfile.write(b"\r\n")
                self.wfile.flush()
            self.wfile.write(b"0\r\n\r\n")
            self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            if process is not None and process.poll() is None:
                process.kill()

    def _transcode_start(self) -> None:
        body = self._read_json()
        path = Path(str(body.get("path") or ""))
        if not path.is_file() or not classify(path):
            return self._error(HTTPStatus.BAD_REQUEST, "不是可读取的媒体文件")
        if not path_is_allowed(path):
            return self._error(HTTPStatus.FORBIDDEN, "该文件不在当前已打开的媒体目录内")
        if classify(path)[0] != "video":  # type: ignore[index]
            return self._error(HTTPStatus.BAD_REQUEST, "只有视频需要转换")
        job = TRANSCODES.start(path)
        self._json(job.payload())

    def _transcoded(self, route: str) -> None:
        job_id = route.removeprefix("/api/transcoded/").split("/")[0].split(".")[0]
        job = TRANSCODES.get(job_id)
        if not job:
            return self._error(HTTPStatus.NOT_FOUND, "转换文件不存在")
        if job.status != "ready" or not job.output.is_file():
            return self._error(HTTPStatus.CONFLICT, "视频尚未转换完成")
        self._serve_file(job.output, "video/mp4", cache="private, max-age=3600")

    def _reveal(self) -> None:
        body = self._read_json()
        path = Path(str(body.get("path") or ""))
        if not path.exists():
            return self._error(HTTPStatus.NOT_FOUND, "文件不存在")
        if not path_is_allowed(path):
            return self._error(HTTPStatus.FORBIDDEN, "该文件不在当前已打开的媒体目录内")
        try:
            if os.name == "nt":
                folder = str(path.parent)
                if not open_folder_in_explorer(folder):
                    # First retry with the ordinary shell.
                    result = ctypes.windll.shell32.ShellExecuteW(
                        None, "open", folder, None, None, 1
                    )
                    if int(result) <= 32:
                        # Restricted folder/drive: request elevation only for
                        # this one Explorer launch. Do not run the whole app as
                        # administrator permanently.
                        result = ctypes.windll.shell32.ShellExecuteW(
                            None, "runas", "explorer.exe", f'"{folder}"', None, 1
                        )
                    if int(result) <= 32:
                        os.startfile(folder)  # type: ignore[attr-defined]
            elif sys.platform == "darwin":
                subprocess.Popen(["open", "-R", str(path)])
            else:
                subprocess.Popen(["xdg-open", str(path.parent)])
            self._json({"ok": True})
        except Exception as exc:
            self._error(HTTPStatus.INTERNAL_SERVER_ERROR, f"无法打开资源管理器：{exc}")

    def _open_external(self) -> None:
        body = self._read_json()
        path = Path(str(body.get("path") or ""))
        if not path.is_file():
            return self._error(HTTPStatus.NOT_FOUND, "文件不存在")
        if not path_is_allowed(path):
            return self._error(HTTPStatus.FORBIDDEN, "该文件不在当前已打开的媒体目录内")
        if not classify(path):
            return self._error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "只允许用系统程序打开媒体文件")
        try:
            if os.name == "nt":
                os.startfile(str(path))  # type: ignore[attr-defined]
            elif sys.platform == "darwin":
                subprocess.Popen(["open", str(path)])
            else:
                subprocess.Popen(["xdg-open", str(path)])
            self._json({"ok": True})
        except Exception as exc:
            self._error(HTTPStatus.INTERNAL_SERVER_ERROR, f"无法用外部程序打开：{exc}")


class LumiServer(ThreadingHTTPServer):
    daemon_threads = True
    is_lan = False
    require_lan_key = False
    require_password = False
    # On Windows SO_REUSEADDR lets a second process bind the same port,
    # silently splitting requests between two servers. Keep this exclusive.
    allow_reuse_address = False
    request_queue_size = 64

    def __init__(self, *args, **kwargs):
        self._slots = threading.BoundedSemaphore(32)
        super().__init__(*args, **kwargs)

    def process_request(self, request, client_address):
        if not self._slots.acquire(blocking=False):
            try:
                request.close()
            except OSError:
                pass
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self._slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self._slots.release()

    def handle_error(self, request, client_address):
        exc = sys.exc_info()[1]
        if isinstance(exc, (ssl.SSLError, ConnectionResetError, BrokenPipeError, TimeoutError)):
            return
        super().handle_error(request, client_address)


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def pick_port(host: str, preferred: int) -> int:
    import socket
    for port in range(preferred, preferred + 40):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            try:
                sock.bind((host, port))
                return port
            except OSError:
                continue
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind((host, 0))
        return int(sock.getsockname()[1])


def main() -> None:
    global LAN_KEY
    parser = argparse.ArgumentParser(description=f"{APP_NAME} — 本地图片与视频浏览器")
    parser.add_argument("--host", default="127.0.0.1", help="监听地址（默认仅本机）")
    parser.add_argument("--port", type=int, default=8899, help="端口（默认 8899）")
    parser.add_argument("--no-browser", action="store_true", help="不自动打开浏览器")
    args = parser.parse_args()
    if args.host not in ("127.0.0.1", "localhost"):
        LAN_KEY = secrets.token_urlsafe(16)

    if Image is None or cv2 is None:
        missing = []
        if Image is None:
            missing.append("Pillow")
        if cv2 is None:
            missing.append("opencv-python")
        print("缺少依赖：" + ", ".join(missing))
        print("请运行：python -m pip install Pillow opencv-python")
        raise SystemExit(1)

    port = pick_port(args.host, args.port)
    server = LumiServer((args.host, port), MediaHandler)
    if LAN_KEY:
        server.require_lan_key = True
    url = f"http://{args.host}:{port}/"
    browse_host = "127.0.0.1" if args.host == "0.0.0.0" else args.host
    page_url = f"http://{browse_host}:{port}/" + (f"?key={LAN_KEY}" if LAN_KEY else "")
    print("=" * 62)
    print(f"  {APP_NAME} · 光屉  v{APP_VERSION}")
    print(f"  本机地址 : {url}")
    if LAN_KEY:
        print(f"  局域网访问密钥 : {LAN_KEY}")
        print("  局域网 URL 示例 : http://<本机IP>:{}/?key={}".format(port, LAN_KEY))
    print(f"  媒体缓存 : {CACHE_DIR}")
    print(f"  FFmpeg   : {'已就绪（支持视频兼容转换）' if FFMPEG else '未找到（仅播放浏览器原生格式）'}")
    print("  关闭窗口或按 Ctrl+C 即可退出。")
    print("=" * 62, flush=True)
    if not args.no_browser:
        threading.Timer(0.8, lambda: webbrowser.open(page_url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止。")
    finally:
        server.server_close()


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass
    main()

