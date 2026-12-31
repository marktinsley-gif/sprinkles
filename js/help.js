// How to play, with its numbers taken from the rules.
import { RULES as R } from './rules.js';
export const rulesHtml = () => `<h2>How to play</h2>
<p>Run a doughnut shop for ${R.days} days. The shop with the most points wins.</p>
<h3>Each round</h3>
<p><b>Draw or close.</b> Everyone still open draws one token from their own bag. Close up whenever you like and today’s coins and points are safe.</p>
<p><b>Use your shelf.</b> Ingredients land on your shelf. Tap one, then a tray, to put it on a doughnut. That frees the shelf, but it can’t come off again.</p>
<p><b>Serve.</b> When you can make exactly what a customer wants, they glow. Tap to serve. Two shops can serve the same customer in the same round.</p>
<p><b>New faces.</b> The queue fills up again. If nobody was served, the first in line goes home.</p>
<h3>Minor disasters</h3>
<p>The third disaster ends the day. If you’re still open, you keep either today’s coins or today’s points. The right equipment on your shelf saves you, and pays ${R.savedCoins} extra coins.</p>
<h3>No room?</h3>
<p>Move something onto a doughnut or bin an ingredient for the day. Points and equipment can’t be binned. Binned tokens come back in the evening.</p>
<h3>Evenings</h3>
<p>Today’s points go into your bag as tokens, where they take up space. Pay your staff, then spend your coins. At the very end, every ${R.coinsPerPoint} coins make 1 point.</p>
<h3>Doughnuts</h3>
<p>Up to one filling, one glaze and one topping. Sprinkles and nuts need a glaze. Sugar never goes with one.</p>`;
