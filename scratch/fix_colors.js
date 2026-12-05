import fs from 'fs';

const filePath = '/Users/mirzaaman/Desktop/schoolo-vibe/Schoolo/src/features/principal/StudentsTab.js';
let content = fs.readFileSync(filePath, 'utf8');

content = content.replace(/color:\s*['"]#888['"]/g, "color: '#c7c4d8'");
content = content.replace(/color:\s*['"]#666['"]/g, "color: '#a1a1aa'");

fs.writeFileSync(filePath, content, 'utf8');
console.log("Replaced colors successfully.");
