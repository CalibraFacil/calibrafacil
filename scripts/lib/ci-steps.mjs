export const CI_GATE_JOBS = ["static", "types", "test"];

export function readJobRunSteps(workflow, job) {
  const lines = workflow.split(/\r?\n/);
  const start = lines.findIndex((line) => line === `  ${job}:`);
  if (start === -1) throw new Error(`No job "${job}" in the workflow`);

  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^ {2}[A-Za-z0-9_-]+:\s*$/.test(lines[index])) {
      end = index;
      break;
    }
  }

  const steps = [];
  let current = null;
  for (let index = start + 1; index < end; index += 1) {
    const line = lines[index];
    const item = line.match(/^ {6}- (?:name: (.+)|(\w+):.*)$/);
    if (item) {
      current = { name: item[1]?.trim() ?? "", run: null };
      steps.push(current);
      if (item[2] === "run") {
        current.run = line.replace(/^ {6}- run:\s*/, "").trim();
      }
      continue;
    }
    if (!current) continue;

    const name = line.match(/^ {8}name: (.+)$/);
    if (name) current.name = name[1].trim();

    const block = line.match(/^ {8}run: \|\s*$/);
    if (block) {
      const body = [];
      while (index + 1 < end && /^( {10}.*|\s*)$/.test(lines[index + 1])) {
        index += 1;
        body.push(lines[index].replace(/^ {10}/, ""));
      }
      current.run = body.join("\n").trim();
      continue;
    }
    const inline = line.match(/^ {8}run: (.+)$/);
    if (inline) current.run = inline[1].trim();
  }

  return steps.filter((step) => step.run);
}

export function localCommand(run) {
  return run
    .replace(/\bbunx\b/g, "pnpm exec")
    .replace(/\bbun run\b/g, "pnpm run")
    .replace(/\bbun (scripts\/\S+)/g, "node $1");
}
