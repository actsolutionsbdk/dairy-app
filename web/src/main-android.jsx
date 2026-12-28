import 'abortcontroller-polyfill/dist/polyfill-patch-fetch'; // missing before Chrome 66
// Starting point of the Android app. The website uses main.jsx directly.
import './android-defaults.js';
import './main.jsx';
import './lite.css';
