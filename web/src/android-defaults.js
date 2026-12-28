import { getServer, setServer } from './api.js';

// Fill in the usual server, so staff don't have to type it. It can still be changed on the login page.
if (!getServer()) setServer('https://dairy.actsolutions.co.in');

// While the phone keyboard is open, lite.css hides the bottom menu: small screens need that room for the form.
const fullHeight = {}; // tallest page seen for each screen width, i.e. without the keyboard
function checkKeyboard() {
  const { innerWidth: w, innerHeight: h } = window;
  fullHeight[w] = Math.max(fullHeight[w] || 0, h);
  document.documentElement.classList.toggle('keyboard-open', h < fullHeight[w] * 0.75);
}
window.addEventListener('resize', checkKeyboard);
checkKeyboard();
