# Figma Components Designer

AI-powered Figma plugin for generating production-ready design system components with a comprehensive Button V2 system.

## Features

### 🎨 Button V2 Component System
Generate complete button component sets that match React code specifications:

- **6 Variants**: primary, secondary, tertiary, outline, link, classic
- **6 Tones**: brand, neutral, danger, success, warning, prime
- **4 Sizes**: xs (28px), sm (32px), md (40px), lg (48px)
- **3 States**: default, hover, disabled
- **3 Icon Positions**: none, left, right

Total: **1,296 component variants** that perfectly match your React implementation

### 🤖 AI-Powered Generation
- Conversational interface for component creation
- Icon search and import from Lucide library
- Intelligent component specification from natural language
- Design token synchronization

### 🎯 Design Token System
- Automatic variable collection creation
- Light/dark mode support
- CSS custom property mapping
- Shadcn-compatible token structure

## Installation

### Prerequisites
- Node.js (v16 or higher)
- npm or yarn
- Figma desktop app

### Setup

1. Clone the repository:
```bash
git clone https://github.com/ade-tempolabs/figma-components-designer.git
cd figma-components-designer
```

2. Install dependencies:
```bash
npm install
```

3. Build the plugin:
```bash
npm run build
```

4. Load in Figma:
   - Open Figma desktop app
   - Go to Plugins → Development → Import plugin from manifest
   - Select the `manifest.json` file from this directory

## Usage

### Generate Button V2 Components

1. Open the plugin in Figma
2. Click the **Settings** button
3. Click **Generate Button V2**
4. The plugin will create a new page "Button V2 Components" with all variants

### Button V2 Properties

The generated component set includes Figma component properties for easy variant switching:

- **Variant** (6 options): Controls the button style
  - `primary` - Solid filled button with brand color
  - `secondary` - Soft/muted background with transparency
  - `tertiary` - Text only, transparent background
  - `outline` - Transparent with subtle border
  - `link` - Text with underline on hover
  - `classic` - Premium gradient fill with glow effect

- **Tone** (6 options): Controls the color scheme
  - `brand` - Purple primary color
  - `neutral` - Gray tones
  - `danger` - Red for destructive actions
  - `success` - Green for positive actions
  - `warning` - Orange for caution
  - `prime` - Premium promotional styling

- **Size** (4 options): Controls dimensions and spacing
  - `xs` - 28px height, 12px font, compact spacing
  - `sm` - 32px height, 13px font, small spacing
  - `md` - 40px height, 14px font, medium spacing
  - `lg` - 48px height, 15px font, large spacing

- **State** (3 options): Visual feedback
  - `default` - Normal state
  - `hover` - Interactive hover state
  - `disabled` - Disabled state with reduced opacity

- **Icon** (3 options): Icon placement
  - `none` - Text only
  - `left` - Icon before text
  - `right` - Icon after text

### AI Assistant

Use the conversational interface to:
- Ask questions about the design system
- Generate custom components
- Search and import icons
- Validate component structure

### Cloudflare Worker (Optional)

The plugin can connect to a Cloudflare Worker for AI functionality:

1. Deploy the worker:
```bash
cd worker
npm install
wrangler deploy
```

2. Configure the endpoint in plugin settings

## Development

### File Structure

```
figma-components-designer/
├── code.ts              # Main plugin logic
├── ui.html              # Plugin UI interface
├── manifest.json        # Figma plugin manifest
├── worker/              # Cloudflare Worker for AI
│   ├── index.js        # Worker implementation
│   └── wrangler.toml   # Worker configuration
├── package.json         # Dependencies
└── tsconfig.json        # TypeScript configuration
```

### Build Commands

```bash
npm run build          # Compile TypeScript
npm run watch          # Watch mode for development
npm run lint           # Run ESLint
npm run lint:fix       # Fix ESLint issues
```

### Testing in Figma

1. Make changes to `code.ts` or `ui.html`
2. Run `npm run build` (or use watch mode)
3. Reload the plugin in Figma (Cmd+Option+P → "Reload")

## React Integration

The Button V2 components are designed to match this React component structure:

```tsx
import { Button } from "@/components/ui/button";

// Primary brand button
<Button variant="primary" tone="brand" size="md">
  Click me
</Button>

// Danger outline button with icon
<Button variant="outline" tone="danger" size="lg" leftIcon={<Icon />}>
  Delete
</Button>

// Classic premium button
<Button variant="classic" tone="prime" size="md" rightIcon={<ArrowRight />}>
  Upgrade Now
</Button>
```

### CSS Variables

The plugin uses these CSS custom properties (compatible with Shadcn):

```css
:root {
  /* Brand colors */
  --brand-400: 126 102 242;
  --brand-500: 100 72 239;
  --brand-600: 88 62 210;
  --brand-700: 76 52 181;

  /* Neutral colors */
  --neutral-300: 212 212 216;
  --neutral-500: 113 113 122;
  --neutral-600: 82 82 91;
  --neutral-700: 63 63 70;

  /* Semantic colors */
  --danger-400: 248 113 113;
  --danger-600: 220 38 38;
  --success-400: 74 222 128;
  --success-600: 22 163 74;
  --warning-500: 251 191 36;
  --warning-600: 217 119 6;
}
```

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

MIT License - feel free to use this in your own projects.

## Credits

Built with:
- [Figma Plugin API](https://www.figma.com/plugin-docs/)
- [Claude Sonnet 4.5](https://www.anthropic.com/claude) for AI assistance
- [Cloudflare Workers](https://workers.cloudflare.com/) for serverless functions
- [Lucide Icons](https://lucide.dev/) for icon library

## Support

For issues or questions, please [open an issue](https://github.com/ade-tempolabs/figma-components-designer/issues) on GitHub.
