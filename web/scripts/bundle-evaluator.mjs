// Bundles the evaluator for the Vercel Python functions in api/. Vercel only packages files
// inside the root directory (web/), so this copies the robotics package to api/_lib/robotics
// and downloads the pinned SO-101 model next to it, the same files robotics/fetch_assets.py
// fetches. Runs as part of the Vercel build command.
import { copyFile, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = "lerobot/so101-tabletop-mujoco";
const REVISION = "e68145d8bd793c27fa2c13e31369a616895c5acb";
const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "../../robotics");
const bundle = join(here, "../api/_lib/robotics");
const target = join(bundle, ".assets");

await mkdir(bundle, { recursive: true });
for (const name of await readdir(source)) {
  if ([".py", ".xml", ".json"].includes(extname(name))) await copyFile(join(source, name), join(bundle, name));
}

async function exists(path, size) {
  try {
    return (await stat(path)).size === size;
  } catch {
    return false;
  }
}

const tree = await fetch(
  `https://huggingface.co/api/models/${REPO}/tree/${REVISION}/robotstudio_so101?recursive=true`,
).then((r) => {
  if (!r.ok) throw new Error(`Hugging Face answered ${r.status}`);
  return r.json();
});

for (const entry of tree.filter((e) => e.type === "file")) {
  const path = join(target, entry.path);
  if (await exists(path, entry.size)) continue;
  const response = await fetch(`https://huggingface.co/${REPO}/resolve/${REVISION}/${entry.path}`);
  if (!response.ok) throw new Error(`Download of ${entry.path} failed with ${response.status}`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, Buffer.from(await response.arrayBuffer()));
}
console.log(`Evaluator bundled in ${bundle}`);
