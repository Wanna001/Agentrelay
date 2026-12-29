"""One writer per local workspace, including parallel HTTP requests."""

import os
import threading
import time
from contextlib import contextmanager

_mutex = threading.Lock()


@contextmanager
def exclusive(path):
    with _mutex, path.open("a+b") as handle:
        if os.name == "nt":
            import msvcrt

            def acquire():
                handle.seek(0)
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl

            def acquire():
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)

        deadline = time.monotonic() + 5
        while True:
            try:
                acquire()
                break
            except OSError:
                if time.monotonic() >= deadline:
                    raise
                time.sleep(0.05)
        yield  # closing the descriptor releases the lock
