/**
 * Cross-platform private Wi-Fi launcher so phones on the same home Wi-Fi can open & install AI Pulse.
 */
process.env.HOST = '0.0.0.0';
await import('./serve.mjs');
