#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""LumiShelf desktop entry point.

Runs the local media service and opens it in a native Windows window through
JadeUI / JadeView (Rust + Microsoft Edge WebView2).

The window uses the official minimal JadeUI path:

    app = JadeUIApp()
    app.initialize(...)
    window = Window(...)
    @app.on_ready -> window.show()
    app.run()

There is deliberately no Win32 "force show" / repeated ``Window.show()`` loop:
JadeView owns the window lifecycle, and poking the HWND from another thread is
known to break WebView2 composition (blank / transparent window). Trace logging
goes to ``<data>/desktop.log`` and the native JadeView log goes to
``<data>/jadeview-native.log`` so packaged builds can be diagnosed from files.

Used as the PyInstaller entry point; it can also be launched directly with
``python desktop.py``.
"""

from __future__ import annotations

import argparse
import ctypes
import json
import os
import secrets
import sys
import threading
import time
import traceback
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path

# The app may be launched with a broken/inherited TEMP (e.g. from a restricted
# parent shell). WebView2/JadeView and tempfile all require a writable temp dir,
# so establish a per-user temp directory before importing the backend.
try:
    _temp_base = Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local")
    _temp_dir = _temp_base / "LumiShelf" / "temp"
    _temp_dir.mkdir(parents=True, exist_ok=True)
    os.environ["TEMP"] = str(_temp_dir)
    os.environ["TMP"] = str(_temp_dir)
except Exception:
    pass

# Ask WebView2/Chromium to use the platform HEVC decoder when available.
os.environ.setdefault(
    "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
    "--enable-features=PlatformHEVCDecoderSupport",
)

import app as backend

APP_TITLE = "LumiShelf · 光屉"
APP_SIGNATURE = "com.lumishelf.desktop"
LOG_PATH = backend.DATA_ROOT / "desktop.log"
NATIVE_LOG_PATH = backend.DATA_ROOT / "jadeview-native.log"
WEBVIEW_PROFILE_DIR = backend.DATA_ROOT / "webview2"

_SINGLE_INSTANCE_MUTEX = None


# ---------------------------------------------------------------------------
# logging / errors
# ---------------------------------------------------------------------------

def write_log(message: str) -> None:
    try:
        LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
        stamp = time.strftime("%Y-%m-%d %H:%M:%S")
        with LOG_PATH.open("a", encoding="utf-8") as handle:
            handle.write(f"[{stamp}] {message}\n")
    except Exception:
        pass


def show_error(message: str) -> None:
    write_log("ERROR " + message)
    try:
        ctypes.windll.user32.MessageBoxW(0, message, "LumiShelf 启动失败", 0x10)
    except Exception:
        try:
            print(message, file=sys.stderr)
        except Exception:
            pass


def acquire_single_instance() -> bool:
    """Prevent two desktop instances from scanning and binding ports at once."""
    global _SINGLE_INSTANCE_MUTEX
    try:
        kernel32 = ctypes.windll.kernel32
        kernel32.SetLastError(0)
        handle = kernel32.CreateMutexW(None, False, "Local\\LumiShelf.Desktop.v2")
        _SINGLE_INSTANCE_MUTEX = handle
        if kernel32.GetLastError() == 183:  # ERROR_ALREADY_EXISTS
            user32 = ctypes.windll.user32
            hwnd = user32.FindWindowW(None, APP_TITLE)
            if hwnd:
                user32.ShowWindow(hwnd, 9)  # SW_RESTORE
                user32.SetForegroundWindow(hwnd)
            else:
                ctypes.windll.user32.MessageBoxW(
                    0,
                    "LumiShelf 已经在运行，请从任务栏或系统托盘切换到已打开的窗口。",
                    APP_TITLE,
                    0x40,
                )
            return False
    except Exception:
        pass
    return True


# ---------------------------------------------------------------------------
# local service
# ---------------------------------------------------------------------------

def wait_until_ready(url: str, timeout: float = 20.0) -> bool:
    base = url.split("?", 1)[0].rstrip("/")
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(base + "/api/health", timeout=1.5) as response:
                if response.status == 200:
                    return True
        except Exception:
            time.sleep(0.15)
    return False


def screen_size() -> tuple[int, int]:
    try:
        user32 = ctypes.windll.user32
        return int(user32.GetSystemMetrics(0)), int(user32.GetSystemMetrics(1))
    except Exception:
        return 1440, 900


def start_server(host: str, requested_port: int):
    port = backend.pick_port(host, requested_port)
    server = backend.LumiServer((host, port), backend.MediaHandler)
    server.daemon_threads = True
    thread = threading.Thread(
        target=server.serve_forever,
        kwargs={"poll_interval": 0.2},
        name="lumishelf-http",
        daemon=True,
    )
    thread.start()
    return server, thread, port


def selftest(server, port: int) -> int:
    """Headless smoke test used by the build pipeline."""
    url = f"http://127.0.0.1:{port}"
    if backend.LAN_KEY:
        url += f"/?key={backend.LAN_KEY}"
    ready = wait_until_ready(url, 20)
    result = {
        "ready": ready,
        "url": url,
        "frozen": bool(getattr(sys, "frozen", False)),
        "dataRoot": str(backend.DATA_ROOT),
        "ffmpeg": backend.FFMPEG,
        "heif": backend.HEIF_SUPPORT,
        "pillow": backend.Image is not None,
        "opencv": backend.cv2 is not None,
    }
    if ready:
        try:
            base = url.split("?", 1)[0].rstrip("/")
            with urllib.request.urlopen(base + "/api/health", timeout=5) as response:
                result["health"] = json.loads(response.read().decode("utf-8"))
            page_url = url if "?" in url else base + "/"
            with urllib.request.urlopen(page_url, timeout=5) as response:
                page = response.read()
                result["homepageBytes"] = len(page)
                result["homepageHasApp"] = b"LumiShelf" in page
        except Exception as exc:
            result["error"] = repr(exc)
    try:
        from cryptography import x509  # noqa: F401
        from cryptography.hazmat.primitives import hashes  # noqa: F401

        result["cryptography"] = True
    except Exception as exc:
        result["cryptography"] = False
        result["cryptographyError"] = repr(exc)
    result["nativeDll"] = (backend.VENDOR_DIR / "jadeui" / "dll").is_dir()
    report = backend.DATA_ROOT / "selftest.json"
    try:
        report.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception:
        pass
    write_log("selftest " + json.dumps(result, ensure_ascii=False))
    try:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    except Exception:
        pass
    return 0 if result.get("ready") and result.get("homepageHasApp") and result.get("ffmpeg") else 1


# ---------------------------------------------------------------------------
# native window (JadeUI / JadeView)
# ---------------------------------------------------------------------------

def windows_build_number() -> int:
    try:
        return int(sys.getwindowsversion().build)
    except Exception:
        return 0


BACKDROP_MAP = {
    # "acrylic" is the clear, zero-blur mode requested by the user.
    "acrylic": None,
    # Frosted glass uses the native Acrylic material for its blur.
    "frosted": "acrylic",
    "mica": "mica",
    "micaalt": "micaalt",
    "mica_alt": "micaalt",
    "mica-alt": "micaalt",
}


class NativeDesktop:
    """Owns the JadeUI app, the main window and native settings."""

    def __init__(self, url: str, debug: bool) -> None:
        # Imported late so a missing DLL produces a clean startup error.
        from jadeui import Backdrop, JadeUIApp, RGBA, Theme, Window

        self._Backdrop = Backdrop
        self.url = url
        self.debug = debug
        self.window = None
        self.app = JadeUIApp()
        self._stop = threading.Event()
        self._settings = backend.get_desktop_settings()

    # -- lifecycle ----------------------------------------------------------

    def _initialize(self) -> None:
        WEBVIEW_PROFILE_DIR.mkdir(parents=True, exist_ok=True)
        self.app.initialize(
            enable_dev_tools=bool(self.debug),
            log_file=str(NATIVE_LOG_PATH),
            data_directory=str(WEBVIEW_PROFILE_DIR),
            app_name="LumiShelf",
            app_signature=APP_SIGNATURE,
            single_instance=False,
        )
        version = None
        try:
            version = self.app.get_webview_version()
        except Exception:
            pass
        write_log(
            f"JadeUI initialized runtime_webview={version} "
            f"profile={WEBVIEW_PROFILE_DIR} native_log={NATIVE_LOG_PATH}"
        )

    def _create_window(self) -> None:
        from jadeui import RGBA, Theme, Window

        width, height = screen_size()
        win_width = max(1024, min(1440, int(width * 0.88)))
        win_height = max(680, min(920, int(height * 0.84)))
        backdrop = BACKDROP_MAP.get(str(self._settings.get("backdrop") or "acrylic").lower())
        kwargs = dict(
            title=APP_TITLE,
            width=win_width,
            height=win_height,
            url=self.url,
            transparent=True,
            background_color=RGBA(0, 0, 0, 0),
            theme=Theme.LIGHT,
            frame_style="title-overlay" if windows_build_number() >= 22000 else "normal",
            resizable=True,
            minimizable=True,
            maximizable=True,
            min_width=960,
            min_height=640,
            focus=True,
            use_page_icon=True,
            autoplay=True,
            allow_fullscreen=True,
            disable_right_click=True,
        )
        if backdrop:
            kwargs["backdrop"] = backdrop
        self.window = Window(**kwargs)
        write_log(
            f"JadeUI window object ready ({win_width}x{win_height}) "
            f"backdrop={kwargs.get('backdrop', 'none')} url={self.url}"
        )

        self.window.on("page-loaded", self._on_page_loaded)

    def _on_page_loaded(self, url: str = "", *_args) -> None:
        hwnd = 0
        try:
            hwnd = int(self.window.get_hwnd() or 0)
        except Exception:
            pass
        write_log(f"WEBVIEW PAGE LOADED url={url} window_id={self.window.id} hwnd={hwnd}")
        if hwnd:
            # The page is ready: bring the already-created window to the front
            # once. Do not recreate/show the Window here.
            try:
                user32 = ctypes.windll.user32
                user32.ShowWindow(hwnd, 9)  # SW_RESTORE
                user32.BringWindowToTop(hwnd)
                user32.SetForegroundWindow(hwnd)
                user32.SetWindowPos(
                    hwnd, 0, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0040
                )  # HWND_TOP + no move/size + show
                write_log(f"window brought to foreground hwnd={hwnd}")
            except Exception as exc:
                write_log("bring window to foreground failed: " + repr(exc))
        if hwnd:
            applied = self._apply_native_backdrop(
                str(self._settings.get("backdrop") or "acrylic"),
                int(self._settings.get("blur") or 0),
            )
            write_log(f"native backdrop initial apply={applied}")

    # -- native appearance --------------------------------------------------

    # DWMWA_SYSTEMBACKDROP_TYPE (Windows 11 22H2+)
    # AUTO=0, NONE=1, MAINWINDOW/Mica=2, TRANSIENTWINDOW/Acrylic=3,
    # TABBEDWINDOW/MicaAlt=4.
    _DWM_BACKDROP = {
        "acrylic": 1,
        "none": 1,
        "frosted": 3,
        "mica": 2,
        "micaalt": 4,
        "mica_alt": 4,
    }

    def _apply_native_backdrop(self, name: str, blur: int = 0) -> str:
        """Apply/clear the DWM backdrop directly.

        JadeView's set_backdrop only knows mica/micaalt/acrylic; passing
        "none" does not reliably clear a previously applied backdrop. Direct
        DWMWA_SYSTEMBACKDROP_TYPE supports NONE and makes switching back to
        acrylic/无 work immediately.
        """
        hwnd = self._hwnd()
        if not hwnd:
            return "no-hwnd"
        if windows_build_number() < 22000:
            # DWM_SYSTEMBACKDROP_TYPE / title-overlay are Windows 11 features.
            fallback = {"frosted": "acrylic", "mica": "mica", "micaalt": "micaalt"}.get(
                str(name or "").lower()
            )
            if fallback and self.window is not None:
                try:
                    self.window.set_backdrop(fallback)
                    return "win10-jadeui:" + fallback
                except Exception as exc:
                    write_log("Win10 fallback set_backdrop failed: " + repr(exc))
            return "win10-none"
        key = str(name or "acrylic").lower()
        backdrop_type = self._DWM_BACKDROP.get(key, 1)
        # CSS backdrop-filter cannot sample the real desktop behind a transparent
        # WebView2 window. The blur slider therefore drives native DWM tiers,
        # which are the only way to blur the actual desktop:
        #   0 px -> no blur; 1-14 -> Mica; 15-34 -> MicaAlt; 35+ -> Acrylic.
        try:
            blur_value = max(0, min(60, int(blur or 0)))
        except (TypeError, ValueError):
            blur_value = 0
        if key in ("acrylic", "none") and blur_value > 0:
            if blur_value < 15:
                backdrop_type = 2
            elif blur_value < 35:
                backdrop_type = 4
            else:
                backdrop_type = 3
        try:
            dwmapi = ctypes.windll.dwmapi
            value = ctypes.c_int(backdrop_type)
            hr = dwmapi.DwmSetWindowAttribute(
                hwnd, 38, ctypes.byref(value), ctypes.sizeof(value)
            )
            if hr == 0:
                # Clear the legacy Mica flag on the zero-blur modes.
                if backdrop_type == 1:
                    zero = ctypes.c_int(0)
                    dwmapi.DwmSetWindowAttribute(
                        hwnd, 1029, ctypes.byref(zero), ctypes.sizeof(zero)
                    )
                return f"dwm:{backdrop_type}"
            write_log(f"DwmSetWindowAttribute backdrop hr={hr} hwnd={hwnd}")
        except Exception as exc:
            write_log("DwmSetWindowAttribute failed: " + repr(exc))

        # Windows 10 fallback: JadeView knows the three real materials.
        fallback = {"frosted": "acrylic", "mica": "mica", "micaalt": "micaalt"}.get(key)
        if fallback and self.window is not None:
            try:
                self.window.set_backdrop(fallback)
                return "jadeui:" + fallback
            except Exception as exc:
                write_log("fallback set_backdrop failed: " + repr(exc))
        return "failed"

    def apply_appearance(self, backdrop_name: str, opacity: float, blur: int = 0) -> dict:
        """Apply backdrop material + persist user's appearance choice.

        Window *opacity* itself is applied in CSS by the page (the native window
        is already transparent over the Acrylic backdrop), which keeps WebView2
        composition untouched -- the historical "fake transparency" bug came
        from SetLayeredWindowAttributes on the WebView host.
        """
        name = str(backdrop_name or "acrylic").lower()
        applied = "unchanged"
        if self.window is not None and self.window.id is not None:
            applied = self._apply_native_backdrop(name, blur)
        opacity = max(0.5, min(1.0, float(opacity or 1.0)))
        try:
            backend.update_desktop_settings(
                {"backdrop": name, "opacity": int(round(opacity * 100)),
                 "blur": max(0, min(60, int(blur or 0)))}
            )
        except Exception as exc:
            write_log("persist appearance failed: " + repr(exc))
        write_log(
            f"native appearance backdrop={name} material={applied} "
            f"opacity={opacity:.2f} blur={max(0, min(60, int(blur or 0)))}"
        )
        return {"ok": True, "backdrop": name, "opacity": int(round(opacity * 100)),
                "blur": max(0, min(60, int(blur or 0)))}

    def move_window(self, x: int, y: int) -> None:
        if self.window is not None and self.window.id is not None:
            self.window.set_position(int(x), int(y))

    def _hwnd(self) -> int:
        """Return the real top-level JadeView HWND.

        get_hwnd() can return an internal/child HWND on some builds, which
        makes IsIconic()/ShowWindow() operate on the wrong window. Verify the
        candidate belongs to this process, is top-level and has a sane size;
        otherwise enumerate and pick the largest visible titled window.
        """
        if self.window is None or self.window.id is None:
            return 0
        user32 = ctypes.windll.user32
        pid = os.getpid()

        def plausible(hwnd: int) -> bool:
            if not hwnd or not user32.IsWindow(hwnd):
                return False
            owner = ctypes.c_ulong()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
            if owner.value != pid:
                return False
            style = user32.GetWindowLongW(hwnd, -16)
            if style & 0x40000000:  # WS_CHILD
                return False
            rect = wintypes.RECT()
            user32.GetWindowRect(hwnd, ctypes.byref(rect))
            width = max(0, rect.right - rect.left)
            height = max(0, rect.bottom - rect.top)
            return width >= 640 and height >= 420

        try:
            candidate = int(self.window.get_hwnd() or 0)
        except Exception:
            candidate = 0
        if plausible(candidate):
            return candidate

        candidates: list[tuple[int, int, str]] = []

        @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
        def callback(hwnd, _lparam):
            hwnd = int(hwnd)
            if not plausible(hwnd):
                return True
            rect = wintypes.RECT()
            user32.GetWindowRect(hwnd, ctypes.byref(rect))
            area = max(0, rect.right - rect.left) * max(0, rect.bottom - rect.top)
            length = user32.GetWindowTextLengthW(hwnd)
            title = ""
            if length:
                buf = ctypes.create_unicode_buffer(length + 1)
                user32.GetWindowTextW(hwnd, buf, length + 1)
                title = buf.value
            candidates.append((area, hwnd, title))
            return True

        try:
            user32.EnumWindows(callback, 0)
        except Exception:
            pass
        if not candidates:
            return 0
        candidates.sort(reverse=True)
        return candidates[0][1]

    def quit(self) -> None:
        self._stop.set()
        try:
            if self.window is not None:
                self.window.close()
        except Exception as exc:
            write_log("quit failed: " + repr(exc))

    def expose_controls(self) -> None:
        backend.NATIVE_WINDOW_CONTROL.clear()
        backend.NATIVE_WINDOW_CONTROL.update(
            {
                "apply_appearance": self.apply_appearance,
                "move_window": self.move_window,
            }
        )

    # -- run ----------------------------------------------------------------

    def run(self) -> int:
        self.expose_controls()
        ready = threading.Event()

        # Register before initialize(): JadeView can emit ready during
        # initialize, and registering afterwards was the startup race.
        self.app.on("ready", lambda *_args: ready.set())

        self._initialize()
        if not ready.wait(15):
            write_log("JadeUI app-ready timeout; trying to show anyway")
        self._create_window()
        try:
            self.window.show()
            write_log(f"window shown id={self.window.id} hwnd={self._hwnd()}")
        except Exception as exc:
            write_log("window show failed: " + repr(exc))

        def _page_load_watch() -> None:
            deadline = time.time() + 60
            while time.time() < deadline:
                if backend.PAGE_LOADED_AT:
                    write_log(f"local service received page request at {backend.PAGE_LOADED_AT:.3f}")
                    return
                time.sleep(0.5)

        threading.Thread(target=_page_load_watch, name="lumishelf-page-watch", daemon=True).start()

        self.app.run()
        self._stop.set()
        backend.NATIVE_WINDOW_CONTROL.clear()
        write_log("JadeView host closed")
        return 0


def open_desktop_window(url: str, debug: bool) -> int:
    """Open the JadeUI/JadeView native host for the local service."""
    try:
        dll_dirs = [
            backend.VENDOR_DIR / "jadeui" / "dll" / "JadeView_win_x64_v2.3.0.26G02",
            backend.VENDOR_DIR / "jadeui",
            Path(sys.executable).resolve().parent,
        ]
        for dll_dir in dll_dirs:
            if dll_dir.is_dir():
                try:
                    os.add_dll_directory(str(dll_dir))
                except (AttributeError, OSError):
                    pass

        import logging

        logging.basicConfig(
            filename=str(backend.DATA_ROOT / "jadeui.log"),
            level=logging.DEBUG,
            format="%(asctime)s %(levelname)s %(name)s %(message)s",
            force=True,
        )
        from jadeui import Backdrop, JadeUIApp, RGBA, Theme, Window  # noqa: F401
    except Exception as exc:
        raise RuntimeError(
            "无法加载 JadeUI 原生窗口组件。请确认程序包中的 vendor/jadeui 和 JadeView DLL 完整。\n"
            f"{exc}"
        ) from exc

    native_url = url + ("&native=1&host=jade" if "?" in url else "?native=1&host=jade")
    if os.environ.get("LUMISHELF_STYLE"):
        native_url += "&style=" + urllib.parse.quote(os.environ["LUMISHELF_STYLE"], safe="")

    write_log("JadeUI import ok")
    desktop = NativeDesktop(native_url, debug)
    return desktop.run()


# ---------------------------------------------------------------------------
# entry point
# ---------------------------------------------------------------------------

def main() -> int:
    parser = argparse.ArgumentParser(description="LumiShelf Windows desktop")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8899)
    parser.add_argument("--browser", action="store_true", help="使用系统浏览器代替原生窗口")
    parser.add_argument("--selftest", action="store_true", help="只启动本地服务并自检")
    parser.add_argument("--server-only", action="store_true", help="只运行本地服务，供原生宿主使用")
    parser.add_argument("--debug", action="store_true", help="打开 WebView2 调试模式")
    args = parser.parse_args()
    if args.host not in ("127.0.0.1", "localhost"):
        backend.LAN_KEY = secrets.token_urlsafe(16)
        write_log(f"LAN access key: {backend.LAN_KEY}")

    write_log("=" * 56)
    write_log(
        f"starting frozen={getattr(sys, 'frozen', False)} executable={sys.executable} "
        f"data={backend.DATA_ROOT} cwd={os.getcwd()}"
    )
    if not args.server_only and not acquire_single_instance():
        write_log("another instance is already running")
        return 0
    if backend.Image is None or backend.cv2 is None:
        show_error("缺少 Pillow 或 OpenCV，程序包不完整。请重新解压完整压缩包。")
        return 1

    server = None
    try:
        server, _thread, port = start_server(args.host, args.port)
        url = f"http://127.0.0.1:{port}"
        if backend.LAN_KEY:
            url += f"/?key={backend.LAN_KEY}"
        write_log(f"media service listening on {url}")
        if not wait_until_ready(url, 20):
            raise RuntimeError("本地媒体服务启动超时")

        if args.selftest:
            return selftest(server, port)

        if args.server_only:
            write_log("server-only mode; waiting for native host")
            try:
                while True:
                    time.sleep(1)
            except KeyboardInterrupt:
                return 0

        if args.browser:
            webbrowser.open(url)
            write_log("browser mode; waiting for Ctrl+C")
            try:
                while True:
                    time.sleep(1)
            except KeyboardInterrupt:
                return 0

        try:
            return open_desktop_window(url, args.debug)
        except Exception as exc:
            write_log("desktop window failed: " + repr(exc))
            show_error(
                "无法创建程序窗口。\n\n"
                f"{exc}\n\n"
                "请重新解压完整程序包，并确认系统中的 Microsoft Edge WebView2 Runtime 正常。\n"
                "错误日志：" + str(LOG_PATH)
            )
            return 2
    except Exception as exc:
        show_error(f"LumiShelf 启动失败：\n{exc}\n\n{traceback.format_exc()}")
        return 1
    finally:
        if server is not None:
            try:
                server.shutdown()
                server.server_close()
            except Exception:
                pass
        write_log("shutdown")


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass
    raise SystemExit(main())


