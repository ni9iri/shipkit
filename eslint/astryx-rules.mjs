// Local ESLint rules that keep the app on Astryx. See "Astryx" in AGENTS.md.

const ASTRYX_SOURCE = /^@astryxdesign\//;
const STYLE_PROPS = /^(className|style|xstyle|(container|control)(ClassName|Style|Xstyle))$/;
const CALENDARS = new Set(["Calendar", "DateInput", "DateRangeInput", "DateTimeInput"]);

/** Local names imported from @astryxdesign/*, mapped to their exported names. */
function trackAstryxImports() {
  const names = new Map();
  return {
    names,
    ImportDeclaration(node) {
      if (!ASTRYX_SOURCE.test(node.source.value)) return;
      for (const spec of node.specifiers) {
        const imported = spec.type === "ImportSpecifier" ? (spec.imported.name ?? spec.imported.value) : spec.local.name;
        names.set(spec.local.name, imported);
      }
    },
  };
}

/** The Astryx export a JSX element renders, or undefined. `<Foo.Bar>` counts as Foo's. */
function astryxComponent(names, nameNode) {
  let root = nameNode;
  while (root.type === "JSXMemberExpression") root = root.object;
  return root.type === "JSXIdentifier" ? names.get(root.name) : undefined;
}

const noStyleProps = {
  meta: {
    type: "problem",
    docs: { description: "Disallow className, style and xstyle props on Astryx components." },
    messages: {
      styleProp:
        "No `{{prop}}` on Astryx <{{component}}>: use its props, a theme change, or a layout component. An exception needs `// eslint-disable-next-line astryx/no-style-props -- <reason>`.",
    },
    schema: [],
  },
  create(context) {
    const imports = trackAstryxImports();
    return {
      ImportDeclaration: imports.ImportDeclaration,
      JSXOpeningElement(node) {
        const component = astryxComponent(imports.names, node.name);
        if (!component) return;
        for (const attr of node.attributes) {
          if (attr.type === "JSXAttribute" && STYLE_PROPS.test(attr.name.name)) {
            context.report({ node: attr, messageId: "styleProp", data: { prop: attr.name.name, component } });
          }
        }
      },
    };
  },
};

const noLayoutElements = {
  meta: {
    type: "problem",
    docs: { description: "Disallow raw div and span: Astryx layout and text components handle layout." },
    messages: {
      raw: "No raw <{{tag}}>: use VStack, HStack, Grid, Center or Text. An exception needs `// eslint-disable-next-line astryx/no-layout-elements -- <reason>`.",
    },
    schema: [],
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type === "JSXIdentifier" && (node.name.name === "div" || node.name.name === "span")) {
          context.report({ node, messageId: "raw", data: { tag: node.name.name } });
        }
      },
    };
  },
};

const weekStartsOn = {
  meta: {
    type: "problem",
    docs: { description: "Require weekStartsOn on Astryx calendars, which start on Sunday whatever the locale." },
    messages: {
      missing:
        "Astryx <{{component}}> starts weeks on Sunday in every locale: pass `weekStartsOn={weekStartsOn(locale)}` from @/lib/intl, or use DateField from @/components/form/fields.",
    },
    schema: [],
  },
  create(context) {
    const imports = trackAstryxImports();
    return {
      ImportDeclaration: imports.ImportDeclaration,
      JSXOpeningElement(node) {
        const component = astryxComponent(imports.names, node.name);
        if (!CALENDARS.has(component)) return;
        const hasProp = node.attributes.some(
          (attr) => attr.type === "JSXSpreadAttribute" || attr.name.name === "weekStartsOn",
        );
        if (!hasProp) context.report({ node, messageId: "missing", data: { component } });
      },
    };
  },
};

const globalsCssFirst = {
  meta: {
    type: "problem",
    docs: { description: "Require the root layout to import globals.css before anything else." },
    messages: {
      notFirst:
        "Import \"./globals.css\" first. Anything imported before it that pulls in Astryx CSS breaks the @layer order, and Tailwind preflight then strips every Button's background, padding and radius.",
    },
    schema: [],
  },
  create(context) {
    return {
      Program(program) {
        const first = program.body.find((node) => node.type === "ImportDeclaration" && node.importKind !== "type");
        if (!first || first.source.value !== "./globals.css") {
          context.report({ node: first ?? program, messageId: "notFirst" });
        }
      },
    };
  },
};

const DIRECTIVE = /^\s*eslint-disable(-next-line|-line)?\s+([^]*)$/;

const disableNeedsReason = {
  meta: {
    type: "problem",
    docs: { description: "Allow astryx/* exceptions only as eslint-disable-next-line with a reason." },
    messages: {
      form: "Disable an astryx/* rule only with `// eslint-disable-next-line <rule> -- <reason>`, one line at a time.",
      reason: "Say why: `// eslint-disable-next-line {{rules}} -- <reason>`.",
    },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          const match = DIRECTIVE.exec(comment.value);
          if (!match) continue;
          const [rules, reason] = match[2].split(/\s--\s/);
          if (!/\bastryx\//.test(rules)) continue;
          if (match[1] !== "-next-line") context.report({ loc: comment.loc, messageId: "form" });
          else if (!reason?.trim()) context.report({ loc: comment.loc, messageId: "reason", data: { rules: rules.trim() } });
        }
      },
    };
  },
};

const plugin = {
  meta: { name: "astryx-local" },
  rules: {
    "no-style-props": noStyleProps,
    "no-layout-elements": noLayoutElements,
    "week-starts-on": weekStartsOn,
    "globals-css-first": globalsCssFirst,
    "disable-needs-reason": disableNeedsReason,
  },
};

export default plugin;
