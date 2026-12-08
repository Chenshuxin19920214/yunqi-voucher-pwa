import { ensureDataInitialized, CODES_FILE, TECHS_FILE, CONFIG_FILE } from './store.ts';

const force = process.argv.includes('--force');
ensureDataInitialized(force);
console.log(force ? '已重新初始化本地数据文件：' : '已检查/初始化本地数据文件：');
console.log(' - 密码表 (300条):', CODES_FILE);
console.log(' - 技师表:', TECHS_FILE);
console.log(' - 门店配置:', CONFIG_FILE);
