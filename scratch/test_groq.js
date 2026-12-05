import { generateSyllabusStructure } from '../src/lib/groq.js';
import fs from 'fs';

async function run() {
  const dummyText = "A".repeat(100000); // Test with 100k characters
  try {
    console.log("Starting extraction test...");
    const result = await generateSyllabusStructure('Grade 1', 'Chemistry', dummyText);
    console.log("Result:", result);
  } catch (e) {
    console.error("Failed:", e);
  }
}

run();
