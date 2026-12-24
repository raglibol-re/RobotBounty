import definition from "../../../robotics/stack-task.json";
import { MAX_SUBMISSION_BYTES } from "../lib/submission";

export function StackCriteria() {
  const { fps, acceptance } = definition;
  return (
    <ul className="criteria">
      <li>Place the blue block upright, centered on the green block (±{Math.round(acceptance.max_center_offset_m * 1000)} mm per axis).</li>
      <li>Release the gripper so only the green block supports the blue block.</li>
      <li>Keep the stack stable for the final {acceptance.hold_frames} frames ({acceptance.hold_frames / fps} second).</li>
    </ul>
  );
}

export function StackDeliverables() {
  return (
    <dl className="deliverables">
      <div><dt>Submission</dt><dd>Canonical JSON · ≤ {MAX_SUBMISSION_BYTES / 1e6} MB</dd></div>
      <div><dt>Recording</dt><dd>{definition.fps} fps · ≤ {definition.max_frames} frames</dd></div>
      <div><dt>Starting position</dt><dd>Near or far</dd></div>
      <div><dt>Data license</dt><dd>{definition.license}</dd></div>
    </dl>
  );
}
