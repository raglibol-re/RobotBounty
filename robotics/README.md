# SO-101 simulator

See [D2 stacking](D2.md) for the automated bounty and dataset export.

Drive a virtual SO-101 follower in MuJoCo using the keyboard or a USB-connected SO-101 leader. The
starter task is to place a blue cube in a green bin. Local LeRobot episodes include joint states,
targets, cube pose, placement status, and front, overhead, and wrist video at 30 fps.

## Setup on macOS

From the repository root, with Python 3.12:

```sh
python3.12 -m venv robotics/.venv
source robotics/.venv/bin/activate
python -m pip install -r robotics/requirements.txt
python robotics/fetch_assets.py
mjpython robotics/teleop.py
```

The setup downloads a pinned copy of the public
[SO-101 model](https://huggingface.co/lerobot/so101-tabletop-mujoco/tree/e68145d8bd793c27fa2c13e31369a616895c5acb).
Local recording works without a Hugging Face account.

## Drive and record

In the viewer, use **1–6** to select a joint, **[** and **]** to move it, **G** for the gripper, and
**V** to cycle cameras. Pass `--leader-port` to use a physical leader. Find its `/dev/cu.*` port
with `python -m serial.tools.list_ports -v` and follow the first-run calibration prompts.

```sh
mjpython robotics/teleop.py --leader-port /dev/cu.YOUR_PORT --record robotics/recordings/take-01
```

For keyboard recording, omit `--leader-port`. Use a new output directory each session. Press **B**
to start an episode, **E** to save, or **R** to discard and reset. Close the window to finalize
the dataset.

Run a scripted check without hardware:

```sh
python robotics/teleop.py --demo --record robotics/recordings/scripted-check
```
