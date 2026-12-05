import { writeFileSync } from "node:fs";
import { makeRecording, scenarios } from "../demo/data.js";
import { parseRecording } from "../dist/malkari-orderflow.js";
for (const s of scenarios)
  writeFileSync(
    "examples/" + s.id + ".json",
    JSON.stringify(parseRecording(makeRecording(s.id))) + "\n",
  );
console.log("Generated three synthetic order-flow recordings.");
