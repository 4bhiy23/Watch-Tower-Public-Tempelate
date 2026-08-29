import { readFile } from "node:fs/promises";
import { parse } from "yaml";

const configPath = process.argv[2] ?? "config/projects.yml";
const document = parse(await readFile(configPath, "utf8"));
const setting = document?.settings?.publicDashboard;

if (setting !== undefined && typeof setting !== "boolean") {
  throw new Error("settings.publicDashboard in config/projects.yml must be true or false.");
}

console.log(`enabled=${setting === true}`);
