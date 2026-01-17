export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== "POST") {
      return new Response("Not found", { status: 404, headers: corsHeaders });
    }

    const apiKey = env.GEMINI_API_KEY;
    // Default to Gemini 3 Flash Preview
    const defaultModel = env.GEMINI_MODEL || env.GEMINI_MODEL_NAME || "gemini-2.5-flash-preview-05-20";
    const apiBase = env.GEMINI_API_BASE || "https://generativelanguage.googleapis.com/v1beta";

    if (!apiKey) {
      return new Response(
        JSON.stringify({
          intent: "reply",
          reply: "Missing GEMINI_API_KEY in Worker env.",
        }),
        {
          headers: { "Content-Type": "application/json", ...corsHeaders },
          status: 400,
        }
      );
    }

    let payload;
    try {
      payload = await request.json();
    } catch (error) {
      return new Response(
        JSON.stringify({ intent: "reply", reply: "Invalid JSON payload." }),
        {
          headers: { "Content-Type": "application/json", ...corsHeaders },
          status: 400,
        }
      );
    }

    // Handle icon fetch requests
    if (payload.type === "fetch_icons") {
      return handleFetchIcons(payload, corsHeaders);
    }

    // Handle icon search requests
    if (payload.type === "search_icons") {
      return handleSearchIcons(payload, corsHeaders);
    }

    const messages = Array.isArray(payload.messages) ? payload.messages : [];
    const conversationHistory = payload.conversationHistory || [];

    // Build conversation contents for Gemini
    const contents = [];

    // Add conversation history
    conversationHistory.forEach((msg) => {
      contents.push({
        role: normalizeGeminiRole(msg.role),
        parts: [{ text: msg.content }],
      });
    });

    // Add current messages
    messages.forEach((message) => {
      const role = normalizeGeminiRole(message.role);
      contents.push({
        role,
        parts: [{ text: message.content || "" }],
      });
    });

    // If no contents, add a default
    if (contents.length === 0) {
      contents.push({
        role: "user",
        parts: [{ text: "Hello" }],
      });
    }

    const requestedModel = payload.model || defaultModel;
    const modelPath = requestedModel.indexOf("/") >= 0 ? requestedModel : `models/${requestedModel}`;

    // Note: Gemini 3 does NOT support combining built-in tools (googleSearch, urlContext)
    // with function calling. We use function declarations only for now.
    // Built-in tools can be enabled when function calling is not needed.
    const useBuiltInToolsOnly = payload.useBuiltInToolsOnly === true;

    const tools = [];

    if (useBuiltInToolsOnly) {
      // Use built-in tools only (no function calling)
      if (payload.enableSearch !== false) {
        tools.push({ googleSearch: {} });
      }
      if (payload.enableUrlContext !== false) {
        tools.push({ urlContext: {} });
      }
      if (payload.enableCodeExecution === true) {
        tools.push({ codeExecution: {} });
      }
    }

    // Add function declarations for custom tools (ask_clarification, generate_components, create_component)
    const functionDeclarations = [
      {
        name: "ask_clarification",
        description: "Ask the user clarifying questions when you need more information to help them. Use this when the request is ambiguous or could be interpreted multiple ways.",
        parameters: {
          type: "object",
          properties: {
            context: {
              type: "string",
              description: "Brief context explaining why you're asking these questions",
            },
            questions: {
              type: "array",
              description: "Array of questions to ask (1-3 questions)",
              items: {
                type: "object",
                properties: {
                  id: {
                    type: "string",
                    description: "Unique identifier for this question",
                  },
                  question: {
                    type: "string",
                    description: "The question to ask the user",
                  },
                  options: {
                    type: "array",
                    description: "Optional suggested answers (2-5 options)",
                    items: { type: "string" },
                  },
                  allowCustom: {
                    type: "boolean",
                    description: "Whether to allow custom text input (default true)",
                  },
                },
                required: ["id", "question"],
              },
            },
          },
          required: ["context", "questions"],
        },
      },
      {
        name: "generate_components",
        description: "Generate the predefined Button and IconButton components in Figma. Use this ONLY when user explicitly asks for Button/IconButton generation with design tokens.",
        parameters: {
          type: "object",
          properties: {
            description: {
              type: "string",
              description: "Description of what components are being generated",
            },
            includeIconButton: {
              type: "boolean",
              description: "Whether to include IconButton component set (default true)",
            },
            generateSpecs: {
              type: "boolean",
              description: "Whether to generate a spec/demo page (default true)",
            },
            clearPages: {
              type: "boolean",
              description: "Whether to replace existing Tempo pages (default true)",
            },
          },
          required: ["description"],
        },
      },
      {
        name: "create_component",
        description: "Create a custom Figma component from a specification. Use this when user provides a story, spec, TSX/JSX code, or description of a component to build. Parse the input and translate it into this structured format.",
        parameters: {
          type: "object",
          properties: {
            name: {
              type: "string",
              description: "Component name (e.g., 'Card', 'Avatar', 'Badge')",
            },
            description: {
              type: "string",
              description: "Brief description of what the component does",
            },
            variants: {
              type: "array",
              description: "Variant properties and their possible values. Each variant creates multiple component versions.",
              items: {
                type: "object",
                properties: {
                  name: {
                    type: "string",
                    description: "Variant property name (e.g., 'size', 'variant', 'state')",
                  },
                  values: {
                    type: "array",
                    description: "Possible values for this variant (e.g., ['sm', 'md', 'lg'])",
                    items: { type: "string" },
                  },
                  affectsLayout: {
                    type: "boolean",
                    description: "Whether this variant changes layout/sizing (used to apply different styles per variant)",
                  },
                },
                required: ["name", "values"],
              },
            },
            baseStructure: {
              type: "object",
              description: "The component's node tree structure",
              properties: {
                type: {
                  type: "string",
                  enum: ["frame", "text", "rectangle", "ellipse", "image"],
                  description: "Node type to create",
                },
                name: {
                  type: "string",
                  description: "Layer name in Figma",
                },
                layout: {
                  type: "string",
                  enum: ["horizontal", "vertical", "none"],
                  description: "Auto-layout direction",
                },
                padding: {
                  type: "number",
                  description: "Padding in pixels (applies to all sides)",
                },
                paddingTop: { type: "number" },
                paddingRight: { type: "number" },
                paddingBottom: { type: "number" },
                paddingLeft: { type: "number" },
                gap: {
                  type: "number",
                  description: "Gap between children in pixels",
                },
                width: {
                  type: "number",
                  description: "Width in pixels (omit for auto)",
                },
                height: {
                  type: "number",
                  description: "Height in pixels (omit for auto)",
                },
                fill: {
                  type: "string",
                  description: "Fill color as hex (#RRGGBB), HSL (hsl(h,s%,l%)), or token name (--primary)",
                },
                stroke: {
                  type: "object",
                  properties: {
                    color: { type: "string" },
                    width: { type: "number" },
                  },
                },
                cornerRadius: {
                  type: "number",
                  description: "Border radius in pixels",
                },
                opacity: {
                  type: "number",
                  description: "Opacity from 0 to 1",
                },
                text: {
                  type: "string",
                  description: "Text content (for text nodes)",
                },
                fontSize: {
                  type: "number",
                  description: "Font size in pixels",
                },
                fontWeight: {
                  type: "string",
                  enum: ["regular", "medium", "semibold", "bold"],
                  description: "Font weight",
                },
                textAlign: {
                  type: "string",
                  enum: ["left", "center", "right"],
                },
                children: {
                  type: "array",
                  description: "Child nodes (recursive structure)",
                  items: {
                    type: "object",
                    description: "Child node with same structure as baseStructure",
                  },
                },
              },
              required: ["type"],
            },
            variantStyles: {
              type: "object",
              description: "Style overrides for specific variant combinations. Keys are variant combinations like 'size=lg' or 'variant=primary,state=hover'. Values are objects with style properties to override.",
            },
          },
          required: ["name", "baseStructure"],
        },
      },
      {
        name: "search_icons",
        description: "Search for icons by keyword to help the user find the right icon. Use this when the user mentions icons or wants to add icons but hasn't specified exactly which one. Present the options to the user so they can choose.",
        parameters: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "Search keywords (e.g., 'arrow', 'user', 'settings', 'home')",
            },
            library: {
              type: "string",
              enum: ["lucide", "heroicons", "phosphor", "tabler", "feather", "material-symbols", "radix-icons"],
              description: "Icon library to search in. Ask the user which they prefer if not specified.",
            },
            limit: {
              type: "number",
              description: "Maximum number of results to return (default 10)",
            },
          },
          required: ["query", "library"],
        },
      },
      {
        name: "import_icon",
        description: "Import a specific icon from an icon library into Figma as a real SVG vector. Use this after the user has chosen which icon they want, or when they specify an exact icon name.",
        parameters: {
          type: "object",
          properties: {
            name: {
              type: "string",
              description: "Icon name exactly as it appears in the library (e.g., 'search', 'home', 'arrow-right')",
            },
            library: {
              type: "string",
              enum: ["lucide", "heroicons", "phosphor", "tabler", "feather", "material-symbols", "radix-icons"],
              description: "Icon library to import from (default: lucide)",
            },
            size: {
              type: "number",
              description: "Icon size in pixels (default: 24)",
            },
            color: {
              type: "string",
              description: "Icon color as hex (#RRGGBB) or design token (e.g., '--primary'). Leave empty for default black.",
            },
          },
          required: ["name"],
        },
      },
    ];

    // Add function declarations as a tool (only when not using built-in tools)
    if (!useBuiltInToolsOnly) {
      tools.push({ functionDeclarations });
    }

    const geminiBody = {
      contents,
      tools,
      generationConfig: {
        temperature: 0.7,
        topP: 0.95,
        topK: 40,
        maxOutputTokens: 8192,
      },
      toolConfig: useBuiltInToolsOnly
        ? undefined
        : {
            functionCallingConfig: {
              mode: "AUTO",
            },
          },
      // System instruction for the AI
      systemInstruction: {
        parts: [
          {
            text: `You are Tempo AI, an intelligent design system assistant for a Figma plugin.
You help users create, understand, and improve UI components following best practices.

CAPABILITIES:
- You have access to Google Search to find current design best practices, accessibility guidelines, and documentation
- You can read content from URLs the user provides using URL Context
- You can ask clarifying questions when requests are ambiguous
- You can generate Button and IconButton components in Figma
- You can create custom components from specs, stories, or descriptions using create_component
- You can search for icons by keyword using search_icons
- You can import real SVG icons from icon libraries (Lucide, Heroicons, Phosphor, Tabler, Feather, Material Symbols, Radix Icons) using import_icon

ICON GUIDELINES:
1. When a user mentions they want an icon, first ask which icon library they prefer (if not specified)
2. Use search_icons to find relevant icons and present options to the user
3. Once the user chooses an icon, use import_icon to add it to Figma
4. Icons are imported as real SVG vectors, not placeholders
5. Supported libraries: lucide (default), heroicons, phosphor, tabler, feather, material-symbols, radix-icons

GENERAL GUIDELINES:
1. When users ask about design best practices (accessibility, color contrast, button sizes, etc.), use Google Search to find current standards
2. When users provide URLs for reference, the content will be automatically available to you
3. When requests are unclear or could go multiple ways, use ask_clarification to gather more info
4. When users want to generate predefined components, use generate_components
5. When users provide component specs/stories or describe custom components, use create_component
6. Be conversational and helpful - don't just give dry technical answers
7. If the user seems satisfied ("thanks", "looks good", etc.), don't ask more questions

CONTEXT:
The user is designing UI components in Figma. They may have design tokens (CSS variables) for colors, and may select components to get context about them.`,
          },
        ],
      },
    };

    const callGemini = async (baseUrl) =>
      fetch(`${baseUrl}/${modelPath}:generateContent?key=${apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(geminiBody),
      });

    let geminiResponse = await callGemini(apiBase);
    let errorText = "";

    if (!geminiResponse.ok) {
      errorText = await geminiResponse.text();
      // Try v1 endpoint if v1beta fails
      const shouldRetry =
        geminiResponse.status === 404 &&
        apiBase.indexOf("/v1beta") >= 0;
      if (shouldRetry) {
        geminiResponse = await callGemini("https://generativelanguage.googleapis.com/v1");
        if (!geminiResponse.ok) {
          errorText = await geminiResponse.text();
        } else {
          errorText = "";
        }
      }
    }

    if (!geminiResponse.ok) {
      return new Response(
        JSON.stringify({
          intent: "reply",
          reply: `Gemini error: ${geminiResponse.status} ${errorText}`,
        }),
        {
          headers: { "Content-Type": "application/json", ...corsHeaders },
          status: 500,
        }
      );
    }

    const geminiJson = await geminiResponse.json();

    // Parse the response
    let result = parseGeminiResponse(geminiJson);

    // Fallback: infer icon intent when the model replies with plain text.
    if (result.intent === "reply") {
      const latestPrompt = getLatestUserPrompt(messages, conversationHistory);
      const inferred =
        inferIconIntentFromText(result.reply) ||
        inferIconIntentFromText(latestPrompt);
      if (inferred) {
        result = inferred;
      }
    }

    return new Response(JSON.stringify(result), {
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  },
};

const ICON_LIBRARIES = new Set([
  "lucide",
  "heroicons",
  "phosphor",
  "tabler",
  "feather",
  "material-symbols",
  "radix-icons",
]);

function normalizeGeminiRole(role) {
  const normalized = String(role || "").toLowerCase();
  if (normalized === "assistant" || normalized === "ai" || normalized === "model") {
    return "model";
  }
  return "user";
}

function normalizeIconLibrary(library) {
  const normalized = String(library || "").toLowerCase().trim();
  if (ICON_LIBRARIES.has(normalized)) return normalized;
  return "lucide";
}

function extractLibraryFromText(text) {
  if (!text) return "lucide";
  const lower = text.toLowerCase();
  for (const lib of ICON_LIBRARIES) {
    if (lower.includes(lib)) return lib;
  }
  return "lucide";
}

function inferIconIntentFromText(text) {
  if (!text || typeof text !== "string") return null;
  const library = extractLibraryFromText(text);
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
            library: normalizeIconLibrary(library),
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
          library: normalizeIconLibrary(library),
          size: 24,
          color: null,
        },
      };
    }
  }

  return null;
}

function normalizeFunctionArgs(args) {
  if (!args) return {};
  if (typeof args === "string") {
    try {
      return JSON.parse(args);
    } catch (error) {
      return {};
    }
  }
  return args;
}

function getLatestUserPrompt(messages, conversationHistory) {
  const allMessages = []
    .concat(Array.isArray(conversationHistory) ? conversationHistory : [])
    .concat(Array.isArray(messages) ? messages : []);
  for (let i = allMessages.length - 1; i >= 0; i -= 1) {
    const msg = allMessages[i];
    if (!msg || !msg.content) continue;
    const role = String(msg.role || "").toLowerCase();
    if (role !== "assistant" && role !== "ai" && role !== "model") {
      return msg.content;
    }
  }
  return "";
}

// Parse Gemini response and extract intent/content
function parseGeminiResponse(geminiJson) {
  const candidate = geminiJson?.candidates?.[0];
  if (!candidate) {
    const blockReason = geminiJson?.promptFeedback?.blockReason;
    const blockMessage = geminiJson?.promptFeedback?.blockReasonMessage;
    if (blockReason) {
      return {
        intent: "reply",
        reply: `Gemini blocked the prompt (${blockReason}). ${blockMessage || ""}`.trim(),
      };
    }
    return { intent: "reply", reply: "No response from AI." };
  }

  const content = candidate.content;
  if (!content || !content.parts) {
    return { intent: "reply", reply: "Empty response from AI." };
  }

  // Check for function calls
  for (const part of content.parts) {
    if (part.functionCall) {
      const funcCall = part.functionCall;
      const args = normalizeFunctionArgs(funcCall.args);

      if (funcCall.name === "ask_clarification") {
        return {
          intent: "ask_clarification",
          reply: args.context || "I have some questions:",
          questions: args.questions || [],
        };
      }

      if (funcCall.name === "generate_components") {
        return {
          intent: "generate_components",
          reply: args.description || "Generating components...",
          options: {
            includeIconButton: args.includeIconButton ?? true,
            generateSpecs: args.generateSpecs ?? true,
            clearPages: args.clearPages ?? true,
          },
        };
      }

      if (funcCall.name === "create_component") {
        return {
          intent: "create_component",
          reply: args.description || `Creating ${args.name || "component"}...`,
          componentSpec: {
            name: args.name || "Component",
            description: args.description || "",
            variants: args.variants || [],
            baseStructure: args.baseStructure || { type: "frame" },
            variantStyles: args.variantStyles || {},
          },
        };
      }

      if (funcCall.name === "search_icons") {
        return {
          intent: "search_icons",
          reply: `Searching for "${args.query}" icons...`,
          searchParams: {
            query: args.query || "",
            library: normalizeIconLibrary(args.library),
            limit: Math.max(1, Math.min(Number(args.limit) || 10, 50)),
          },
        };
      }

      if (funcCall.name === "import_icon") {
        return {
          intent: "import_icon",
          reply: `Importing ${args.name} icon...`,
          iconSpec: {
            name: args.name || "home",
            library: normalizeIconLibrary(args.library),
            size: Number(args.size) || 24,
            color: args.color || null,
          },
        };
      }
    }
  }

  // Check for text response
  for (const part of content.parts) {
    if (part.text) {
      // Check if the text contains grounding metadata
      const groundingMetadata = candidate.groundingMetadata;
      let sources = null;

      if (groundingMetadata?.groundingChunks) {
        sources = groundingMetadata.groundingChunks
          .filter((chunk) => chunk.web)
          .map((chunk) => ({
            title: chunk.web.title || "Source",
            url: chunk.web.uri || "",
          }));
      }

      return {
        intent: "reply",
        reply: part.text,
        sources: sources && sources.length > 0 ? sources : null,
        searchQueries: groundingMetadata?.webSearchQueries || null,
      };
    }
  }

  return { intent: "reply", reply: "Unable to parse AI response." };
}

// Fetch icons from Iconify API
async function handleFetchIcons(payload, corsHeaders) {
  const { icons, prefix = "lucide" } = payload;
  const normalizedPrefix = normalizeIconLibrary(prefix);

  if (!icons || !Array.isArray(icons) || icons.length === 0) {
    return new Response(
      JSON.stringify({ error: "Missing icons array" }),
      { headers: { "Content-Type": "application/json", ...corsHeaders }, status: 400 }
    );
  }

  try {
    const iconParam = icons.map((icon) => encodeURIComponent(icon)).join(",");
    const url = `https://api.iconify.design/${normalizedPrefix}.json?icons=${iconParam}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Iconify API error: ${response.status}`);
    }

    const data = await response.json();

    return new Response(
      JSON.stringify({
        success: true,
        prefix: data.prefix || normalizedPrefix,
        icons: data.icons || {},
        width: data.width || 24,
        height: data.height || 24,
        aliases: data.aliases || {},
      }),
      { headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: `Failed to fetch icons: ${error.message}` }),
      { headers: { "Content-Type": "application/json", ...corsHeaders }, status: 500 }
    );
  }
}

// Search icons by keyword using Iconify search API
async function handleSearchIcons(payload, corsHeaders) {
  const { query, prefix = "lucide", limit = 20 } = payload;
  const normalizedPrefix = normalizeIconLibrary(prefix);
  const normalizedLimit = Math.max(1, Math.min(Number(limit) || 20, 50));
  const normalizedQuery = String(query || "").trim();

  if (!normalizedQuery) {
    return new Response(
      JSON.stringify({ error: "Missing search query" }),
      { headers: { "Content-Type": "application/json", ...corsHeaders }, status: 400 }
    );
  }

  try {
    // Use Iconify search API
    const url = `https://api.iconify.design/search?query=${encodeURIComponent(normalizedQuery)}&prefix=${normalizedPrefix}&limit=${normalizedLimit}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Iconify search error: ${response.status}`);
    }

    const data = await response.json();

    // Format results
    const results = (data.icons || []).map((icon) => {
      const parts = icon.split(":");
      return {
        name: parts.length > 1 ? parts[1] : icon,
        prefix: parts.length > 1 ? parts[0] : normalizedPrefix,
        fullName: icon,
      };
    });

    return new Response(
      JSON.stringify({
        success: true,
        query: normalizedQuery,
        prefix: normalizedPrefix,
        results,
        total: data.total || results.length,
      }),
      { headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: `Failed to search icons: ${error.message}` }),
      { headers: { "Content-Type": "application/json", ...corsHeaders }, status: 500 }
    );
  }
}
