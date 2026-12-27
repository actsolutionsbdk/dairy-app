import { getServer, setServer } from './api.js';

// Fill in the usual server, so staff don't have to type it. It can still be changed on the login page.
if (!getServer()) setServer('https://dairy.actsolutions.co.in');
