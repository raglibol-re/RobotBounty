import hashlib
import json

import mujoco
import numpy as np

from .teleop import FPS, HERE, HOME, JOINTS, Tabletop


SCENE = HERE / "stack.xml"
SPEC = json.loads((HERE / "stack-task.json").read_text())
RULE = SPEC["acceptance"]
OBSERVATION_SIZE = len(JOINTS) + 14
MAX_BYTES = 1_000_000


class Rejected(ValueError):
    pass


def canonical(document):
    return (json.dumps(document, sort_keys=True, separators=(",", ":"), allow_nan=False) + "\n").encode()


def digest(content):
    return hashlib.sha256(content).hexdigest()


TERMS_HASH = digest(canonical(SPEC))


class Stacking(Tabletop):
    task = SPEC["task"]
    outcome_key = "stack_stable"
    outcome_name = "stack_stable"
    outcome_label = "Stack stable"

    def __init__(self):
        if digest(SCENE.read_bytes()) != SPEC["scene_sha256"] or mujoco.__version__ != SPEC["mujoco"]:
            raise RuntimeError("The scene or MuJoCo version differs from the published task.")
        if FPS != SPEC["fps"]:
            raise RuntimeError("The simulation frame rate differs from the published task.")
        super().__init__(SCENE)
        base_joint = self.model.body("base").jntadr[0]
        self.base_qpos = self.model.jnt_qposadr[base_joint]
        self.base_dof = self.model.jnt_dofadr[base_joint]
        self.top_geom = self.model.geom("top_block").id
        self.base_geom = self.model.geom("base_block").id
        self.table_geom = self.model.geom("table").id

    def start(self, variant):
        self.model.qpos0[self.base_qpos : self.base_qpos + 2] = SPEC["variants"][variant]
        self.reset()

    def poses(self):
        return {**super().poses(), "base": self.data.qpos[self.base_qpos : self.base_qpos + 7]}

    def observation(self):
        poses = self.poses()
        return np.concatenate((self.data.qpos[self.joints], poses["cube"], poses["base"]))

    def success(self):
        top, base = self.data.body("cube"), self.data.body("base")
        base_rotation = base.xmat.reshape(3, 3)
        center = base_rotation.T @ (top.xpos - base.xpos)
        if (
            self.data.qpos[self.joints[-1]] < RULE["min_gripper_rad"]
            or np.any(np.abs(center[:2]) > RULE["max_center_offset_m"])
            or center[2] <= 0
            or min(base_rotation[2, 2], top.xmat[8]) < RULE["min_upright_cosine"]
        ):
            return False
        for dof in (self.cube_dof, self.base_dof):
            if (
                np.linalg.norm(self.data.qvel[dof : dof + 3]) > RULE["max_linear_speed_m_s"]
                or np.linalg.norm(self.data.qvel[dof + 3 : dof + 6]) > RULE["max_angular_speed_rad_s"]
            ):
                return False
        touching = {self.top_geom: set(), self.base_geom: set()}
        for contact in self.data.contact:
            if contact.dist > 0:
                continue
            for block, other in ((contact.geom1, contact.geom2), (contact.geom2, contact.geom1)):
                if block in touching:
                    touching[block].add(other)
        return (
            touching[self.top_geom] == {self.base_geom}
            and touching[self.base_geom] == {self.table_geom, self.top_geom}
        )


def scripted_actions(variant):
    above_cube = [0.293135, -0.061312, 0.058696, 1.573412, -0.8]
    at_cube = [0.291740, 0.026041, 0.393296, 1.151459, -0.8]
    above_base = [{"near": -0.437, "far": -0.605}[variant], *above_cube[1:]]
    stops = (
        ([*above_cube, 0.75], 28, 21),
        ([*at_cube, 0.75], 28, 21),
        ([*at_cube, 0], 28, 21),
        ([*above_cube, 0], 28, 21),
        ([*above_base, 0], 75, 62.5),
        ([*above_base, 0.75], 125, 26),
    )
    previous = HOME
    for stop, frames, ramp_frames in stops:
        target = np.array(stop)
        for index in range(frames):
            t = min(1.0, index / ramp_frames)
            yield np.round(previous + t * t * (3 - 2 * t) * (target - previous), 6).tolist()
        previous = target


def rollout(sim, variant, actions, observe):
    sim.start(variant)
    held = 0
    for index, action in enumerate(actions):
        sim.set_action(np.asarray(action))
        observe(sim, index)
        sim.step()
        held = held + 1 if sim.success() else 0
    return {"stable_frames": held, "success": held >= RULE["hold_frames"]}


def sample(sim, variant, actions=None):
    actions = list(scripted_actions(variant)) if actions is None else actions
    observations = []

    def collect(frame, _):
        observations.append(frame.observation().round(6).tolist())

    outcome = rollout(sim, variant, actions, collect)
    return {
        "task": TERMS_HASH, "variant": variant, "actions": actions,
        "observations": observations, "outcome": outcome,
    }


def numeric_rows(rows, length, width, label):
    if not isinstance(rows, list) or len(rows) != length:
        raise Rejected(f"Invalid {label} length.")
    for row in rows:
        if (
            not isinstance(row, list) or len(row) != width
            or any(type(value) not in (int, float) or abs(value) > 100 for value in row)
        ):
            raise Rejected(f"Invalid {label} row.")
    values = np.asarray(rows, dtype=np.float64)
    if not np.isfinite(values).all():
        raise Rejected(f"Nonfinite {label} value.")
    return values


def evaluate(raw, sim):
    if len(raw) > MAX_BYTES:
        raise Rejected("Submission exceeds the size limit.")
    try:
        entry = json.loads(raw)
        if raw != canonical(entry):
            raise Rejected("Use canonical submission JSON.")
    except (UnicodeError, ValueError, RecursionError) as error:
        raise Rejected("Invalid canonical submission JSON.") from error
    if not isinstance(entry, dict) or set(entry) != {"task", "variant", "actions", "observations", "outcome"}:
        raise Rejected("Invalid submission fields.")
    variant = entry["variant"]
    if entry["task"] != TERMS_HASH or not isinstance(variant, str) or variant not in SPEC["variants"]:
        raise Rejected("Unknown task or scene variant.")
    actions = entry["actions"]
    if not isinstance(actions, list) or not RULE["hold_frames"] <= len(actions) <= SPEC["max_frames"]:
        raise Rejected("Invalid action count.")
    targets = numeric_rows(actions, len(actions), len(JOINTS), "action")
    if np.any(targets < sim.lower) or np.any(targets > sim.upper):
        raise Rejected("Action exceeds a joint limit.")
    observations = numeric_rows(entry["observations"], len(actions), OBSERVATION_SIZE, "observation")

    def compare(frame, index):
        if not np.allclose(observations[index], frame.observation(), rtol=0, atol=0.0005):
            raise Rejected(f"Observation disagrees with replay at frame {index}.")

    outcome = rollout(sim, variant, targets, compare)
    if not outcome["success"]:
        raise Rejected("The stack must stay released and stable through the final 30 frames.")
    if canonical(entry["outcome"]) != canonical(outcome):
        raise Rejected("Reported outcome disagrees with replay.")
    return entry
