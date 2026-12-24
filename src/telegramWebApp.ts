import sdk from "@twa-dev/sdk";

// The package is CommonJS. The dev server hands over the Telegram object
// itself, while the production build wraps it once more in "default".
export const WebApp = (sdk as typeof sdk & { default?: typeof sdk }).default ?? sdk;
