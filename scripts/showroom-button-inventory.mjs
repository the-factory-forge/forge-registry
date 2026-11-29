import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { parseSync } from "vite";

const moduleId = "virtual:showroom-button-inventory";
const primitives = new Set(["Trigger", "Close", "Tab", "Action", "SubmenuTrigger"]);

function buttonsInFile(file, source) {
  const buttons = [];
  function visit(node) {
    if (!node || typeof node !== "object") return;
    if (node.type === "JSXElement") {
      const { name, attributes } = node.openingElement;
      const tag = source.slice(name.start, name.end);
      if (
        tag === "button" ||
        tag.endsWith("Button") ||
        tag.endsWith("Toggle") ||
        (tag.endsWith("Trigger") && tag !== "Tooltip.Trigger") ||
        tag === "TableBulkDelete" ||
        tag === "StatusBadge" ||
        tag === "CtaLink" ||
        tag === "CtaExternal" ||
        (tag !== "Tooltip.Trigger" && primitives.has(name.property?.name))
      ) {
        const label = ["label", "aria-label", "buttonLabel"]
          .map((key) => attributes.find((attr) => attr.name?.name === key)?.value)
          .find(Boolean);
        const child = node.children.find(
          (child) =>
            (child.type === "JSXText" && child.value.trim()) ||
            (child.type === "JSXExpressionContainer" &&
              child.expression?.type !== "JSXEmptyExpression"),
        );
        const value = label ?? child;
        const expression = value?.expression ?? value;
        const text =
          expression?.type === "Literal" || expression?.type === "JSXText"
            ? expression.value
            : expression && source.slice(expression.start, expression.end);
        buttons.push({
          tag,
          label:
            String(text ?? "")
              .replace(/\s+/g, " ")
              .trim() || tag,
          line: source.slice(0, name.start).split("\n").length,
        });
      }
    }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) child.forEach(visit);
      else if (child?.type) visit(child);
    }
  }
  visit(parseSync(file, source).program);
  return buttons;
}

/** Build the showroom reference from JSX without shipping the registry source or parser to browsers. */
export function showroomButtonInventory() {
  let root;
  return {
    name: "showroom-button-inventory",
    configResolved(config) {
      root = config.root;
    },
    resolveId(id) {
      if (id === moduleId) return "\0" + id;
    },
    load(id) {
      if (id !== "\0" + moduleId) return;
      const inventory = [];
      for (const file of globSync(
        ["registry/components/**/*.tsx", "src/{showroom,routes}/**/*.tsx"],
        { cwd: root },
      ).sort()) {
        if (file === "src/routes/buttons.tsx" || file === "registry/components/buttons.tsx")
          continue;
        const path = resolve(root, file);
        this.addWatchFile(path);
        const buttons = buttonsInFile(file, readFileSync(path, "utf8"));
        if (buttons.length) inventory.push({ file, buttons });
      }
      return "export default " + JSON.stringify(inventory);
    },
  };
}
