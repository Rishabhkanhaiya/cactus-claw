const pptxgen = require("pptxgenjs");
console.log("pptxgen type:", typeof pptxgen);
console.log("pptxgen:", pptxgen);
console.log("pptxgen keys:", Object.keys(pptxgen));
console.log("pptxgen default:", pptxgen.default);
console.log("pptxgen.PptxGenJS:", pptxgen.PptxGenJS);

// Try to see what's in node_modules
const fs = require("fs");
const path = require("path");
const nodeModulesPath = path.join(__dirname, "node_modules");
if (fs.existsSync(nodeModulesPath)) {
  const files = fs.readdirSync(nodeModulesPath);
  console.log("\nnode_modules contents:", files);
  const pptxPath = path.join(nodeModulesPath, "pptxgenjs");
  if (fs.existsSync(pptxPath)) {
    const pkgPath = path.join(pptxPath, "package.json");
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
      console.log("\npptxgenjs package.json:", JSON.stringify(pkg, null, 2));
    }
  }
} else {
  console.log("No node_modules found");
}

// Also try import approach
import("pptxgenjs").then(mod => {
  console.log("\nESM import result:", Object.keys(mod));
}).catch(err => {
  console.error("ESM import error:", err.message);
});
