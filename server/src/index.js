import fs from 'node:fs';
// Load settings from the .env file next to the server folder, if there is one.
const envFile = new URL('../../.env', import.meta.url);
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const { createApp } = await import('./app.js');
const { migrate, ensureFarms } = await import('./db.js');

await migrate();
await ensureFarms();
const port = +process.env.PORT || 8080;
createApp().listen(port, () => console.log(`Dairy app running on http://localhost:${port}`));
