// Puts the repository's sensitive-scan marker at the start of the bundle's first line.
// The minified bundle is one line and contains public Microsoft MAPI property-set GUIDs used by msgreader;
// it holds no project data. See scripts/check_sensitive.py (ALLOW_MARKER).
const fs = require("fs");
const file = process.argv[2];
const marker = "/* sensitive-scan: allow (third-party bundle: postal-mime, msgreader; public MAPI GUID constants, no project data) */";
const code = fs.readFileSync(file, "utf8");
if (!code.startsWith(marker)) fs.writeFileSync(file, marker + code);
