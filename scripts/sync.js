const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', '..', 'cold-store', 'cold-store-v2.html');
const dst = path.join(__dirname, '..', 'src', 'index.html');
if (!fs.existsSync(src)) {
  console.error('مش لاقي ملف البرنامج: ' + src);
  process.exit(1);
}
fs.copyFileSync(src, dst);
console.log('اتزامن ملف البرنامج جوه الأبلكيشن');
