import { createApp } from './app.js';
import { migrate } from './db.js';

await migrate();
const port = +process.env.PORT || 8080;
createApp().listen(port, () => console.log(`Dairy app running on http://localhost:${port}`));
