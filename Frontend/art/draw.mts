/** Draws every picture on the site into public/art. Run with: npm run draw */
import { total } from './pen.mts';
import { drawWicks } from './wick.mts';
import { drawScenes } from './scenes.mts';
import { drawThings } from './things.mts';

drawWicks();
drawScenes();
drawThings();
console.log(total());
