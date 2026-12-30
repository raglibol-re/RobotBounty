import sys
from pathlib import Path

# On Vercel the robotics package is bundled into api/_lib by scripts/bundle-evaluator.mjs.
# Locally it is imported from the repository root.
for path in (Path(__file__).parent / "_lib", Path(__file__).resolve().parents[2]):
    if (path / "robotics").is_dir():
        sys.path.insert(0, str(path))
        break

from robotics.http_api import Handler  # noqa: E402


class handler(Handler):
    pass
