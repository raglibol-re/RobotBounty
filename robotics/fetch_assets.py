"""Download the public, pinned SO-101 model used by the scene."""

from pathlib import Path

from huggingface_hub import snapshot_download


if __name__ == "__main__":
    snapshot_download(
        "lerobot/so101-tabletop-mujoco",
        revision="e68145d8bd793c27fa2c13e31369a616895c5acb",
        local_dir=Path(__file__).resolve().parent / ".assets",
        allow_patterns=["robotstudio_so101/*"],
        token=False,
    )
