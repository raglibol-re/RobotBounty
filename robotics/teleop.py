"""Drive the virtual SO-101 and save local LeRobot episodes."""

import argparse
from contextlib import ExitStack
from pathlib import Path
from queue import SimpleQueue
import time

import mujoco
import numpy as np


HERE = Path(__file__).resolve().parent
JOINTS = ("shoulder_pan", "shoulder_lift", "elbow_flex", "wrist_flex", "wrist_roll", "gripper")
CAMERAS = {"front": "front", "overhead": "overhead", "wrist": "arm/wrist_cam"}
FPS = 30
HEIGHT, WIDTH = 240, 320
HOME = np.array([0, 0, 0, 0, 0, 0.75])
TASK = "Pick up the blue cube and place it in the green bin."


class Tabletop:
    task = TASK
    outcome_key = "cube_in_bin"
    outcome_name = "in_bin"
    outcome_label = "Cube settled in bin"

    def __init__(self, scene=HERE / "pick_place.xml"):
        if not (HERE / ".assets/robotstudio_so101/so101.xml").is_file():
            raise SystemExit("Run fetch_assets.py to download the SO-101 model first.")
        self.model = mujoco.MjModel.from_xml_path(str(scene))
        self.data = mujoco.MjData(self.model)
        self.actuators = np.array([self.model.actuator(f"arm/{name}").id for name in JOINTS])
        self.joints = np.array([self.model.joint(f"arm/{name}").qposadr[0] for name in JOINTS])
        self.lower, self.upper = self.model.actuator_ctrlrange[self.actuators].T
        self.steps = round(1 / (FPS * self.model.opt.timestep))
        cube_joint = self.model.body("cube").jntadr[0]
        self.cube_dof = self.model.jnt_dofadr[cube_joint]
        self.cube_qpos = self.model.jnt_qposadr[cube_joint]
        self.options = mujoco.MjvOption()
        self.options.geomgroup[3:] = 0  # Show the arm meshes and hide collision hulls.
        self.reset()

    def reset(self):
        mujoco.mj_resetData(self.model, self.data)
        self.data.qpos[self.joints] = HOME
        self.set_action(HOME)
        mujoco.mj_forward(self.model, self.data)

    def set_action(self, action):
        if not np.isfinite(action).all():
            raise ValueError("Joint targets must be finite.")
        self.data.ctrl[self.actuators] = np.clip(action, self.lower, self.upper)

    def step(self):
        mujoco.mj_step(self.model, self.data, nstep=self.steps)
        mujoco.mj_forward(self.model, self.data)

    def poses(self):
        return {"cube": self.data.qpos[self.cube_qpos : self.cube_qpos + 7]}

    def success(self):
        return self.cube_in_bin()

    def cube_in_bin(self):
        cube = self.data.body("cube")
        offset = cube.xpos - self.data.body("bin").xpos
        half_extents = 0.015 * np.abs(cube.xmat.reshape(3, 3)).sum(axis=1)
        bottom = offset[2] - half_extents[2]
        velocity = self.data.qvel[self.cube_dof : self.cube_dof + 6]
        return bool(
            np.all(np.abs(offset[:2]) + half_extents[:2] < 0.048)
            and abs(bottom - 0.004) < 0.003
            and np.linalg.norm(velocity) < 0.05
        )


class Recorder:
    def __init__(self, path, sim, stack):
        from lerobot.configs.video import RGBEncoderConfig
        from lerobot.datasets import LeRobotDataset

        self.renderer = stack.enter_context(mujoco.Renderer(sim.model, height=HEIGHT, width=WIDTH))
        joint_feature = {"dtype": "float32", "shape": (len(JOINTS),), "names": list(JOINTS)}
        features = {
            "observation.state": joint_feature,
            "action": dict(joint_feature),
            f"observation.{sim.outcome_key}": {"dtype": "bool", "shape": (1,), "names": [sim.outcome_name]},
        }
        for name in sim.poses():
            features[f"observation.{name}_pose"] = {
                "dtype": "float32", "shape": (7,), "names": ["x", "y", "z", "qw", "qx", "qy", "qz"],
            }
        for camera in CAMERAS:
            features[f"observation.images.{camera}"] = {
                "dtype": "video", "shape": (HEIGHT, WIDTH, 3), "names": ["height", "width", "channels"],
            }
        self.dataset = LeRobotDataset.create(
            repo_id=f"local/{path.name}",
            fps=FPS,
            features=features,
            root=path,
            robot_type="so101_sim",
            rgb_encoder=RGBEncoderConfig(vcodec="h264"),
            video_backend="pyav",
        )
        self.frames = 0
        stack.callback(self.dataset.finalize)
        stack.callback(self.discard)

    def capture(self, sim):
        data = sim.data
        frame = {
            "task": sim.task,
            "observation.state": data.qpos[sim.joints].astype(np.float32),
            "action": data.ctrl[sim.actuators].astype(np.float32),
            f"observation.{sim.outcome_key}": np.array([sim.success()]),
        }
        for name, pose in sim.poses().items():
            frame[f"observation.{name}_pose"] = pose.astype(np.float32)
        for key, camera in CAMERAS.items():
            self.renderer.update_scene(data, camera=camera, scene_option=sim.options)
            frame[f"observation.images.{key}"] = self.renderer.render()
        self.dataset.add_frame(frame)
        self.frames += 1

    def save(self, sim):
        if self.frames:
            self.dataset.save_episode(parallel_encoding=False)
            print(f"Saved {self.frames} frames. {sim.outcome_label}: {sim.success()}", flush=True)
            self.frames = 0

    def discard(self):
        if self.frames:
            self.dataset.clear_episode_buffer()
            self.frames = 0
            print("Discarded unsaved frames.", flush=True)


def connect_leader(args, stack):
    from lerobot.teleoperators.so_leader import SO101Leader, SO101LeaderConfig

    leader = SO101Leader(SO101LeaderConfig(
        port=args.leader_port, id=args.leader_id, calibration_dir=HERE / ".calibration",
    ))

    def disconnect():
        if leader.is_connected:
            # The leader already has torque disabled. Closing the port requires no servo writes.
            leader.bus.disconnect(disable_torque=False)

    stack.callback(disconnect)
    leader.connect()
    return leader


def leader_action(leader, sim):
    reading = leader.get_action()
    targets = np.deg2rad([reading[f"{name}.pos"] for name in JOINTS])
    targets[-1] = np.interp(reading["gripper.pos"], [0, 100], [sim.lower[-1], sim.upper[-1]])
    return targets


def set_camera(viewer, model, name):
    viewer.cam.type = mujoco.mjtCamera.mjCAMERA_FIXED
    viewer.cam.fixedcamid = model.camera(name).id


def run_interactive(sim, recorder, leader, stack):
    from mujoco import viewer

    keys = SimpleQueue()
    window = stack.enter_context(viewer.launch_passive(sim.model, sim.data, key_callback=keys.put))
    window.opt.geomgroup[:] = sim.options.geomgroup
    cameras = list(CAMERAS.values())
    set_camera(window, sim.model, cameras[0])
    print("V switches camera. R resets. Close the window to quit.", flush=True)
    if leader is None:
        print("Keys 1–6 select a joint. [ and ] move it. G opens or closes the gripper.", flush=True)
    if recorder is not None:
        print("B starts a fresh episode. E saves it. R discards it and resets the scene.", flush=True)

    action = HOME.copy()
    camera_index = joint = 0
    recording = False
    disconnected_at = None
    while window.is_running():
        started = time.monotonic()
        try:
            target = leader_action(leader, sim) if leader else None
        except ConnectionError as error:
            if disconnected_at is None:
                disconnected_at = started
                print("Leader read timed out. Pausing simulation and trying again.", flush=True)
            if started - disconnected_at >= 2.0:
                if recording and recorder.frames:
                    print("Leader connection lost. Saving the frames captured before the interruption.", flush=True)
                    recorder.save(sim)
                raise SystemExit(f"Leader connection lost: {error}") from error
            time.sleep(0.05)
            continue
        if disconnected_at is not None:
            print("Leader reconnected. Resuming simulation.", flush=True)
            disconnected_at = None
        with window.lock():
            while not keys.empty():
                key = keys.get()
                if key == ord("V"):
                    camera_index = (camera_index + 1) % len(cameras)
                    set_camera(window, sim.model, cameras[camera_index])
                elif key == ord("R") or (key == ord("B") and recorder and not recording):
                    if recorder:
                        recorder.discard()
                    sim.reset()
                    action = HOME.copy()
                    recording = key == ord("B")
                    if recording:
                        print("Recording episode.", flush=True)
                elif key == ord("E") and recording:
                    recorder.save(sim)
                    recording = False
                elif leader is None:
                    if ord("1") <= key <= ord("6"):
                        joint = key - ord("1")
                        print(f"Selected {JOINTS[joint]}.", flush=True)
                    elif key in (ord("["), ord("]")):
                        action[joint] = np.clip(
                            action[joint] + (0.055 if key == ord("]") else -0.055),
                            sim.lower[joint], sim.upper[joint],
                        )
                    elif key == ord("G"):
                        action[-1] = 0 if action[-1] > 0.35 else 0.75
            sim.set_action(action if target is None else target)
            if recording:
                recorder.capture(sim)
            sim.step()
        window.sync()
        time.sleep(max(0, 1 / FPS - (time.monotonic() - started)))


def run_demo(sim, recorder):
    """Run a repeatable, scripted pick-and-place to check simulation and recording."""
    above_cube = [0.293135, -0.061312, 0.058696, 1.573412, -0.8]
    at_cube = [0.291740, 0.026041, 0.393296, 1.151459, -0.8]
    above_bin = [-0.437, *above_cube[1:]]
    stops = (
        ([*above_cube, 0.75], 28, 21),
        ([*at_cube, 0.75], 28, 21),
        ([*at_cube, 0], 28, 21),
        ([*above_cube, 0], 28, 21),
        ([*above_bin, 0], 75, 62.5),
        ([*above_bin, 0.75], 75, 62.5),
    )
    previous = HOME
    for stop, frames, ramp_frames in stops:
        target = np.array(stop)
        for index in range(frames):
            fraction = min(1.0, index / ramp_frames)
            blend = fraction * fraction * (3 - 2 * fraction)
            sim.set_action(previous + blend * (target - previous))
            if recorder:
                recorder.capture(sim)
            sim.step()
        previous = target
    if recorder:
        recorder.save(sim)
    if not sim.cube_in_bin():
        raise SystemExit(f"Scripted pick-and-place failed. Cube position: {sim.data.body('cube').xpos}")
    print("Scripted pick-and-place passed.", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--leader-port", help="Serial port of a physical SO-101 leader")
    mode.add_argument("--demo", action="store_true", help="Run the scripted pick-and-place without a viewer")
    parser.add_argument("--leader-id", default="robotbounty_leader")
    parser.add_argument("--record", type=Path, help="Local output directory for a new LeRobot dataset")
    args = parser.parse_args()
    if args.record and args.record.exists():
        parser.error("--record must be a new directory")

    sim = Tabletop()
    with ExitStack() as stack:
        leader = connect_leader(args, stack) if args.leader_port else None
        recorder = Recorder(args.record.resolve(), sim, stack) if args.record else None
        if args.demo:
            run_demo(sim, recorder)
        else:
            run_interactive(sim, recorder, leader, stack)


if __name__ == "__main__":
    main()
