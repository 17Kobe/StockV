// Day.js 統一設定（原 iKDx src/libs/dayjs-lib.js）。不經打包，直接用 vendor/ 下 jsDelivr 打包好的 ES module
import dayjs from '../vendor/dayjs.js';
import isoWeek from '../vendor/dayjs-isoWeek.js';
import isSameOrBefore from '../vendor/dayjs-isSameOrBefore.js';
import isSameOrAfter from '../vendor/dayjs-isSameOrAfter.js';
import utc from '../vendor/dayjs-utc.js';

dayjs.extend(isoWeek);
dayjs.extend(isSameOrBefore);
dayjs.extend(isSameOrAfter);
dayjs.extend(utc);

export default dayjs;
