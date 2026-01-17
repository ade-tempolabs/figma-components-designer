figma.showUI(__html__, { width: 520, height: 680, themeColors: true });

// Helper functions to describe visual properties for AI context
function describeFills(fills: readonly Paint[]): string {
  const visible = fills.filter((f) => f.visible !== false);
  if (visible.length === 0) return "none";

  return visible
    .map((fill) => {
      if (fill.type === "SOLID") {
        const { r, g, b } = fill.color;
        const hex =
          "#" +
          [r, g, b]
            .map((c) =>
              Math.round(c * 255)
                .toString(16)
                .padStart(2, "0")
            )
            .join("");
        const opacity =
          fill.opacity !== undefined && fill.opacity !== 1
            ? ` ${Math.round(fill.opacity * 100)}%`
            : "";
        return `solid ${hex}${opacity}`;
      }
      if (fill.type === "GRADIENT_LINEAR") return "linear-gradient";
      if (fill.type === "GRADIENT_RADIAL") return "radial-gradient";
      if (fill.type === "IMAGE") return "image";
      return fill.type.toLowerCase();
    })
    .join(", ");
}

function describeStrokes(
  strokes: readonly Paint[],
  weight: number | PluginAPI["mixed"]
): string {
  const visible = strokes.filter((s) => s.visible !== false);
  if (visible.length === 0) return "none";

  const weightStr = typeof weight === "number" ? `${weight}px` : "mixed";
  return visible
    .map((stroke) => {
      if (stroke.type === "SOLID") {
        const { r, g, b } = stroke.color;
        const hex =
          "#" +
          [r, g, b]
            .map((c) =>
              Math.round(c * 255)
                .toString(16)
                .padStart(2, "0")
            )
            .join("");
        return `${weightStr} solid ${hex}`;
      }
      return `${weightStr} ${stroke.type.toLowerCase()}`;
    })
    .join(", ");
}

function describeEffects(effects: readonly Effect[]): string {
  const visible = effects.filter((e) => e.visible !== false);
  if (visible.length === 0) return "none";

  return visible
    .map((effect) => {
      if (effect.type === "DROP_SHADOW") {
        return `drop-shadow(${effect.offset.x}px ${effect.offset.y}px ${effect.radius}px)`;
      }
      if (effect.type === "INNER_SHADOW") {
        return `inner-shadow(${effect.offset.x}px ${effect.offset.y}px ${effect.radius}px)`;
      }
      if (effect.type === "LAYER_BLUR") {
        return `blur(${effect.radius}px)`;
      }
      if (effect.type === "BACKGROUND_BLUR") {
        return `backdrop-blur(${effect.radius}px)`;
      }
      return effect.type.toLowerCase();
    })
    .join(", ");
}

// Helper to extract node info for context
async function getNodeInfo(node: SceneNode) {
  const info: {
    id: string;
    name: string;
    type: string;
    // Variant properties
    variantProperties?: { [key: string]: string } | null;
    componentSetName?: string;
    componentPropertyDefinitions?: object | null;
    childrenCount?: number;
    // Styling
    fills?: string;
    strokes?: string;
    effects?: string;
    opacity?: number;
    // Layout & sizing
    width?: number;
    height?: number;
    layoutMode?: string;
    paddingLeft?: number;
    paddingRight?: number;
    paddingTop?: number;
    paddingBottom?: number;
    itemSpacing?: number;
    counterAxisSpacing?: number;
    primaryAxisAlignItems?: string;
    counterAxisAlignItems?: string;
    // Hierarchy
    childrenNames?: string[];
    parentName?: string;
    // Description
    description?: string;
  } = {
    id: node.id,
    name: node.name,
    type: node.type,
  };

  // === VARIANT PROPERTIES ===
  if (node.type === "COMPONENT" || node.type === "COMPONENT_SET") {
    if ("variantProperties" in node && node.variantProperties) {
      info.variantProperties = node.variantProperties;
    }
  }

  if (node.type === "COMPONENT_SET") {
    const componentSet = node as ComponentSetNode;
    if (componentSet.componentPropertyDefinitions) {
      info.componentPropertyDefinitions = componentSet.componentPropertyDefinitions;
    }
    info.childrenCount = componentSet.children.length;
  }

  if (node.type === "INSTANCE") {
    const instance = node as InstanceNode;
    if (instance.variantProperties) {
      info.variantProperties = instance.variantProperties;
    }
    const mainComponent = await instance.getMainComponentAsync();
    if (mainComponent && mainComponent.parent && mainComponent.parent.type === "COMPONENT_SET") {
      info.componentSetName = mainComponent.parent.name;
    }
  }

  if (node.type === "COMPONENT" && node.parent && node.parent.type === "COMPONENT_SET") {
    info.componentSetName = node.parent.name;
  }

  // === STYLING ===
  if ("fills" in node && Array.isArray(node.fills)) {
    info.fills = describeFills(node.fills);
  }
  if ("strokes" in node && Array.isArray(node.strokes)) {
    info.strokes = describeStrokes(node.strokes, (node as GeometryMixin).strokeWeight);
  }
  if ("effects" in node && Array.isArray(node.effects)) {
    info.effects = describeEffects(node.effects);
  }
  if ("opacity" in node && node.opacity !== 1) {
    info.opacity = node.opacity;
  }

  // === LAYOUT & SIZING ===
  info.width = Math.round(node.width);
  info.height = Math.round(node.height);

  if ("layoutMode" in node && node.layoutMode !== "NONE") {
    const frame = node as FrameNode;
    info.layoutMode = frame.layoutMode;
    info.paddingLeft = frame.paddingLeft;
    info.paddingRight = frame.paddingRight;
    info.paddingTop = frame.paddingTop;
    info.paddingBottom = frame.paddingBottom;
    info.itemSpacing = frame.itemSpacing;
    if ("counterAxisSpacing" in frame && frame.counterAxisSpacing !== null) {
      info.counterAxisSpacing = frame.counterAxisSpacing;
    }
    info.primaryAxisAlignItems = frame.primaryAxisAlignItems;
    info.counterAxisAlignItems = frame.counterAxisAlignItems;
  }

  // === HIERARCHY ===
  if ("children" in node) {
    const parent = node as ChildrenMixin;
    if (parent.children.length > 0) {
      info.childrenNames = parent.children.slice(0, 10).map((c) => c.name);
      if (parent.children.length > 10) {
        info.childrenNames.push(`... and ${parent.children.length - 10} more`);
      }
    }
  }
  if (node.parent && node.parent.type !== "PAGE" && node.parent.type !== "DOCUMENT") {
    info.parentName = node.parent.name;
  }

  // === DESCRIPTION ===
  if (node.type === "COMPONENT" || node.type === "COMPONENT_SET") {
    const comp = node as ComponentNode | ComponentSetNode;
    if (comp.description) {
      info.description = comp.description;
    }
  }

  return info;
}

// Send initial selection
async function sendSelection() {
  const selection = figma.currentPage.selection;
  const nodes = await Promise.all(selection.map(getNodeInfo));
  figma.ui.postMessage({ type: "selection-change", nodes });
}

// Listen for selection changes
figma.on("selectionchange", sendSelection);

// Send initial selection on load
sendSelection();

const VARIABLE_COLLECTION_NAME = "Temoi Tokens";
const VARIABLE_MODE_LIGHT = "Light";
const VARIABLE_MODE_DARK = "Dark";

// System prompt is now in the worker with native Gemini tools

// ============================================
// DYNAMIC COMPONENT GENERATION TYPES & FUNCTIONS
// ============================================

interface NodeSpec {
  type: "frame" | "text" | "rectangle" | "ellipse" | "image" | "icon";
  name?: string;
  // Layout
  layout?: "horizontal" | "vertical" | "none";
  padding?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  gap?: number;
  alignMain?: "min" | "center" | "max" | "space-between";
  alignCross?: "min" | "center" | "max";
  // Size
  width?: number;
  height?: number;
  // Style
  fill?: string;
  stroke?: { color: string; width: number };
  cornerRadius?: number;
  opacity?: number;
  // Text specific
  text?: string;
  fontSize?: number;
  fontWeight?: "regular" | "medium" | "semibold" | "bold";
  textAlign?: "left" | "center" | "right";
  // Icon specific
  iconName?: string;
  iconLibrary?: string;
  // Children
  children?: NodeSpec[];
}

// Icon specification for import_icon intent
interface IconSpec {
  name: string;
  library: string;
  size: number;
  color: string | null;
}

const ICON_LIBRARIES = new Set([
  "lucide",
  "heroicons",
  "phosphor",
  "tabler",
  "feather",
  "material-symbols",
  "radix-icons",
]);

type InferredIconIntent =
  | {
      intent: "search_icons";
      reply: string;
      searchParams: { query: string; library: string; limit: number };
    }
  | {
      intent: "import_icon";
      reply: string;
      iconSpec: IconSpec;
    };

function normalizeIconLibrary(value: string | null | undefined): string {
  const normalized = String(value || "").toLowerCase().trim();
  if (ICON_LIBRARIES.has(normalized)) return normalized;
  return "lucide";
}

function clampIconLimit(limit: number | null | undefined, fallback: number = 10): number {
  const numeric = Number(limit);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(1, Math.min(Math.round(numeric), 50));
}

function extractLibraryFromText(text: string): string {
  const lower = text.toLowerCase();
  for (const lib of ICON_LIBRARIES) {
    if (lower.includes(lib)) return lib;
  }
  return "lucide";
}

function inferIconIntentFromText(text: string): InferredIconIntent | null {
  if (!text) return null;
  const library = normalizeIconLibrary(extractLibraryFromText(text));
  const searchPatterns = [
    /search(?:ing)? for ["']?([^"'\\n]+?)["']?\\s+icons?/i,
    /find(?:ing)? ["']?([^"'\\n]+?)["']?\\s+icons?/i,
    /icons? for ["']?([^"'\\n]+?)["']?/i,
  ];

  for (const pattern of searchPatterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const query = match[1].trim();
      if (query) {
        return {
          intent: "search_icons",
          reply: `Searching for "${query}" icons...`,
          searchParams: {
            query,
            library,
            limit: 10,
          },
        };
      }
    }
  }

  const importMatch = text.match(/import(?:ing)?\\s+(?:the\\s+)?["']?([^"'\\n]+?)["']?(?:\\s+icon|\\s+from|\\s*$)/i);
  if (importMatch && importMatch[1]) {
    const name = importMatch[1].trim();
    if (name) {
      return {
        intent: "import_icon",
        reply: `Importing ${name} icon...`,
        iconSpec: {
          name,
          library,
          size: 24,
          color: null,
        },
      };
    }
  }

  return null;
}

// Cached endpoint reference for icon fetching
let cachedEndpoint: string | null = null;

// Fetch icon SVG data from Iconify via our worker
async function fetchIconSvg(
  endpoint: string,
  iconName: string,
  library: string = "lucide"
): Promise<{ body: string; width: number; height: number } | null> {
  const normalizedLibrary = normalizeIconLibrary(library);
  const cleanedName = iconName.includes(":")
    ? iconName.split(":").slice(1).join(":")
    : iconName;
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "fetch_icons",
        icons: [cleanedName],
        prefix: normalizedLibrary,
      }),
    });

    const data = await response.json();
    if (data.success && data.icons && data.icons[cleanedName]) {
      return {
        body: data.icons[cleanedName].body,
        width: data.width || 24,
        height: data.height || 24,
      };
    }
    if (data && data.error) {
      console.error("Failed to fetch icon:", data.error);
    }
    return null;
  } catch (error) {
    console.error("Failed to fetch icon:", error);
    return null;
  }
}

// Search for icons using the Iconify search API via our worker
async function searchIcons(
  endpoint: string,
  query: string,
  library: string = "lucide",
  limit: number = 10
): Promise<Array<{ name: string; prefix: string; fullName: string }>> {
  const normalizedLibrary = normalizeIconLibrary(library);
  const normalizedLimit = clampIconLimit(limit, 10);
  const normalizedQuery = String(query || "").trim();
  if (!normalizedQuery) {
    throw new Error("Missing search query");
  }
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "search_icons",
        query: normalizedQuery,
        prefix: normalizedLibrary,
        limit: normalizedLimit,
      }),
    });

    const data = await response.json();
    if (data.success && data.results) {
      return data.results;
    }
    if (data && data.error) {
      throw new Error(data.error);
    }
    return [];
  } catch (error) {
    console.error("Failed to search icons:", error);
    throw error;
  }
}

// Create a Figma node from SVG data
function createIconFromSvg(
  svgBody: string,
  viewBoxWidth: number,
  viewBoxHeight: number,
  size: number,
  color?: string | null
): FrameNode {
  // Build full SVG with proper viewBox
  const fullSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBoxWidth} ${viewBoxHeight}" width="${size}" height="${size}">${svgBody}</svg>`;

  // Create node from SVG
  const svgNode = figma.createNodeFromSvg(fullSvg);
  svgNode.name = "Icon";

  // Apply color if specified
  if (color) {
    const parsedColor = parseColorString(color);
    if (parsedColor) {
      // Apply color to all vector children
      const applyColorToChildren = (node: SceneNode) => {
        if ("fills" in node) {
          const fills = node.fills as Paint[];
          if (fills && fills.length > 0) {
            node.fills = [{ type: "SOLID", color: parsedColor }];
          }
        }
        if ("strokes" in node) {
          const strokes = node.strokes as Paint[];
          if (strokes && strokes.length > 0) {
            node.strokes = [{ type: "SOLID", color: parsedColor }];
          }
        }
        if ("children" in node) {
          (node as ChildrenMixin).children.forEach(applyColorToChildren);
        }
      };
      applyColorToChildren(svgNode);
    }
  }

  return svgNode;
}

// Import an icon and add it to the current page
async function importIcon(
  endpoint: string,
  spec: IconSpec
): Promise<FrameNode | null> {
  let library = normalizeIconLibrary(spec.library);
  let name = spec.name;
  if (name.includes(":")) {
    const parts = name.split(":");
    const maybeLibrary = normalizeIconLibrary(parts[0]);
    if (maybeLibrary !== "lucide" || library === "lucide") {
      library = maybeLibrary;
    }
    name = parts.slice(1).join(":");
  }

  const iconData = await fetchIconSvg(endpoint, name, library);
  if (!iconData) {
    return null;
  }

  const iconNode = createIconFromSvg(
    iconData.body,
    iconData.width,
    iconData.height,
    spec.size,
    spec.color
  );
  iconNode.name = `${library}:${name}`;

  // Position at center of viewport
  const viewport = figma.viewport;
  iconNode.x = viewport.center.x - spec.size / 2;
  iconNode.y = viewport.center.y - spec.size / 2;

  figma.currentPage.appendChild(iconNode);
  figma.currentPage.selection = [iconNode];
  figma.viewport.scrollAndZoomIntoView([iconNode]);

  return iconNode;
}

interface VariantDef {
  name: string;
  values: string[];
  affectsLayout?: boolean;
}

interface ComponentSpec {
  name: string;
  description?: string;
  variants?: VariantDef[];
  baseStructure: NodeSpec;
  variantStyles?: { [key: string]: Partial<NodeSpec> };
}

// Parse color string (hex, hsl, or token reference)
function parseColorString(colorStr: string): { r: number; g: number; b: number } | null {
  if (!colorStr) return null;

  // Check if it's a token reference (--token-name)
  if (colorStr.startsWith("--")) {
    // Try to find in default tokens
    const tokenName = colorStr.slice(2);
    const defaultValue = DEFAULT_TOKEN_VALUES[tokenName];
    if (defaultValue) {
      const parsed = parseColor(defaultValue);
      if (parsed) return { r: parsed.r, g: parsed.g, b: parsed.b };
    }
    // Default fallback
    return { r: 0.5, g: 0.5, b: 0.5 };
  }

  // Try parsing as hex, hsl, or rgb
  const parsed = parseColor(colorStr);
  if (parsed) return { r: parsed.r, g: parsed.g, b: parsed.b };

  return null;
}

// Build a Figma node from a NodeSpec
async function buildNode(spec: NodeSpec, parent?: FrameNode | ComponentNode): Promise<SceneNode> {
  let node: SceneNode;

  switch (spec.type) {
    case "text": {
      const textNode = figma.createText();
      textNode.characters = spec.text || "Text";
      textNode.fontSize = spec.fontSize || 14;

      // Set font weight
      const fontStyle = spec.fontWeight === "bold" ? "Bold" :
                        spec.fontWeight === "semibold" ? "SemiBold" :
                        spec.fontWeight === "medium" ? "Medium" : "Regular";
      textNode.fontName = { family: "Inter", style: fontStyle };

      textNode.textAutoResize = "WIDTH_AND_HEIGHT";

      if (spec.textAlign) {
        textNode.textAlignHorizontal = spec.textAlign.toUpperCase() as "LEFT" | "CENTER" | "RIGHT";
      }

      if (spec.fill) {
        const color = parseColorString(spec.fill);
        if (color) {
          textNode.fills = [{ type: "SOLID", color }];
        }
      }

      node = textNode;
      break;
    }

    case "rectangle": {
      const rect = figma.createRectangle();
      if (spec.width) rect.resize(spec.width, spec.height || spec.width);
      if (spec.cornerRadius) rect.cornerRadius = spec.cornerRadius;

      if (spec.fill) {
        const color = parseColorString(spec.fill);
        if (color) {
          rect.fills = [{ type: "SOLID", color }];
        }
      } else {
        rect.fills = [{ type: "SOLID", color: { r: 0.9, g: 0.9, b: 0.9 } }];
      }

      if (spec.stroke) {
        const strokeColor = parseColorString(spec.stroke.color);
        if (strokeColor) {
          rect.strokes = [{ type: "SOLID", color: strokeColor }];
          rect.strokeWeight = spec.stroke.width || 1;
        }
      }

      node = rect;
      break;
    }

    case "ellipse": {
      const ellipse = figma.createEllipse();
      if (spec.width) ellipse.resize(spec.width, spec.height || spec.width);

      if (spec.fill) {
        const color = parseColorString(spec.fill);
        if (color) {
          ellipse.fills = [{ type: "SOLID", color }];
        }
      } else {
        ellipse.fills = [{ type: "SOLID", color: { r: 0.9, g: 0.9, b: 0.9 } }];
      }

      node = ellipse;
      break;
    }

    case "image": {
      // Create a placeholder rectangle for images
      const imgPlaceholder = figma.createRectangle();
      imgPlaceholder.resize(spec.width || 100, spec.height || 100);
      imgPlaceholder.fills = [{ type: "SOLID", color: { r: 0.85, g: 0.85, b: 0.85 } }];
      if (spec.cornerRadius) imgPlaceholder.cornerRadius = spec.cornerRadius;
      node = imgPlaceholder;
      break;
    }

    case "icon": {
      // Try to fetch and create a real SVG icon
      const iconName = spec.iconName || "circle";
      const iconLibrary = spec.iconLibrary || "lucide";
      const iconSize = spec.width || 24;

      if (cachedEndpoint) {
        const iconData = await fetchIconSvg(cachedEndpoint, iconName, iconLibrary);
        if (iconData) {
          const iconNode = createIconFromSvg(
            iconData.body,
            iconData.width,
            iconData.height,
            iconSize,
            spec.fill
          );
          iconNode.name = spec.name || `${iconLibrary}:${iconName}`;
          node = iconNode;
          break;
        }
      }

      // Fallback: create a placeholder if icon fetch fails
      const iconPlaceholder = figma.createRectangle();
      iconPlaceholder.resize(iconSize, iconSize);
      iconPlaceholder.cornerRadius = Math.max(2, Math.round(iconSize / 4));
      if (spec.fill) {
        const color = parseColorString(spec.fill);
        if (color) {
          iconPlaceholder.fills = [{ type: "SOLID", color }];
        }
      } else {
        iconPlaceholder.fills = [{ type: "SOLID", color: { r: 0.6, g: 0.6, b: 0.6 } }];
      }
      node = iconPlaceholder;
      break;
    }

    case "frame":
    default: {
      const frame = figma.createFrame();

      // Layout
      if (spec.layout && spec.layout !== "none") {
        frame.layoutMode = spec.layout === "horizontal" ? "HORIZONTAL" : "VERTICAL";
        frame.primaryAxisSizingMode = "AUTO";
        frame.counterAxisSizingMode = "AUTO";

        // Alignment
        if (spec.alignMain) {
          const mainMap = { min: "MIN", center: "CENTER", max: "MAX", "space-between": "SPACE_BETWEEN" };
          frame.primaryAxisAlignItems = mainMap[spec.alignMain] as "MIN" | "CENTER" | "MAX" | "SPACE_BETWEEN";
        }
        if (spec.alignCross) {
          const crossMap = { min: "MIN", center: "CENTER", max: "MAX" };
          frame.counterAxisAlignItems = crossMap[spec.alignCross] as "MIN" | "CENTER" | "MAX";
        }

        // Gap
        if (spec.gap !== undefined) {
          frame.itemSpacing = spec.gap;
        }
      }

      // Padding
      if (spec.padding !== undefined) {
        frame.paddingTop = spec.padding;
        frame.paddingRight = spec.padding;
        frame.paddingBottom = spec.padding;
        frame.paddingLeft = spec.padding;
      }
      if (spec.paddingTop !== undefined) frame.paddingTop = spec.paddingTop;
      if (spec.paddingRight !== undefined) frame.paddingRight = spec.paddingRight;
      if (spec.paddingBottom !== undefined) frame.paddingBottom = spec.paddingBottom;
      if (spec.paddingLeft !== undefined) frame.paddingLeft = spec.paddingLeft;

      // Size
      if (spec.width && spec.height) {
        frame.resize(spec.width, spec.height);
      }

      // Corner radius
      if (spec.cornerRadius) {
        frame.cornerRadius = spec.cornerRadius;
      }

      // Fill
      if (spec.fill) {
        const color = parseColorString(spec.fill);
        if (color) {
          frame.fills = [{ type: "SOLID", color }];
        }
      } else {
        frame.fills = [];
      }

      // Stroke
      if (spec.stroke) {
        const strokeColor = parseColorString(spec.stroke.color);
        if (strokeColor) {
          frame.strokes = [{ type: "SOLID", color: strokeColor }];
          frame.strokeWeight = spec.stroke.width || 1;
        }
      }

      // Build children recursively
      if (spec.children && Array.isArray(spec.children)) {
        for (const childSpec of spec.children) {
          const childNode = await buildNode(childSpec, frame);
          frame.appendChild(childNode);
        }
      }

      node = frame;
      break;
    }
  }

  // Common properties
  if (spec.name) node.name = spec.name;
  if (spec.opacity !== undefined) node.opacity = spec.opacity;

  return node;
}

// Generate all combinations of variant values
function generateVariantCombinations(variants: VariantDef[]): Array<{ [key: string]: string }> {
  if (!variants || variants.length === 0) {
    return [{}];
  }

  const [first, ...rest] = variants;
  const restCombinations = generateVariantCombinations(rest);

  const combinations: Array<{ [key: string]: string }> = [];
  for (const value of first.values) {
    for (const restCombo of restCombinations) {
      combinations.push({ [first.name]: value, ...restCombo });
    }
  }

  return combinations;
}

// Apply variant-specific style overrides to a node spec
function applyVariantStyles(
  baseSpec: NodeSpec,
  variantCombo: { [key: string]: string },
  variantStyles: { [key: string]: Partial<NodeSpec> }
): NodeSpec {
  let result = { ...baseSpec };

  // Check each variant style key
  for (const [styleKey, styleOverrides] of Object.entries(variantStyles)) {
    // Parse the style key (e.g., "size=lg" or "variant=primary,state=hover")
    const conditions = styleKey.split(",").map((c) => c.trim().split("="));
    const matches = conditions.every(([key, value]) => variantCombo[key] === value);

    if (matches) {
      result = { ...result, ...styleOverrides };
      // Also apply to children if they exist
      if (result.children && styleOverrides.children) {
        result.children = result.children.map((child, i) => ({
          ...child,
          ...(styleOverrides.children?.[i] || {}),
        }));
      }
    }
  }

  return result;
}

// Create a component set from a ComponentSpec
async function createComponentFromSpec(spec: ComponentSpec): Promise<ComponentSetNode | ComponentNode> {
  const page = figma.currentPage;
  const components: ComponentNode[] = [];

  // Generate all variant combinations
  const combinations = generateVariantCombinations(spec.variants || []);

  // Position tracking
  let xOffset = 0;
  let yOffset = 0;
  const maxPerRow = 5;

  for (let i = 0; i < combinations.length; i++) {
    const combo = combinations[i];

    // Create a component for this variant
    const component = figma.createComponent();

    // Build the variant name string
    const variantParts = Object.entries(combo).map(([key, value]) => `${key}=${value}`);
    component.name = variantParts.length > 0 ? variantParts.join(", ") : "Default";

    // Apply variant-specific styles to base structure
    const styledSpec = applyVariantStyles(spec.baseStructure, combo, spec.variantStyles || {});

    // Build the component content
    const content = await buildNode(styledSpec, component);
    component.appendChild(content);

    // Position the component
    component.x = xOffset;
    component.y = yOffset;

    // Update position for next component
    xOffset += component.width + 20;
    if ((i + 1) % maxPerRow === 0) {
      xOffset = 0;
      yOffset += component.height + 20;
    }

    page.appendChild(component);
    components.push(component);
  }

  // Combine into variant set if there are multiple variants
  if (components.length > 1) {
    const componentSet = figma.combineAsVariants(components, page);
    componentSet.name = spec.name;
    if (spec.description) {
      componentSet.description = spec.description;
    }
    return componentSet;
  } else if (components.length === 1) {
    components[0].name = spec.name;
    if (spec.description) {
      components[0].description = spec.description;
    }
    return components[0];
  }

  // Fallback: create empty component
  const fallback = figma.createComponent();
  fallback.name = spec.name;
  return fallback;
}

// ============================================
// END DYNAMIC COMPONENT GENERATION
// ============================================

const BUTTON_VARIANTS = [
  "default",
  "secondary",
  "destructive",
  "outline",
  "ghost",
  "link",
];

const ICON_BUTTON_VARIANTS = [
  "default",
  "secondary",
  "destructive",
  "outline",
  "ghost",
];

const BUTTON_STATES = [
  "default",
  "hover",
  "pressed",
  "focus",
  "disabled",
  "loading",
];

const BUTTON_ICON_OPTIONS = ["none", "start", "end"];

const BUTTON_SIZES = {
  xs: { height: 32, paddingX: 12, gap: 6, fontSize: 12, icon: 12 },
  sm: { height: 36, paddingX: 14, gap: 6, fontSize: 13, icon: 14 },
  md: { height: 40, paddingX: 16, gap: 8, fontSize: 14, icon: 16 },
  lg: { height: 44, paddingX: 18, gap: 8, fontSize: 15, icon: 18 },
  xl: { height: 48, paddingX: 20, gap: 10, fontSize: 16, icon: 20 },
};

const ICON_BUTTON_SIZES = {
  sm: { size: 36, icon: 16 },
  md: { size: 40, icon: 18 },
  lg: { size: 44, icon: 20 },
};

const DEFAULT_TOKEN_VALUES = {
  background: "0 0% 100%",
  foreground: "222.2 84% 4.9%",
  primary: "222.2 47.4% 11.2%",
  "primary-foreground": "210 40% 98%",
  secondary: "210 40% 96.1%",
  "secondary-foreground": "222.2 47.4% 11.2%",
  muted: "210 40% 96.1%",
  "muted-foreground": "215.4 16.3% 46.9%",
  accent: "210 40% 96.1%",
  "accent-foreground": "222.2 47.4% 11.2%",
  destructive: "0 84.2% 60.2%",
  "destructive-foreground": "210 40% 98%",
  border: "214.3 31.8% 91.4%",
  input: "214.3 31.8% 91.4%",
  ring: "222.2 47.4% 11.2%",
};

const TOKEN_KEYS = Object.keys(DEFAULT_TOKEN_VALUES);

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function hslToRgb(h, s, l) {
  if (s === 0) {
    return { r: l, g: l, b: l };
  }

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;

  const hueToRgb = (pValue, qValue, t) => {
    let temp = t;
    if (temp < 0) temp += 1;
    if (temp > 1) temp -= 1;
    if (temp < 1 / 6) return pValue + (qValue - pValue) * 6 * temp;
    if (temp < 1 / 2) return qValue;
    if (temp < 2 / 3) return pValue + (qValue - pValue) * (2 / 3 - temp) * 6;
    return pValue;
  };

  return {
    r: hueToRgb(p, q, h + 1 / 3),
    g: hueToRgb(p, q, h),
    b: hueToRgb(p, q, h - 1 / 3),
  };
}

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
      default:
        h = 0;
    }

    h /= 6;
  }

  return { h, s, l };
}

function colorFromHsl(h, s, l) {
  const rgb = hslToRgb(h, s, l);
  return { h, s, l, r: rgb.r, g: rgb.g, b: rgb.b };
}

function colorFromRgb(r, g, b) {
  const hsl = rgbToHsl(r, g, b);
  return { h: hsl.h, s: hsl.s, l: hsl.l, r, g, b };
}

function adjustColor(color, deltaL) {
  return colorFromHsl(color.h, color.s, clamp(color.l + deltaL, 0, 1));
}

function parseColor(value) {
  if (!value) return null;
  const raw = value.trim();
  const hexMatch = raw.match(/^#([0-9a-f]{3}|[0-9a-f]{6})/i);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((ch) => ch + ch)
        .join("");
    }
    const num = parseInt(hex, 16);
    const r = ((num >> 16) & 255) / 255;
    const g = ((num >> 8) & 255) / 255;
    const b = (num & 255) / 255;
    return colorFromRgb(r, g, b);
  }

  const hslWrapped = raw.match(/hsl\(\s*([\d.]+)[,\s]+([\d.]+)%[,\s]+([\d.]+)%/i);
  const hslBare = raw.match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/);
  const hslMatch = hslWrapped || hslBare;
  if (hslMatch) {
    const h = parseFloat(hslMatch[1]) / 360;
    const s = parseFloat(hslMatch[2]) / 100;
    const l = parseFloat(hslMatch[3]) / 100;
    return colorFromHsl(h, s, l);
  }

  const rgbMatch = raw.match(/rgb\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)/i);
  if (rgbMatch) {
    const r = parseFloat(rgbMatch[1]) / 255;
    const g = parseFloat(rgbMatch[2]) / 255;
    const b = parseFloat(rgbMatch[3]) / 255;
    return colorFromRgb(r, g, b);
  }

  return null;
}

function extractBlock(text, selector) {
  const match = text.match(selector);
  if (!match) return "";
  return match[1] || "";
}

function parseTokenBlock(cssText) {
  const tokens = {};
  const source = cssText || "";
  const matcher = /--([a-zA-Z0-9-]+)\s*:\s*([^;]+);/g;
  let match = matcher.exec(source);
  while (match) {
    const key = match[1].trim();
    const value = match[2].trim();
    if (TOKEN_KEYS.includes(key)) {
      const color = parseColor(value);
      if (color) {
        tokens[key] = color;
      }
    }
    match = matcher.exec(source);
  }

  TOKEN_KEYS.forEach((key) => {
    if (!tokens[key]) {
      tokens[key] = parseColor(DEFAULT_TOKEN_VALUES[key]);
    }
  });

  return tokens;
}

function parseTokensByMode(cssText) {
  const raw = cssText || "";
  const rootBlock = extractBlock(raw, /:root\s*{([\s\S]*?)}/);
  const darkBlock = extractBlock(raw, /\.dark\s*{([\s\S]*?)}/);
  const lightSource = rootBlock || raw;
  const darkSource = darkBlock || rootBlock || raw;

  return {
    light: parseTokenBlock(lightSource),
    dark: parseTokenBlock(darkSource),
  };
}

function parseRadius(cssText) {
  const raw = cssText || "";
  const rootBlock = extractBlock(raw, /:root\s*{([\s\S]*?)}/) || raw;
  const match = rootBlock.match(/--radius\s*:\s*([^;]+);/);
  if (!match) return 8;
  const value = parseFloat(match[1].trim());
  if (Number.isNaN(value)) return 8;
  if (match[1].includes("rem")) return value * 16;
  return value;
}

function tryParseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (error) {
    return null;
  }
}

function normalizeAiResult(payload) {
  if (!payload) {
    return { intent: "reply", reply: "No response." };
  }

  if (typeof payload === "string") {
    const parsed = tryParseJson(payload);
    if (parsed) return normalizeAiResult(parsed);
    return { intent: "reply", reply: payload };
  }

  if (payload.intent || payload.reply) {
    const result: {
      intent: string;
      reply: string;
      options?: object;
      questions?: Array<{
        id: string;
        question: string;
        options?: string[];
        allowCustom?: boolean;
      }>;
      query?: string;
      url?: string;
      sources?: Array<{ title: string; url: string }>;
      searchQueries?: string[];
      componentSpec?: ComponentSpec;
      searchParams?: { query: string; library: string; limit: number };
      iconSpec?: IconSpec;
    } = {
      intent: payload.intent || "reply",
      reply: payload.reply || "Okay.",
      options: payload.options || {},
    };

    // Include questions for ask_clarification intent
    if (payload.questions && Array.isArray(payload.questions)) {
      result.questions = payload.questions;
    }

    // Include query for web_search intent
    if (payload.query) {
      result.query = payload.query;
    }

    // Include url for web_fetch intent
    if (payload.url) {
      result.url = payload.url;
    }

    // Include sources from Google Search grounding
    if (payload.sources && Array.isArray(payload.sources)) {
      result.sources = payload.sources;
    }

    // Include search queries from grounding
    if (payload.searchQueries && Array.isArray(payload.searchQueries)) {
      result.searchQueries = payload.searchQueries;
    }

    // Include componentSpec for create_component intent
    if (payload.componentSpec) {
      result.componentSpec = payload.componentSpec;
    }

    // Include searchParams for search_icons intent
    if (payload.searchParams) {
      result.searchParams = payload.searchParams;
    }

    // Include iconSpec for import_icon intent
    if (payload.iconSpec) {
      result.iconSpec = payload.iconSpec;
    }

    return result;
  }

  const candidates = payload && payload.candidates;
  const firstCandidate = Array.isArray(candidates) ? candidates[0] : null;
  const candidateContent = firstCandidate && firstCandidate.content;
  const candidateParts = candidateContent && candidateContent.parts;
  const firstPart = Array.isArray(candidateParts) ? candidateParts[0] : null;
  const candidateText = (firstPart && firstPart.text) || "";

  const choices = payload && payload.choices;
  const firstChoice = Array.isArray(choices) ? choices[0] : null;
  const choiceMessage = firstChoice && firstChoice.message;
  const choiceText = choiceMessage && choiceMessage.content;

  const outputText = payload && payload.output_text;
  const contentText = payload && payload.content;
  const resolvedText = candidateText || choiceText || outputText || contentText;

  if (resolvedText) {
    return normalizeAiResult(resolvedText);
  }

  return { intent: "reply", reply: "Unable to parse AI response." };
}

function formatError(error) {
  if (error instanceof Error) {
    return error.message;
  }
  if (error && typeof error === "object") {
    try {
      return JSON.stringify(error);
    } catch (err) {
      return String(error);
    }
  }
  return String(error);
}

function makePaint(color, opacity): SolidPaint {
  return {
    type: "SOLID",
    color: { r: color.r, g: color.g, b: color.b },
    opacity: typeof opacity === "number" ? opacity : 1,
  };
}

function makeTransparentPaint(): SolidPaint {
  return { type: "SOLID", color: { r: 0, g: 0, b: 0 }, opacity: 0 };
}

function makeVariablePaint(variable, fallbackColor, opacity) {
  const paint = makePaint(fallbackColor, opacity);
  return figma.variables.setBoundVariableForPaint(paint, "color", variable);
}

async function getOrCreateVariableCollection(name) {
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  const existing = collections.find((collection) => collection.name === name);
  return existing || figma.variables.createVariableCollection(name);
}

function ensureModes(collection) {
  const findMode = (name) =>
    collection.modes.find((mode) => mode.name.toLowerCase() === name.toLowerCase());

  let lightMode = findMode(VARIABLE_MODE_LIGHT);
  if (!lightMode) {
    const defaultModeId = collection.defaultModeId;
    collection.renameMode(defaultModeId, VARIABLE_MODE_LIGHT);
    lightMode = { modeId: defaultModeId, name: VARIABLE_MODE_LIGHT };
  }

  let darkMode = findMode(VARIABLE_MODE_DARK);
  if (!darkMode) {
    try {
      const darkModeId = collection.addMode(VARIABLE_MODE_DARK);
      darkMode = { modeId: darkModeId, name: VARIABLE_MODE_DARK };
    } catch (error) {
      darkMode = lightMode;
    }
  }

  return { lightModeId: lightMode.modeId, darkModeId: darkMode.modeId };
}

async function prepareTokenVariables(tokensByMode) {
  const collection = await getOrCreateVariableCollection(VARIABLE_COLLECTION_NAME);
  const modes = ensureModes(collection);
  const existing = await figma.variables.getLocalVariablesAsync("COLOR");
  const variables = new Map();

  existing.forEach((variable) => {
    if (variable.variableCollectionId === collection.id) {
      variables.set(variable.name, variable);
    }
  });

  const ensureColorVariable = (name, lightColor, darkColor) => {
    let variable = variables.get(name);
    if (!variable) {
      variable = figma.variables.createVariable(name, collection, "COLOR");
      variables.set(name, variable);
    }
    variable.setValueForMode(modes.lightModeId, {
      r: lightColor.r,
      g: lightColor.g,
      b: lightColor.b,
      a: 1,
    });
    variable.setValueForMode(modes.darkModeId, {
      r: darkColor.r,
      g: darkColor.g,
      b: darkColor.b,
      a: 1,
    });
    return variable;
  };

  TOKEN_KEYS.forEach((key) => {
    ensureColorVariable(key, tokensByMode.light[key], tokensByMode.dark[key]);
  });

  return {
    collection,
    modes,
    variables,
    ensureColorVariable,
  };
}

function resolveColorStyle(context, name, lightColor, darkColor) {
  const variable = context.ensureColorVariable(name, lightColor, darkColor);
  return makeVariablePaint(variable, lightColor, 1);
}

function resolveColorStyleWithOpacity(
  context: { ensureColorVariable: (name: string, lightColor: any, darkColor: any) => Variable },
  name: string,
  lightColor: { r: number; g: number; b: number; a?: number },
  darkColor: { r: number; g: number; b: number; a?: number },
  opacity: number
): SolidPaint {
  const variable = context.ensureColorVariable(name, lightColor, darkColor);
  return makeVariablePaint(variable, lightColor, opacity);
}

function getButtonStyle(variant, state, tokens, prefix) {
  const baseName = `${prefix}/${variant}/${state}`;
  let background = tokens.primary;
  let text = tokens["primary-foreground"] || tokens.foreground;
  let stroke = null;
  let strokeWeight = 0;
  const underline = variant === "link";

  if (variant === "secondary") {
    background = tokens.secondary;
    text = tokens["secondary-foreground"] || tokens.foreground;
  }

  if (variant === "destructive") {
    background = tokens.destructive;
    text = tokens["destructive-foreground"] || tokens.foreground;
  }

  if (variant === "outline") {
    background = null;
    text = tokens.foreground;
    stroke = tokens.border;
    strokeWeight = 1;
  }

  if (variant === "ghost") {
    background = null;
    text = tokens.foreground;
  }

  if (variant === "link") {
    background = null;
    text = tokens.primary;
  }

  if (state === "hover") {
    if (variant === "secondary" || variant === "outline" || variant === "ghost") {
      background = tokens.accent;
    } else if (variant === "link") {
      text = adjustColor(tokens.primary, -0.08);
    } else if (background) {
      background = adjustColor(background, -0.06);
    }
  }

  if (state === "pressed") {
    if (variant === "secondary" || variant === "outline" || variant === "ghost") {
      background = adjustColor(tokens.accent, -0.06);
    } else if (variant === "link") {
      text = adjustColor(tokens.primary, -0.12);
    } else if (background) {
      background = adjustColor(background, -0.1);
    }
  }

  if (state === "disabled") {
    text = tokens["muted-foreground"] || tokens.foreground;
    if (variant === "outline") {
      background = null;
      stroke = tokens.border;
      strokeWeight = 1;
    } else if (variant === "ghost" || variant === "link") {
      background = null;
    } else {
      background = tokens.muted;
    }
  }

  if (state === "focus") {
    stroke = tokens.ring;
    strokeWeight = 2;
  }

  return {
    background: background
      ? { name: `${baseName}/bg`, color: background }
      : null,
    text: { name: `${baseName}/text`, color: text },
    stroke:
      stroke && strokeWeight > 0
        ? { name: `${baseName}/stroke`, color: stroke }
        : null,
    strokeWeight,
    underline,
  };
}

function createTextLabel(text, size, paint, underline) {
  const label = figma.createText();
  label.fontName = { family: "Inter", style: "Medium" };
  label.fontSize = size.fontSize;
  label.characters = text;
  label.textAutoResize = "WIDTH_AND_HEIGHT";
  label.fills = [paint];
  label.textDecoration = underline ? "UNDERLINE" : "NONE";
  return label;
}

function createIcon(size, paint) {
  const icon = figma.createRectangle();
  icon.resize(size, size);
  icon.cornerRadius = Math.max(2, Math.round(size / 4));
  icon.fills = [paint];
  return icon;
}

function createSpinner(size, paint) {
  const spinner = figma.createEllipse();
  spinner.resize(size, size);
  spinner.fills = [];
  spinner.strokes = [paint];
  spinner.strokeWeight = 2;
  return spinner;
}

function styleButtonComponent(component, variant, sizeKey, state, iconPosition, context, radius) {
  const size = BUTTON_SIZES[sizeKey];
  const styleLight = getButtonStyle(variant, state, context.tokens.light, "button");
  const styleDark = getButtonStyle(variant, state, context.tokens.dark, "button");

  component.layoutMode = "HORIZONTAL";
  component.primaryAxisSizingMode = "AUTO";
  component.counterAxisSizingMode = "FIXED";
  component.primaryAxisAlignItems = "CENTER";
  component.counterAxisAlignItems = "CENTER";
  component.itemSpacing = size.gap;

  const paddingY = Math.max(6, Math.round((size.height - size.fontSize) / 2) - 2);
  component.paddingLeft = size.paddingX;
  component.paddingRight = size.paddingX;
  component.paddingTop = paddingY;
  component.paddingBottom = paddingY;
  component.cornerRadius = radius;
  component.resizeWithoutConstraints(100, size.height);

  if (styleLight.background && styleDark.background) {
    component.fills = [
      resolveColorStyle(
        context,
        styleLight.background.name,
        styleLight.background.color,
        styleDark.background.color
      ),
    ];
  } else {
    component.fills = [makeTransparentPaint()];
  }

  if (styleLight.stroke && styleDark.stroke) {
    component.strokes = [
      resolveColorStyle(
        context,
        styleLight.stroke.name,
        styleLight.stroke.color,
        styleDark.stroke.color
      ),
    ];
    component.strokeWeight = styleLight.strokeWeight;
    component.strokeAlign = "OUTSIDE";
  } else {
    component.strokes = [];
  }

  const textPaint = resolveColorStyle(
    context,
    styleLight.text.name,
    styleLight.text.color,
    styleDark.text.color
  );

  const label = createTextLabel("Button", size, textPaint, styleLight.underline);

  const iconSize = size.icon;
  const showSpinner = state === "loading";

  if (showSpinner) {
    component.appendChild(createSpinner(iconSize, textPaint));
  }

  if (iconPosition === "start") {
    component.appendChild(createIcon(iconSize, textPaint));
  }

  component.appendChild(label);

  if (iconPosition === "end") {
    component.appendChild(createIcon(iconSize, textPaint));
  }

  if (state === "disabled") {
    label.opacity = 0.7;
  }

  if (state === "loading") {
    label.opacity = 0.6;
  }
}

function styleIconButtonComponent(component, variant, sizeKey, state, context, radius) {
  const size = ICON_BUTTON_SIZES[sizeKey];
  const styleLight = getButtonStyle(variant, state, context.tokens.light, "icon-button");
  const styleDark = getButtonStyle(variant, state, context.tokens.dark, "icon-button");

  component.layoutMode = "HORIZONTAL";
  component.primaryAxisSizingMode = "FIXED";
  component.counterAxisSizingMode = "FIXED";
  component.primaryAxisAlignItems = "CENTER";
  component.counterAxisAlignItems = "CENTER";
  component.itemSpacing = 0;
  component.cornerRadius = radius;
  component.resizeWithoutConstraints(size.size, size.size);

  if (styleLight.background && styleDark.background) {
    component.fills = [
      resolveColorStyle(
        context,
        styleLight.background.name,
        styleLight.background.color,
        styleDark.background.color
      ),
    ];
  } else {
    component.fills = [makeTransparentPaint()];
  }

  if (styleLight.stroke && styleDark.stroke) {
    component.strokes = [
      resolveColorStyle(
        context,
        styleLight.stroke.name,
        styleLight.stroke.color,
        styleDark.stroke.color
      ),
    ];
    component.strokeWeight = styleLight.strokeWeight;
    component.strokeAlign = "OUTSIDE";
  } else {
    component.strokes = [];
  }

  const iconPaint = resolveColorStyle(
    context,
    styleLight.text.name,
    styleLight.text.color,
    styleDark.text.color
  );

  if (state === "loading") {
    component.appendChild(createSpinner(size.icon, iconPaint));
  } else {
    component.appendChild(createIcon(size.icon, iconPaint));
  }
}

function createButtonSet(page, context, radius) {
  const components = [];
  const sizes = Object.keys(BUTTON_SIZES);

  BUTTON_VARIANTS.forEach((variant, variantIndex) => {
    sizes.forEach((sizeKey, sizeIndex) => {
      BUTTON_STATES.forEach((state, stateIndex) => {
        BUTTON_ICON_OPTIONS.forEach((icon, iconIndex) => {
          const component = figma.createComponent();
          component.name = `variant=${variant}, size=${sizeKey}, state=${state}, icon=${icon}`;
          component.x = sizeIndex * 240;
          const rowIndex =
            variantIndex * BUTTON_STATES.length * BUTTON_ICON_OPTIONS.length +
            stateIndex * BUTTON_ICON_OPTIONS.length +
            iconIndex;
          component.y = rowIndex * 90;

          styleButtonComponent(component, variant, sizeKey, state, icon, context, radius);

          page.appendChild(component);
          components.push(component);
        });
      });
    });
  });

  const componentSet = figma.combineAsVariants(components, page);
  componentSet.name = "Button";
  return componentSet;
}

function createIconButtonSet(page, context, radius) {
  const components = [];
  const sizes = Object.keys(ICON_BUTTON_SIZES);

  ICON_BUTTON_VARIANTS.forEach((variant, variantIndex) => {
    sizes.forEach((sizeKey, sizeIndex) => {
      BUTTON_STATES.forEach((state, stateIndex) => {
        const component = figma.createComponent();
        component.name = `variant=${variant}, size=${sizeKey}, state=${state}`;
        component.x = sizeIndex * 140;
        const rowIndex = variantIndex * BUTTON_STATES.length + stateIndex;
        component.y = rowIndex * 90;

        styleIconButtonComponent(component, variant, sizeKey, state, context, radius);

        page.appendChild(component);
        components.push(component);
      });
    });
  });

  const componentSet = figma.combineAsVariants(components, page);
  componentSet.name = "IconButton";
  return componentSet;
}

function findVariantComponent(componentSet, name) {
  return componentSet.children.find(
    (child) => child.type === "COMPONENT" && child.name === name
  );
}

function createSpecSection(title, componentSet, variants, states, options) {
  const section = figma.createFrame();
  section.layoutMode = "VERTICAL";
  section.primaryAxisSizingMode = "AUTO";
  section.counterAxisSizingMode = "AUTO";
  section.itemSpacing = 12;

  const heading = figma.createText();
  heading.fontName = { family: "Inter", style: "Medium" };
  heading.fontSize = 16;
  heading.characters = title;
  heading.textAutoResize = "WIDTH_AND_HEIGHT";
  heading.fills = [options.headingPaint];
  section.appendChild(heading);

  variants.forEach((variant) => {
    const row = figma.createFrame();
    row.layoutMode = "HORIZONTAL";
    row.primaryAxisSizingMode = "AUTO";
    row.counterAxisSizingMode = "AUTO";
    row.itemSpacing = 12;
    row.counterAxisAlignItems = "CENTER";

    const label = figma.createText();
    label.fontName = { family: "Inter", style: "Regular" };
    label.fontSize = 12;
    label.characters = variant;
    label.textAutoResize = "WIDTH_AND_HEIGHT";
    label.fills = [options.labelPaint];
    row.appendChild(label);

    states.forEach((state) => {
      const name = options.icon
        ? `variant=${variant}, size=${options.size}, state=${state}, icon=${options.icon}`
        : `variant=${variant}, size=${options.size}, state=${state}`;
      const component = findVariantComponent(componentSet, name);
      if (!component) return;
      const instance = component.createInstance();
      row.appendChild(instance);
    });

    section.appendChild(row);
  });

  return section;
}

function buildSpecPage(page, buttonSet, iconButtonSet, context) {
  const backgroundPaint = resolveColorStyle(
    context,
    "background",
    context.tokens.light.background,
    context.tokens.dark.background
  );
  const headingPaint = resolveColorStyle(
    context,
    "foreground",
    context.tokens.light.foreground,
    context.tokens.dark.foreground
  );
  const labelPaint = resolveColorStyle(
    context,
    "muted-foreground",
    context.tokens.light["muted-foreground"],
    context.tokens.dark["muted-foreground"]
  );

  const specFrame = figma.createFrame();
  specFrame.layoutMode = "VERTICAL";
  specFrame.primaryAxisSizingMode = "AUTO";
  specFrame.counterAxisSizingMode = "AUTO";
  specFrame.itemSpacing = 32;
  specFrame.paddingTop = 32;
  specFrame.paddingBottom = 32;
  specFrame.paddingLeft = 32;
  specFrame.paddingRight = 32;
  specFrame.fills = [backgroundPaint];

  page.appendChild(specFrame);

  const buttonSection = createSpecSection(
    "Button",
    buttonSet,
    BUTTON_VARIANTS,
    BUTTON_STATES,
    {
      size: "md",
      icon: "none",
      headingPaint,
      labelPaint,
    }
  );

  specFrame.appendChild(buttonSection);

  if (iconButtonSet) {
    const iconSection = createSpecSection(
      "IconButton",
      iconButtonSet,
      ICON_BUTTON_VARIANTS,
      BUTTON_STATES,
      {
        size: "md",
        headingPaint,
        labelPaint,
      }
    );
    specFrame.appendChild(iconSection);
  }
}

function getOrCreatePage(name, clearExisting) {
  let page = figma.root.children.find((child) => child.type === "PAGE" && child.name === name);
  if (!page) {
    page = figma.createPage();
    page.name = name;
  }
  if (clearExisting) {
    page.children.slice().forEach((child) => child.remove());
  }
  return page;
}

async function loadFonts() {
  const fonts = [
    { family: "Inter", style: "Regular" },
    { family: "Inter", style: "Medium" },
    { family: "Inter", style: "SemiBold" },
    { family: "Inter", style: "Bold" },
  ];

  for (const font of fonts) {
    try {
      await figma.loadFontAsync(font);
    } catch (e) {
      // Font may not be available, continue with others
    }
  }
}

async function generateComponents(tokensText, options) {
  figma.ui.postMessage({ type: "status", message: "Loading fonts..." });
  await loadFonts();

  figma.ui.postMessage({ type: "status", message: "Loading pages..." });
  await figma.loadAllPagesAsync();

  figma.ui.postMessage({ type: "status", message: "Parsing tokens..." });
  const tokensByMode = parseTokensByMode(tokensText || "");
  const radius = parseRadius(tokensText || "");

  figma.ui.postMessage({ type: "status", message: "Syncing variables..." });
  const variableContext = await prepareTokenVariables(tokensByMode);

  figma.ui.postMessage({ type: "status", message: "Preparing pages..." });
  const componentPage = getOrCreatePage("Tempo Components", options.clearPages);
  const specPage = options.generateSpecs
    ? getOrCreatePage("Tempo Specs", options.clearPages)
    : null;

  figma.ui.postMessage({ type: "status", message: "Creating Button variants..." });
  const context = {
    tokens: tokensByMode,
    ensureColorVariable: variableContext.ensureColorVariable,
  };

  const buttonSet = createButtonSet(componentPage, context, radius);
  buttonSet.x = 0;
  buttonSet.y = 0;

  let iconButtonSet = null;
  if (options.includeIconButton) {
    figma.ui.postMessage({ type: "status", message: "Creating IconButton variants..." });
    iconButtonSet = createIconButtonSet(componentPage, context, radius);
    iconButtonSet.x = buttonSet.x + buttonSet.width + 200;
    iconButtonSet.y = 0;
  }

  if (specPage) {
    figma.ui.postMessage({ type: "status", message: "Generating spec page..." });
    buildSpecPage(specPage, buttonSet, iconButtonSet, context);
  }

  await figma.setCurrentPageAsync(componentPage);
  figma.ui.postMessage({ type: "done", message: "Done. Components created." });
}

// Request AI with conversation history
async function requestAiWithHistory(
  endpoint: string,
  prompt: string,
  conversationHistory: Array<{ role: string; content: string }>,
  context: object
) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: [{ role: "user", content: prompt }],
      conversationHistory,
      context,
    }),
  });

  const text = await response.text();
  const parsed = tryParseJson(text);
  if (parsed) return normalizeAiResult(parsed);
  return normalizeAiResult(text);
}

figma.ui.onmessage = async (msg) => {
  if (msg.type === "generate-default-button") {
    try {
      await generateDefaultButton(msg.tokensText, msg.options || {});
    } catch (error) {
      figma.ui.postMessage({
        type: "status",
        message: `Error: ${formatError(error)}`,
      });
    }
  }

  if (msg.type === "generate-button-v2") {
    try {
      await generateButtonV2();
    } catch (error) {
      figma.ui.postMessage({
        type: "status",
        message: `Error: ${formatError(error)}`,
      });
    }
  }

  if (msg.type === "validate-selection") {
    try {
      const report = await validateCurrentSelection();
      figma.ui.postMessage({
        type: "ai-response",
        reply: report,
        intent: "reply",
      });
      figma.ui.postMessage({ type: "done", message: "Review complete." });
    } catch (error) {
      figma.ui.postMessage({
        type: "status",
        message: `Error: ${formatError(error)}`,
      });
    }
  }

  if (msg.type === "generate-components") {
    try {
      await generateComponents(msg.tokensText, msg.options);
    } catch (error) {
      figma.ui.postMessage({
        type: "status",
        message: `Error: ${formatError(error)}`,
      });
    }
  }

  if (msg.type === "ai-request") {
    try {
      if (!msg.endpoint) {
        figma.ui.postMessage({ type: "ai-response", reply: "Missing AI endpoint." });
        return;
      }
      figma.ui.postMessage({ type: "status", message: "Calling AI..." });

      const conversationHistory = msg.conversationHistory || [];
      const aiResult = await requestAiWithHistory(
        msg.endpoint,
        msg.prompt,
        conversationHistory,
        {
          tokensText: msg.tokensText,
          options: msg.options,
        }
      );

      const inferredIconIntent =
        aiResult.intent === "reply"
          ? inferIconIntentFromText(aiResult.reply || "") ||
            inferIconIntentFromText(msg.prompt || "")
          : null;

      // Handle ask_clarification intent
      if (aiResult.intent === "ask_clarification") {
        figma.ui.postMessage({
          type: "ai-response",
          reply: aiResult.reply,
          intent: aiResult.intent,
          questions: aiResult.questions,
        });
        return;
      }

      // Fallback: infer icon search/import when AI returns only text
      if (inferredIconIntent?.intent === "search_icons") {
        figma.ui.postMessage({ type: "status", message: "Searching for icons..." });

        try {
          const results = await searchIcons(
            msg.endpoint,
            inferredIconIntent.searchParams.query,
            inferredIconIntent.searchParams.library,
            inferredIconIntent.searchParams.limit
          );

          figma.ui.postMessage({
            type: "ai-response",
            reply: inferredIconIntent.reply || aiResult.reply,
            intent: inferredIconIntent.intent,
            iconSearchResults: results,
            searchParams: inferredIconIntent.searchParams,
          });
        } catch (error) {
          figma.ui.postMessage({
            type: "ai-response",
            reply: `Error searching icons: ${formatError(error)}`,
          });
        }
        return;
      }

      if (inferredIconIntent?.intent === "import_icon") {
        figma.ui.postMessage({
          type: "ai-response",
          reply: inferredIconIntent.reply || aiResult.reply,
          intent: inferredIconIntent.intent,
        });

        try {
          figma.ui.postMessage({ type: "status", message: `Importing ${inferredIconIntent.iconSpec.name} icon...` });

          const iconNode = await importIcon(msg.endpoint, inferredIconIntent.iconSpec);

          if (iconNode) {
            figma.ui.postMessage({
              type: "done",
              message: `Done. ${inferredIconIntent.iconSpec.library}:${inferredIconIntent.iconSpec.name} icon imported.`,
            });
          } else {
            figma.ui.postMessage({
              type: "status",
              message: `Could not find icon "${inferredIconIntent.iconSpec.name}" in ${inferredIconIntent.iconSpec.library} library.`,
            });
          }
        } catch (error) {
          figma.ui.postMessage({
            type: "status",
            message: `Error importing icon: ${formatError(error)}`,
          });
        }
        return;
      }

      // Handle create_component intent - dynamic component generation
      if (aiResult.intent === "create_component" && aiResult.componentSpec) {
        // Cache endpoint for icon fetching in buildNode
        cachedEndpoint = msg.endpoint;

        figma.ui.postMessage({
          type: "ai-response",
          reply: aiResult.reply,
          intent: aiResult.intent,
          sources: aiResult.sources,
        });

        try {
          figma.ui.postMessage({ type: "status", message: "Loading fonts..." });
          await loadFonts();

          figma.ui.postMessage({ type: "status", message: `Creating ${aiResult.componentSpec.name}...` });
          const component = await createComponentFromSpec(aiResult.componentSpec);

          figma.ui.postMessage({
            type: "done",
            message: `Done. ${aiResult.componentSpec.name} created with ${aiResult.componentSpec.variants?.length || 0} variant properties.`,
          });
        } catch (error) {
          figma.ui.postMessage({
            type: "status",
            message: `Error creating component: ${formatError(error)}`,
          });
        }
        return;
      }

      // Handle search_icons intent - search for icons and present options to user
      if (aiResult.intent === "search_icons" && aiResult.searchParams) {
        figma.ui.postMessage({ type: "status", message: "Searching for icons..." });

        try {
          const results = await searchIcons(
            msg.endpoint,
            aiResult.searchParams.query,
            aiResult.searchParams.library,
            aiResult.searchParams.limit
          );

          // Send results back to UI for display
          figma.ui.postMessage({
            type: "ai-response",
            reply: aiResult.reply,
            intent: aiResult.intent,
            iconSearchResults: results,
            searchParams: aiResult.searchParams,
          });
        } catch (error) {
          figma.ui.postMessage({
            type: "ai-response",
            reply: `Error searching icons: ${formatError(error)}`,
          });
        }
        return;
      }

      // Handle import_icon intent - import a specific icon
      if (aiResult.intent === "import_icon" && aiResult.iconSpec) {
        figma.ui.postMessage({
          type: "ai-response",
          reply: aiResult.reply,
          intent: aiResult.intent,
        });

        try {
          figma.ui.postMessage({ type: "status", message: `Importing ${aiResult.iconSpec.name} icon...` });

          const iconNode = await importIcon(msg.endpoint, aiResult.iconSpec);

          if (iconNode) {
            figma.ui.postMessage({
              type: "done",
              message: `Done. ${aiResult.iconSpec.library}:${aiResult.iconSpec.name} icon imported.`,
            });
          } else {
            figma.ui.postMessage({
              type: "status",
              message: `Could not find icon "${aiResult.iconSpec.name}" in ${aiResult.iconSpec.library} library.`,
            });
          }
        } catch (error) {
          figma.ui.postMessage({
            type: "status",
            message: `Error importing icon: ${formatError(error)}`,
          });
        }
        return;
      }

      // Handle standard reply or generate_components
      figma.ui.postMessage({
        type: "ai-response",
        reply: aiResult.reply,
        intent: aiResult.intent,
        options: aiResult.options,
        sources: aiResult.sources, // Grounding sources from Google Search
        searchQueries: aiResult.searchQueries,
      });

      if (aiResult.intent === "generate_components") {
        const mergedOptions = Object.assign({}, msg.options || {}, aiResult.options || {});
        await generateComponents(msg.tokensText, mergedOptions);
      }
    } catch (error) {
      figma.ui.postMessage({
        type: "ai-response",
        reply: `AI error: ${formatError(error)}`,
      });
    }
  }

  // Handle clarification response from user
  if (msg.type === "clarification-response") {
    try {
      if (!msg.endpoint) {
        figma.ui.postMessage({ type: "ai-response", reply: "Missing AI endpoint." });
        return;
      }

      figma.ui.postMessage({ type: "status", message: "Processing your answers..." });

      // Format user's answers as context
      let answersContext = "User provided the following answers to clarifying questions:\n";
      if (msg.answers && Array.isArray(msg.answers)) {
        msg.answers.forEach((answer) => {
          answersContext += `- ${answer.question}: ${answer.answer}\n`;
        });
      }

      const conversationHistory = msg.conversationHistory || [];
      const updatedHistory = [
        ...conversationHistory,
        { role: "user", content: answersContext },
      ];

      const aiResult = await requestAiWithHistory(
        msg.endpoint,
        "The user has answered your clarifying questions. Based on their answers, please continue helping them.",
        updatedHistory,
        { tokensText: msg.tokensText, options: msg.options }
      );

      figma.ui.postMessage({
        type: "ai-response",
        reply: aiResult.reply,
        intent: aiResult.intent,
        options: aiResult.options,
        questions: aiResult.questions,
        sources: aiResult.sources,
      });

      if (aiResult.intent === "generate_components") {
        const mergedOptions = Object.assign({}, msg.options || {}, aiResult.options || {});
        await generateComponents(msg.tokensText, mergedOptions);
      }
    } catch (error) {
      figma.ui.postMessage({
        type: "ai-response",
        reply: `AI error: ${formatError(error)}`,
      });
    }
  }

  if (msg.type === "close") {
    figma.closePlugin();
  }
};

// ============================================
// `default-button` (deterministic) generator
// ============================================

type RgbColor = { r: number; g: number; b: number };

function parseColorExtended(value: string): { color: RgbColor; opacity: number } | null {
  if (!value) return null;
  const raw = value.trim();

  if (raw === "transparent") return { color: { r: 0, g: 0, b: 0 }, opacity: 0 };
  if (raw === "white") return { color: { r: 1, g: 1, b: 1 }, opacity: 1 };
  if (raw === "black") return { color: { r: 0, g: 0, b: 0 }, opacity: 1 };

  const hexMatch = raw.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((ch) => ch + ch)
        .join("");
    }
    const num = parseInt(hex, 16);
    const r = ((num >> 16) & 255) / 255;
    const g = ((num >> 8) & 255) / 255;
    const b = (num & 255) / 255;
    return { color: { r, g, b }, opacity: 1 };
  }

  const rgbaMatch = raw.match(
    /^rgba\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/i
  );
  if (rgbaMatch) {
    const r = parseFloat(rgbaMatch[1]) / 255;
    const g = parseFloat(rgbaMatch[2]) / 255;
    const b = parseFloat(rgbaMatch[3]) / 255;
    const a = clamp(parseFloat(rgbaMatch[4]), 0, 1);
    return { color: { r, g, b }, opacity: a };
  }

  const rgbMatch = raw.match(
    /^rgb\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/i
  );
  if (rgbMatch) {
    const r = parseFloat(rgbMatch[1]) / 255;
    const g = parseFloat(rgbMatch[2]) / 255;
    const b = parseFloat(rgbMatch[3]) / 255;
    return { color: { r, g, b }, opacity: 1 };
  }

  // Fallback to existing HSL parser
  const hsl = parseColor(raw);
  if (hsl) return { color: { r: hsl.r, g: hsl.g, b: hsl.b }, opacity: 1 };

  return null;
}

function parseCssVarAssignments(blockText: string): Record<string, string> {
  const vars: Record<string, string> = {};
  const matcher = /--([a-zA-Z0-9-]+)\s*:\s*([^;]+);/g;
  let match = matcher.exec(blockText);
  while (match) {
    vars[match[1].trim()] = match[2].trim();
    match = matcher.exec(blockText);
  }
  return vars;
}

function extractAllBlocks(cssText: string, selector: RegExp): string[] {
  const blocks: string[] = [];
  const raw = cssText || "";
  const re = new RegExp(selector.source, selector.flags.includes("g") ? selector.flags : selector.flags + "g");
  let match = re.exec(raw);
  while (match) {
    blocks.push(match[1] || "");
    match = re.exec(raw);
  }
  return blocks;
}

function buildVarsByMode(cssText: string): { light: Record<string, string>; dark: Record<string, string> } {
  const raw = cssText || "";

  const rootBlocks = extractAllBlocks(raw, /:root\s*{([\s\S]*?)}/g);
  const lightBlocks = extractAllBlocks(raw, /\[data-theme="light"\][^{]*{([\s\S]*?)}/g);

  const rootVars = Object.assign({}, ...rootBlocks.map(parseCssVarAssignments));
  const lightVars = Object.assign({}, rootVars, ...lightBlocks.map(parseCssVarAssignments));

  return { dark: rootVars, light: lightVars };
}

function resolveVarInValue(
  value: string,
  vars: Record<string, string>,
  depth: number = 0
): string {
  if (!value) return value;
  if (depth > 12) return value;

  return value.replace(/var\(\s*--([a-zA-Z0-9-]+)\s*\)/g, (_m, varName) => {
    const next = vars[varName];
    if (!next) return `var(--${varName})`;
    return resolveVarInValue(next, vars, depth + 1);
  });
}

function getResolvedColorToken(
  tokenName: string,
  modeVars: Record<string, string>
): { color: RgbColor; opacity: number } | null {
  const raw = modeVars[tokenName];
  if (!raw) return null;
  const resolved = resolveVarInValue(raw, modeVars);
  return parseColorExtended(resolved);
}

function setFillsFromToken(
  node: GeometryMixin,
  tokenName: string,
  modeVars: { light: Record<string, string>; dark: Record<string, string> },
  context: { ensureColorVariable: (name: string, lightColor: any, darkColor: any) => Variable }
) {
  const light = getResolvedColorToken(tokenName, modeVars.light);
  const dark = getResolvedColorToken(tokenName, modeVars.dark);
  if (!light || !dark) {
    node.fills = [makeTransparentPaint()];
    return;
  }

  const paint = resolveColorStyleWithOpacity(
    context,
    tokenName,
    { ...light.color, a: 1 },
    { ...dark.color, a: 1 }
    ,
    Math.min(light.opacity, dark.opacity)
  );
  node.fills = [paint];
}

function setStrokesFromToken(
  node: GeometryMixin,
  tokenName: string,
  strokeWeight: number,
  modeVars: { light: Record<string, string>; dark: Record<string, string> },
  context: { ensureColorVariable: (name: string, lightColor: any, darkColor: any) => Variable }
) {
  const light = getResolvedColorToken(tokenName, modeVars.light);
  const dark = getResolvedColorToken(tokenName, modeVars.dark);
  if (!light || !dark) {
    node.strokes = [];
    node.strokeWeight = 0;
    return;
  }

  const paint = resolveColorStyleWithOpacity(
    context,
    tokenName,
    { ...light.color, a: 1 },
    { ...dark.color, a: 1 }
    ,
    Math.min(light.opacity, dark.opacity)
  );
  node.strokes = [paint];
  node.strokeWeight = strokeWeight;
  node.strokeAlign = "OUTSIDE";
}

function setTextFillFromToken(
  node: TextNode,
  tokenName: string,
  modeVars: { light: Record<string, string>; dark: Record<string, string> },
  context: { ensureColorVariable: (name: string, lightColor: any, darkColor: any) => Variable }
) {
  const light = getResolvedColorToken(tokenName, modeVars.light);
  const dark = getResolvedColorToken(tokenName, modeVars.dark);
  if (!light || !dark) return;

  const paint = resolveColorStyleWithOpacity(
    context,
    tokenName,
    { ...light.color, a: 1 },
    { ...dark.color, a: 1 }
    ,
    Math.min(light.opacity, dark.opacity)
  );
  node.fills = [paint];
}

function makeDefaultButtonIcon(size: number, paint: Paint): RectangleNode {
  const icon = figma.createRectangle();
  icon.name = "Icon";
  icon.resize(size, size);
  icon.cornerRadius = Math.max(2, Math.round(size / 4));
  icon.fills = [paint];
  return icon;
}

function makeDefaultButtonLabel(text: string, fontSize: number, paint: Paint): TextNode {
  const label = figma.createText();
  label.name = "Label";
  label.fontName = { family: "Inter", style: "Medium" };
  label.fontSize = fontSize;
  label.characters = text;
  label.textAutoResize = "WIDTH_AND_HEIGHT";
  label.fills = [paint];
  return label;
}

function getDefaultButtonTokens(type: string, state: string) {
  // Token names taken from the user's globals.css block (Tempo tokens).
  // These resolve via CSS var indirection (var(--neutral-800), etc).
  const disabled = state === "disabled";

  if (type === "primary") {
    if (disabled) {
      return { bg: "btn-disabled-bg", fg: "btn-disabled-fg", border: "btn-disabled-border" };
    }
    if (state === "hover") return { bg: "brand-600", fg: "neutral-0", border: "brand-600" };
    if (state === "pressed") return { bg: "brand-700", fg: "neutral-0", border: "brand-700" };
    return { bg: "brand-500", fg: "neutral-0", border: "brand-500" };
  }

  if (type === "secondary") {
    if (disabled) return { bg: "btn-secondary-bg-disabled", fg: "btn-secondary-fg-disabled", border: "btn-disabled-border" };
    if (state === "hover") return { bg: "btn-secondary-bg-hover", fg: "btn-secondary-fg", border: "btn-secondary-bg-hover" };
    if (state === "pressed") return { bg: "btn-secondary-bg-active", fg: "btn-secondary-fg", border: "btn-secondary-bg-active" };
    return { bg: "btn-secondary-bg", fg: "btn-secondary-fg", border: "btn-secondary-bg" };
  }

  if (type === "outline") {
    if (disabled) return { bg: "transparent", fg: "btn-tertiary-fg-disabled", border: "btn-tertiary-border-disabled" };
    if (state === "hover") return { bg: "btn-tertiary-bg-hover", fg: "btn-tertiary-fg", border: "btn-tertiary-border-hover" };
    if (state === "pressed") return { bg: "btn-tertiary-bg-active", fg: "btn-tertiary-fg", border: "btn-tertiary-border-hover" };
    return { bg: "transparent", fg: "btn-tertiary-fg", border: "btn-tertiary-border" };
  }

  // ghost
  if (disabled) return { bg: "transparent", fg: "btn-ghost-fg-disabled", border: "transparent" };
  if (state === "hover") return { bg: "btn-ghost-bg-hover", fg: "btn-ghost-fg-hover", border: "transparent" };
  if (state === "pressed") return { bg: "btn-ghost-bg-active", fg: "btn-ghost-fg-hover", border: "transparent" };
  return { bg: "transparent", fg: "btn-ghost-fg", border: "transparent" };
}

async function createDefaultButtonSet(
  page: PageNode,
  context: { tokens: any; ensureColorVariable: (name: string, lightColor: any, darkColor: any) => Variable },
  modeVars: { light: Record<string, string>; dark: Record<string, string> },
  radius: number
) {
  const components: ComponentNode[] = [];

  const sizes = {
    sm: { height: 32, paddingX: 12, gap: 8, fontSize: 12, icon: 14 },
    md: { height: 36, paddingX: 14, gap: 8, fontSize: 13, icon: 16 },
    lg: { height: 44, paddingX: 18, gap: 10, fontSize: 14, icon: 18 },
  } as const;

  const sizeKeys = Object.keys(sizes) as Array<keyof typeof sizes>;
  const states = ["default", "hover", "pressed", "disabled"];
  const types = ["primary", "secondary", "outline", "ghost"];
  const icons = ["none", "left", "right"];

  // Reuse stable paint for text/icon when we have to create placeholder before tokens are set
  const fallbackPaint: SolidPaint = { type: "SOLID", color: { r: 1, g: 1, b: 1 } };

  types.forEach((type, typeIndex) => {
    sizeKeys.forEach((sizeKey, sizeIndex) => {
      states.forEach((state, stateIndex) => {
        icons.forEach((icon, iconIndex) => {
          const component = figma.createComponent();
          component.name = `type=${type}, size=${sizeKey}, state=${state}, icon=${icon}`;

          component.layoutMode = "HORIZONTAL";
          component.primaryAxisSizingMode = "AUTO";
          component.counterAxisSizingMode = "FIXED";
          component.primaryAxisAlignItems = "CENTER";
          component.counterAxisAlignItems = "CENTER";

          const size = sizes[sizeKey];
          component.itemSpacing = size.gap;

          const paddingY = Math.max(6, Math.round((size.height - size.fontSize) / 2) - 2);
          component.paddingLeft = size.paddingX;
          component.paddingRight = size.paddingX;
          component.paddingTop = paddingY;
          component.paddingBottom = paddingY;
          component.cornerRadius = radius;
          component.resizeWithoutConstraints(120, size.height);

          const tokens = getDefaultButtonTokens(type, state);

          // Background & border
          if (tokens.bg === "transparent") {
            component.fills = [makeTransparentPaint()];
          } else {
            setFillsFromToken(component, tokens.bg, modeVars, context);
          }

          if (type === "outline") {
            setStrokesFromToken(component, tokens.border, 1, modeVars, context);
          } else if (type === "primary" || type === "secondary") {
            // No visible border
            component.strokes = [];
          } else {
            component.strokes = [];
          }

          // Label + icons
          const label = makeDefaultButtonLabel("Button", size.fontSize, fallbackPaint);
          const fgPaint = resolveColorStyle(
            context,
            tokens.fg,
            // default fallbacks if token isn't found (still create something usable)
            { r: 1, g: 1, b: 1, a: 1 },
            { r: 1, g: 1, b: 1, a: 1 }
          );
          label.fills = [fgPaint];
          setTextFillFromToken(label, tokens.fg, modeVars, context);

          if (icon === "left") {
            component.appendChild(makeDefaultButtonIcon(size.icon, label.fills[0]));
          }
          component.appendChild(label);
          if (icon === "right") {
            component.appendChild(makeDefaultButtonIcon(size.icon, label.fills[0]));
          }

          // Position grid
          component.x = sizeIndex * 240;
          const rowIndex = typeIndex * states.length * icons.length + stateIndex * icons.length + iconIndex;
          component.y = rowIndex * 90;

          page.appendChild(component);
          components.push(component);
        });
      });
    });
  });

  const componentSet = figma.combineAsVariants(components, page);
  componentSet.name = "default-button";
  componentSet.description =
    "Fresh default-button: 144 variants (3 sizes × 4 states × 4 types × 3 icon positions). Count is not a state; label layer is cleanly named.";
  return componentSet;
}

async function generateDefaultButton(tokensText: string, options: { clearPages?: boolean }) {
  figma.ui.postMessage({ type: "status", message: "Loading fonts..." });
  await loadFonts();

  figma.ui.postMessage({ type: "status", message: "Loading pages..." });
  await figma.loadAllPagesAsync();

  figma.ui.postMessage({ type: "status", message: "Parsing tokens..." });
  const radius = parseRadius(tokensText || "");
  const cssVarsByMode = buildVarsByMode(tokensText || "");

  figma.ui.postMessage({ type: "status", message: "Syncing variables..." });
  // Keep existing token sync for shadcn keys, but allow on-demand variables for new tokens.
  const tokensByMode = parseTokensByMode(tokensText || "");
  const variableContext = await prepareTokenVariables(tokensByMode);
  const context = {
    tokens: tokensByMode,
    ensureColorVariable: variableContext.ensureColorVariable,
  };

  figma.ui.postMessage({ type: "status", message: "Preparing pages..." });
  const componentPage = getOrCreatePage("Tempo Components", options?.clearPages ?? false);

  figma.ui.postMessage({ type: "status", message: "Creating default-button variants..." });
  const set = await createDefaultButtonSet(componentPage, context, cssVarsByMode, radius);
  set.x = 0;
  set.y = 0;

  await figma.setCurrentPageAsync(componentPage);
  figma.ui.postMessage({ type: "done", message: "Done. default-button created (144 variants)." });
}

// ============================================
// BUTTON V2 - 6 VARIANTS × 6 TONES
// ============================================
// Variants: primary, secondary, tertiary, outline, link, classic
// Tones: brand, neutral, danger, success, warning, prime
// Sizes: xs, sm, md, lg
// States: default, hover, disabled, loading
// Icons: none, left, right
// ============================================

function getButtonV2Colors(variant: string, tone: string) {
  // Color mappings from React code
  const toneColors: Record<string, any> = {
    brand: {
      base: { r: 100/255, g: 72/255, b: 239/255 }, // --brand-500
      hover: { r: 88/255, g: 62/255, b: 210/255 }, // --brand-600
      active: { r: 76/255, g: 52/255, b: 181/255 }, // --brand-700
      soft: { r: 100/255, g: 72/255, b: 239/255, a: 0.12 },
      softHover: { r: 100/255, g: 72/255, b: 239/255, a: 0.18 },
      text: { r: 126/255, g: 102/255, b: 242/255 }, // --brand-400
      classicBg: { r: 88/255, g: 62/255, b: 210/255 },
      classicBgLight: { r: 100/255, g: 72/255, b: 239/255 },
      classicBorder: { r: 76/255, g: 52/255, b: 181/255 },
      outlineBorder: { r: 100/255, g: 72/255, b: 239/255, a: 0.2 },
    },
    neutral: {
      base: { r: 63/255, g: 63/255, b: 70/255 }, // --neutral-700
      hover: { r: 82/255, g: 82/255, b: 91/255 }, // --neutral-600
      active: { r: 113/255, g: 113/255, b: 122/255 }, // --neutral-500
      soft: { r: 135/255, g: 135/255, b: 141/255, a: 0.12 },
      softHover: { r: 135/255, g: 135/255, b: 141/255, a: 0.18 },
      text: { r: 212/255, g: 212/255, b: 216/255 }, // --neutral-300
      classicBg: { r: 82/255, g: 82/255, b: 91/255 },
      classicBgLight: { r: 113/255, g: 113/255, b: 122/255 },
      classicBorder: { r: 63/255, g: 63/255, b: 70/255 },
      outlineBorder: { r: 135/255, g: 135/255, b: 141/255, a: 0.2 },
    },
    danger: {
      base: { r: 220/255, g: 38/255, b: 38/255 }, // --danger-600
      hover: { r: 185/255, g: 28/255, b: 28/255 }, // --danger-700
      active: { r: 153/255, g: 27/255, b: 27/255 }, // --danger-800
      soft: { r: 239/255, g: 68/255, b: 68/255, a: 0.12 },
      softHover: { r: 239/255, g: 68/255, b: 68/255, a: 0.18 },
      text: { r: 248/255, g: 113/255, b: 113/255 }, // --danger-400
      classicBg: { r: 220/255, g: 38/255, b: 38/255 },
      classicBgLight: { r: 239/255, g: 68/255, b: 68/255 },
      classicBorder: { r: 185/255, g: 28/255, b: 28/255 },
      outlineBorder: { r: 239/255, g: 68/255, b: 68/255, a: 0.2 },
    },
    success: {
      base: { r: 22/255, g: 163/255, b: 74/255 }, // --success-600
      hover: { r: 21/255, g: 128/255, b: 61/255 }, // --success-700
      active: { r: 22/255, g: 101/255, b: 52/255 }, // --success-800
      soft: { r: 34/255, g: 197/255, b: 94/255, a: 0.12 },
      softHover: { r: 34/255, g: 197/255, b: 94/255, a: 0.18 },
      text: { r: 74/255, g: 222/255, b: 128/255 }, // --success-400
      classicBg: { r: 22/255, g: 163/255, b: 74/255 },
      classicBgLight: { r: 34/255, g: 197/255, b: 94/255 },
      classicBorder: { r: 21/255, g: 128/255, b: 61/255 },
      outlineBorder: { r: 34/255, g: 197/255, b: 94/255, a: 0.2 },
    },
    warning: {
      base: { r: 217/255, g: 119/255, b: 6/255 }, // --warning-600
      hover: { r: 180/255, g: 83/255, b: 9/255 }, // --warning-700
      active: { r: 146/255, g: 64/255, b: 14/255 }, // --warning-800
      soft: { r: 245/255, g: 158/255, b: 11/255, a: 0.12 },
      softHover: { r: 245/255, g: 158/255, b: 11/255, a: 0.18 },
      text: { r: 251/255, g: 191/255, b: 36/255 }, // --warning-500
      classicBg: { r: 217/255, g: 119/255, b: 6/255 },
      classicBgLight: { r: 245/255, g: 158/255, b: 11/255 },
      classicBorder: { r: 180/255, g: 83/255, b: 9/255 },
      outlineBorder: { r: 245/255, g: 158/255, b: 11/255, a: 0.2 },
    },
    prime: {
      base: { r: 100/255, g: 72/255, b: 239/255 },
      hover: { r: 88/255, g: 62/255, b: 210/255 },
      active: { r: 76/255, g: 52/255, b: 181/255 },
      soft: { r: 100/255, g: 72/255, b: 239/255, a: 0.12 },
      softHover: { r: 100/255, g: 72/255, b: 239/255, a: 0.18 },
      text: { r: 126/255, g: 102/255, b: 242/255 },
      classicBg: { r: 88/255, g: 62/255, b: 210/255 },
      classicBgLight: { r: 100/255, g: 72/255, b: 239/255 },
      classicBorder: { r: 76/255, g: 52/255, b: 181/255 },
      outlineBorder: { r: 100/255, g: 72/255, b: 239/255, a: 0.2 },
    },
  };

  return toneColors[tone];
}

function makeButtonV2Label(text: string, fontSize: number, fontWeight: string): TextNode {
  const label = figma.createText();
  label.name = "Label";
  label.fontName = { family: "Inter", style: fontWeight };
  label.fontSize = fontSize;
  label.characters = text;
  label.textAutoResize = "WIDTH_AND_HEIGHT";
  return label;
}

function makeButtonV2Icon(size: number): RectangleNode {
  const icon = figma.createRectangle();
  icon.name = "Icon";
  icon.resize(size, size);
  icon.cornerRadius = Math.max(2, Math.round(size / 4));
  return icon;
}

async function createButtonV2Set(
  page: PageNode
): Promise<ComponentSetNode> {
  const components: ComponentNode[] = [];

  // Size configurations from React code
  const sizes = {
    xs: { height: 28, paddingX: 8, fontSize: 12, iconSize: 14, gap: 4, fontWeight: "Medium", cornerRadius: 6 },
    sm: { height: 32, paddingX: 12, fontSize: 13, iconSize: 16, gap: 6, fontWeight: "Medium", cornerRadius: 6 },
    md: { height: 40, paddingX: 16, fontSize: 14, iconSize: 18, gap: 8, fontWeight: "Medium", cornerRadius: 6 },
    lg: { height: 48, paddingX: 24, fontSize: 15, iconSize: 20, gap: 8, fontWeight: "Semi Bold", cornerRadius: 8 },
  } as const;

  const variants = ["primary", "secondary", "tertiary", "outline", "link", "classic"];
  const tones = ["brand", "neutral", "danger", "success", "warning", "prime"];
  const sizeKeys = Object.keys(sizes) as Array<keyof typeof sizes>;
  const states = ["default", "hover", "disabled"];
  const icons = ["none", "left", "right"];

  let componentIndex = 0;

  for (const variant of variants) {
    for (const tone of tones) {
      for (const sizeKey of sizeKeys) {
        for (const state of states) {
          for (const iconPos of icons) {
            const component = figma.createComponent();
            component.name = `variant=${variant}, tone=${tone}, size=${sizeKey}, state=${state}, icon=${iconPos}`;

            const size = sizes[sizeKey];
            const colors = getButtonV2Colors(variant, tone);

            // Layout
            component.layoutMode = "HORIZONTAL";
            component.primaryAxisSizingMode = "AUTO";
            component.counterAxisSizingMode = "FIXED";
            component.primaryAxisAlignItems = "CENTER";
            component.counterAxisAlignItems = "CENTER";
            component.itemSpacing = size.gap;
            component.paddingLeft = size.paddingX;
            component.paddingRight = size.paddingX;
            component.paddingTop = (size.height - size.fontSize) / 2 - 2;
            component.paddingBottom = (size.height - size.fontSize) / 2 - 2;
            component.cornerRadius = size.cornerRadius;

            // Background fill based on variant
            if (variant === "primary") {
              const bgColor = state === "hover" ? colors.hover : state === "disabled" ? { ...colors.base, a: 0.5 } : colors.base;
              component.fills = [{ type: "SOLID", color: bgColor, opacity: bgColor.a !== undefined ? bgColor.a : 1 }];
            } else if (variant === "secondary") {
              const bgColor = state === "hover" ? colors.softHover : colors.soft;
              component.fills = [{ type: "SOLID", color: { r: bgColor.r, g: bgColor.g, b: bgColor.b }, opacity: bgColor.a || 0.12 }];
            } else if (variant === "tertiary" || variant === "link") {
              component.fills = [];
            } else if (variant === "outline") {
              component.fills = [];
              const borderColor = colors.outlineBorder;
              component.strokes = [{ type: "SOLID", color: { r: borderColor.r, g: borderColor.g, b: borderColor.b }, opacity: borderColor.a || 0.2 }];
              component.strokeWeight = 1;
            } else if (variant === "classic") {
              // Gradient from classicBorder (top) to classicBgLight (bottom)
              component.fills = [{
                type: "GRADIENT_LINEAR",
                gradientTransform: [[1, 0, 0], [0, 1, 0]],
                gradientStops: [
                  { position: 0, color: { ...colors.classicBorder, a: 1 } },
                  { position: 1, color: { ...colors.classicBgLight, a: 1 } }
                ]
              }];
              component.strokes = [{ type: "SOLID", color: colors.classicBorder }];
              component.strokeWeight = 1;
              // Add shadow for classic variant
              component.effects = [
                {
                  type: "DROP_SHADOW",
                  color: { ...colors.classicBg, a: 0.3 },
                  offset: { x: 0, y: 0 },
                  radius: 12,
                  spread: 0,
                  visible: true,
                  blendMode: "NORMAL"
                }
              ];
            }

            // Text color based on variant
            let textColor: RGB;
            if (variant === "primary" || variant === "classic") {
              textColor = { r: 1, g: 1, b: 1 }; // white
            } else {
              textColor = state === "disabled" ? { ...colors.text, r: colors.text.r * 0.5, g: colors.text.g * 0.5, b: colors.text.b * 0.5 } : colors.text;
            }

            // Add icon (left)
            if (iconPos === "left") {
              const icon = makeButtonV2Icon(size.iconSize);
              icon.fills = [{ type: "SOLID", color: textColor }];
              component.appendChild(icon);
            }

            // Add label
            const label = makeButtonV2Label("Button", size.fontSize, size.fontWeight);
            label.fills = [{ type: "SOLID", color: textColor }];
            if (variant === "link" && state === "hover") {
              label.textDecoration = "UNDERLINE";
            }
            component.appendChild(label);

            // Add icon (right)
            if (iconPos === "right") {
              const icon = makeButtonV2Icon(size.iconSize);
              icon.fills = [{ type: "SOLID", color: textColor }];
              component.appendChild(icon);
            }

            // Disabled state styling
            if (state === "disabled") {
              component.opacity = 0.5;
            }

            // Position in grid
            const col = componentIndex % 12;
            const row = Math.floor(componentIndex / 12);
            component.x = col * 200;
            component.y = row * 80;

            page.appendChild(component);
            components.push(component);
            componentIndex++;
          }
        }
      }
    }
  }

  const componentSet = figma.combineAsVariants(components, page);
  componentSet.name = "button-v2";
  componentSet.description = `Button V2: ${components.length} variants (6 variants × 6 tones × 4 sizes × 3 states × 3 icon positions)\nVariants: primary, secondary, tertiary, outline, link, classic\nTones: brand, neutral, danger, success, warning, prime\nSizes: xs, sm, md, lg`;
  return componentSet;
}

async function generateButtonV2() {
  figma.ui.postMessage({ type: "status", message: "Loading fonts..." });
  await loadFonts();

  figma.ui.postMessage({ type: "status", message: "Loading pages..." });
  await figma.loadAllPagesAsync();

  figma.ui.postMessage({ type: "status", message: "Preparing page..." });
  const componentPage = getOrCreatePage("Button V2 Components", false);

  figma.ui.postMessage({ type: "status", message: "Creating Button V2 variants..." });
  const buttonSet = await createButtonV2Set(componentPage);
  buttonSet.x = 0;
  buttonSet.y = 0;

  await figma.setCurrentPageAsync(componentPage);
  figma.ui.postMessage({ type: "done", message: `Done. Button V2 created with ${buttonSet.children.length} variants.` });
}

// ============================================
// Component-set formatting validator
// ============================================

async function getSelectedComponentSetAsync(): Promise<ComponentSetNode | null> {
  const node = figma.currentPage.selection[0];
  if (!node) return null;

  if (node.type === "COMPONENT_SET") return node as ComponentSetNode;

  if (node.type === "COMPONENT" && node.parent && node.parent.type === "COMPONENT_SET") {
    return node.parent as ComponentSetNode;
  }

  if (node.type === "INSTANCE") {
    const main = await (node as InstanceNode).getMainComponentAsync();
    if (main && main.parent && main.parent.type === "COMPONENT_SET") {
      return main.parent as ComponentSetNode;
    }
  }

  return null;
}

function cartesianProduct(options: Array<{ key: string; values: string[] }>): Array<Record<string, string>> {
  if (options.length === 0) return [{}];
  const [head, ...tail] = options;
  const rest = cartesianProduct(tail);
  const out: Array<Record<string, string>> = [];
  for (const v of head.values) {
    for (const r of rest) out.push({ [head.key]: v, ...r });
  }
  return out;
}

function comboKey(combo: Record<string, string>, keys: string[]): string {
  return keys.map((k) => `${k}=${combo[k] ?? ""}`).join("|");
}

function humanizeIssues(items: string[], max: number = 8): string {
  if (items.length <= max) return items.join("\n");
  return items.slice(0, max).join("\n") + `\n... and ${items.length - max} more`;
}

async function validateCurrentSelection(): Promise<string> {
  const set = await getSelectedComponentSetAsync();
  if (!set) {
    return "Select a Component Set (or a variant/instance inside one) and run review again.";
  }

  const defs = set.componentPropertyDefinitions || {};
  const defEntries = Object.entries(defs) as Array<[string, any]>;
  const variantDefs = defEntries
    .filter(([, def]) => def && def.type === "VARIANT" && Array.isArray(def.variantOptions))
    .map(([name, def]) => ({ key: name, values: def.variantOptions as string[] }));

  const keys = variantDefs.map((d) => d.key);
  const expectedCount = variantDefs.reduce((acc, d) => acc * Math.max(1, d.values.length), 1);
  const actualVariants = set.children.filter((c) => c.type === "COMPONENT") as ComponentNode[];

  const found = new Set<string>();
  const malformed: string[] = [];
  for (const comp of actualVariants) {
    const props = (comp as any).variantProperties as Record<string, string> | null;
    if (!props) {
      malformed.push(`- Variant "${comp.name}" is missing variantProperties.`);
      continue;
    }
    const key = comboKey(props, keys);
    found.add(key);
  }

  const expectedCombos = cartesianProduct(variantDefs);
  const missing: string[] = [];
  for (const combo of expectedCombos) {
    const key = comboKey(combo, keys);
    if (!found.has(key)) {
      missing.push(`- ${keys.map((k) => `${k}=${combo[k]}`).join(", ")}`);
    }
  }

  // Naming / formatting heuristics
  const propNameIssues: string[] = [];
  for (const k of keys) {
    if (/[#:]/.test(k)) propNameIssues.push(`- Property name "${k}" contains "#" or ":" (looks like an internal ID leak).`);
    if (/\s/.test(k)) propNameIssues.push(`- Property name "${k}" contains spaces (prefer \`icon\` over \`show icon\`).`);
    if (k.toLowerCase() !== k) propNameIssues.push(`- Property name "${k}" uses uppercase; consider lower-case for consistency.`);
  }

  const valueIssues: string[] = [];
  const lowerKeys = keys.map((k) => k.toLowerCase());
  const stateKey = keys[lowerKeys.indexOf("state")] || keys.find((k) => k.toLowerCase().includes("state"));
  if (stateKey) {
    const values = variantDefs.find((d) => d.key === stateKey)?.values || [];
    if (values.some((v) => v.toLowerCase() === "count")) {
      valueIssues.push(`- "${stateKey}" includes a "count" value. Count should usually be a boolean/property, not a state.`);
    }
  }

  const typeKey = keys[lowerKeys.indexOf("type")] || keys.find((k) => k.toLowerCase().includes("type"));
  if (typeKey) {
    const values = variantDefs.find((d) => d.key === typeKey)?.values || [];
    if (values.some((v) => v.toLowerCase() === "tertiary")) {
      valueIssues.push(`- "${typeKey}" includes "tertiary". If this is an outline button, consider naming it "outline" for clarity.`);
    }
  }

  const iconKey =
    keys[lowerKeys.indexOf("icon")] ||
    keys.find((k) => k.toLowerCase().includes("icon")) ||
    keys.find((k) => k.toLowerCase().includes("show"));
  if (iconKey) {
    const values = variantDefs.find((d) => d.key === iconKey)?.values || [];
    const normalized = values.map((v) => v.toLowerCase());
    if (normalized.includes("left") || normalized.includes("right")) {
      // ok
    } else if (normalized.includes("start") || normalized.includes("end")) {
      valueIssues.push(`- "${iconKey}" uses start/end. If your design system uses left/right, rename for consistency.`);
    }
  }

  const header = `Review for component set: "${set.name}"`;
  const propsSummary =
    variantDefs.length === 0
      ? "No variant properties found on this set."
      : `Variant properties:\n${variantDefs
          .map((d) => `- ${d.key}: [${d.values.join(", ")}]`)
          .join("\n")}`;

  const countSummary = `Variant math: expected ${expectedCount} (product of variant options) vs actual ${actualVariants.length}.`;

  const missingSummary =
    missing.length === 0
      ? "Missing variants: none detected."
      : `Missing variants: ${missing.length}\n${humanizeIssues(missing, 12)}`;

  const malformedSummary =
    malformed.length === 0 ? "" : `\n\nMalformed variants:\n${humanizeIssues(malformed, 12)}`;

  const issuesSummaryParts: string[] = [];
  if (propNameIssues.length) issuesSummaryParts.push(`Property naming issues:\n${humanizeIssues(propNameIssues, 8)}`);
  if (valueIssues.length) issuesSummaryParts.push(`Value/structure issues:\n${humanizeIssues(valueIssues, 8)}`);

  const issuesSummary = issuesSummaryParts.length ? `\n\n${issuesSummaryParts.join("\n\n")}` : "";

  const recommendations =
    `\n\nRecommended “clean” schema for default-button:\n` +
    `- size: [sm, md, lg]\n` +
    `- state: [default, hover, pressed, disabled]\n` +
    `- type: [primary, secondary, outline, ghost]\n` +
    `- icon: [none, left, right]`;

  return [header, propsSummary, countSummary, missingSummary + malformedSummary + issuesSummary + recommendations]
    .filter(Boolean)
    .join("\n\n");
}
